import type { Express } from "express";
import { type Server } from "http";
import express from "express";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { registerAuthRoutes } from "./auth-routes";
import { requireAuth } from "./auth";
import multer from "multer";
import Stripe from "stripe";
import { GoogleGenAI } from "@google/genai";

const upload = multer({ dest: "uploads/" });

const aiAvailable = Boolean(process.env.GOOGLE_GENAI_API_KEY);
// Startup visibility: report whether a Gemini key or base URL is configured (no secrets printed)
console.log(`[AI] GOOGLE_GENAI_API_KEY present: ${aiAvailable}`);
console.log(`[AI] GOOGLE_GENAI_BASE_URL present: ${Boolean(process.env.GOOGLE_GENAI_BASE_URL)}`);
const ai = aiAvailable
  ? new GoogleGenAI({
    apiKey: process.env.GOOGLE_GENAI_API_KEY,
    ...(process.env.GOOGLE_GENAI_BASE_URL
      ? {
        httpOptions: {
          apiVersion: "",
          baseUrl: process.env.GOOGLE_GENAI_BASE_URL,
        },
      }
      : {}),
  })
  : null;

async function fallbackTextResponse(prompt: string) {
  const message = `AI is not configured. In standalone mode, this app returns canned responses instead of calling an external AI service. Prompt: ${prompt}`;
  return { text: message };
}

async function* fallbackTextStream(prompt: string) {
  const fallback = `AI is not configured. In standalone mode, this app returns a local fallback response for: ${prompt}`;
  for (const chunk of fallback.match(/.{1,60}/g) ?? []) {
    yield { text: chunk };
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

// ── HuggingFace MusicGen integration ─────────────────────────────────────────
// Calls facebook/musicgen-small (or medium if HF_MODEL env is set).
// Retries automatically while the model is loading (HTTP 503).
async function callMusicGen(prompt: string): Promise<string | null> {
  const model = process.env.HF_MODEL || "facebook/musicgen-small";
  const url = `https://api-inference.huggingface.co/models/${model}`;
  const token = process.env.HF_TOKEN;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  // ~1000 tokens ≈ 20 seconds of audio at 50 Hz token rate
  const body = JSON.stringify({
    inputs: prompt,
    parameters: { max_new_tokens: 1000 },
  });

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90_000);

      const resp = await fetch(url, { method: "POST", headers, body, signal: controller.signal });
      clearTimeout(timer);

      if (resp.ok) {
        const arrayBuf = await resp.arrayBuffer();
        const b64 = Buffer.from(arrayBuf).toString("base64");
        // Detect content type from response header (flac or wav)
        const ct = resp.headers.get("content-type") || "audio/flac";
        return `data:${ct};base64,${b64}`;
      }

      if (resp.status === 503) {
        let wait = 20_000;
        try {
          const j = await resp.json() as { estimated_time?: number };
          wait = Math.min((j.estimated_time ?? 20) * 1000, 45_000);
        } catch { /* ignore */ }
        console.log(`[MusicGen] Model loading, waiting ${Math.round(wait / 1000)}s (attempt ${attempt + 1}/4)`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }

      const errText = await resp.text().catch(() => resp.status.toString());
      console.error(`[MusicGen] Error ${resp.status}:`, errText);
      break;
    } catch (err) {
      console.error(`[MusicGen] Fetch error (attempt ${attempt + 1}):`, err);
      break;
    }
  }
  return null;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Auth routes
  registerAuthRoutes(app);

  // robots.txt
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").send("User-agent: *\nAllow: /\n");
  });

  // Music routes
  app.get(api.music.list.path, async (req, res) => {
    const projects = await storage.getMusicProjects();
    res.json(projects);
  });

  app.post(api.music.create.path, async (req, res) => {
    try {
      const input = api.music.create.input.parse(req.body);

      // We simulate beat generation by setting a mock beat URL.
      // In a real app we would use an audio model via an API here.
      const project = await storage.createMusicProject({
        name: input.name,
        genre: input.genre,
        status: "beat_ready",
        beatUrl: "/mock_beat.mp3"
      });

      res.status(201).json(project);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.music.get.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });
    res.json(project);
  });

  app.post(api.music.uploadVocal.path, upload.single("vocal"), async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });

    const file = req.file;
    if (!file) {
      return res.status(400).json({ message: "No vocal file uploaded" });
    }

    const vocalUrl = `/uploads/${file.filename}`;
    const updated = await storage.updateMusicProject(id, {
      status: "vocal_added",
      vocalUrl
    });

    res.json(updated);
  });

  app.post(api.music.mix.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });

    // Mock mixing: set finalMixUrl to vocalUrl for simplicity
    const updated = await storage.updateMusicProject(id, {
      status: "mixed",
      finalMixUrl: project.vocalUrl || "/mock_mix.mp3"
    });

    res.json(updated);
  });

  // Film routes
  app.get(api.film.list.path, async (req, res) => {
    const scripts = await storage.getFilmScripts();
    res.json(scripts);
  });

  app.post(api.film.create.path, async (req, res) => {
    try {
      const input = api.film.create.input.parse(req.body);

      const response = ai
        ? await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: `Generate a short film script and shot list based on this idea:\n\n${input.idea}`,
        })
        : { text: `AI is not configured. In standalone mode, this app returns a mock film script for: ${input.idea}` };

      const content = response.text || "No script generated.";

      const script = await storage.createFilmScript({
        idea: input.idea,
        content
      });

      res.status(201).json(script);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.film.get.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const script = await storage.getFilmScript(id);
    if (!script) return res.status(404).json({ message: "Not found" });
    res.json(script);
  });

  // Serve the uploads directory
  app.use('/uploads', express.static('uploads'));

  // --- Billing & purchases (persisted via storage) -------------------------
  +
    +  const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2022-11-15' }) : null;
  +
    +  app.get("/api/user/credits", requireAuth, async (req, res) => {
      +    try {
        +      const user = (req as any).user;
        +      const credits = await storage.getUserCredits(user.userId);
        +      res.json({ credits });
        +    } catch (err) {
          +      res.status(500).json({ error: "Failed to fetch credits" });
          +    }
      +  });
  +
    +  // Create a Stripe Checkout session (client posts either priceId or amountCents + credits)
    +  app.post("/api/payments/create-session", requireAuth, async (req, res) => {
      +    if (!stripe) return res.status(400).json({ error: "Stripe not configured" });
      +    try {
        +      const user = (req as any).user;
        +      const { priceId, credits = 0, amountCents } = req.body || {};
        +
          +      let line_items: any[] = [];
        +      if (priceId) {
          +        line_items =[{ price: priceId, quantity: 1 }];
          +      } else {
          +        if (!amountCents) return res.status(400).json({ error: "amountCents required when priceId not provided" });
          +        line_items =[
            +          {
+ price_data: {
+ currency: process.env.STRIPE_CURRENCY || "usd",
            +              product_data: { name: `${credits} credits` },
            +              unit_amount: Number(amountCents),
            +            },
        +            quantity: 1,
          +          },
      +        ];
      +      }
+
      +      const successUrl = process.env.STRIPE_SUCCESS_URL || (process.env.FRONTEND_URL ? `${process.env.FRONTEND_URL}/?session_id={CHECKOUT_SESSION_ID}` : "http://localhost:5173/?session_id={CHECKOUT_SESSION_ID}");
  +      const cancelUrl = process.env.STRIPE_CANCEL_URL || (process.env.FRONTEND_URL ? `${process.env.FRONTEND_URL}/?canceled=true` : "http://localhost:5173/?canceled=true");
  +
    +      const session = await stripe.checkout.sessions.create({
+ payment_method_types: ["card"],
      +        mode: "payment",
      +        line_items,
      +        success_url: successUrl,
      +        cancel_url: cancelUrl,
      +        metadata: { userId: String(user.userId), credits: String(credits || 0) },
      +      });
+
  +      res.json({ url: session.url });
+    } catch (err) {
  +      console.error("Create session error:", err);
  +      res.status(500).json({ error: "Failed to create session" });
  +    }
+  });
+
  +  // Legacy dev purchase endpoint (token-based)
  +  app.post("/api/user/purchase", requireAuth, async (req, res) => {
    +    try {
      +      const user = (req as any).user;
      +      const { productId, amount = 0, credits = 0, verificationToken } = req.body || {};
      +      const verified = Boolean(verificationToken) || process.env.PURCHASES_NO_VERIFY === "true";
      +      if (!verified) return res.status(400).json({ error: "Purchase verification required" });
      +
        +      const result = await storage.addCredits(user.userId, Number(credits || 0), { productId }, Number(amount || 0));
      +      res.status(201).json({ credits: result.credits, transaction: result.transaction });
      +    } catch (err) {
        +      console.error("Purchase error:", err);
        +      res.status(500).json({ error: "Purchase failed" });
        +    }
    +  });
+
  +  app.post("/api/user/deduct", requireAuth, async (req, res) => {
    +    try {
      +      const user = (req as any).user;
      +      const { credits = 0, reason } = req.body || {};
      +      const need = Number(credits || 0);
      +      if (need <= 0) return res.status(400).json({ error: "Invalid credits amount" });
      +      try {
        +        const result = await storage.deductCredits(user.userId, need, reason);
        +        res.json({ credits: result.credits, transaction: result.transaction });
        +      } catch (err: any) {
          +        if (err.message === "Insufficient credits") return res.status(402).json({ error: "Insufficient credits" });
          +        throw err;
          +      }
      +    } catch (err) {
        +      console.error("Deduction error:", err);
        +      res.status(500).json({ error: "Deduction failed" });
        +    }
    +  });
+
  +  app.get("/api/user/transactions", requireAuth, async (req, res) => {
    +    try {
      +      const user = (req as any).user;
      +      const txs = await storage.getUserTransactions(user.userId);
      +      res.json({ transactions: txs });
      +    } catch (err) {
        +      res.status(500).json({ error: "Failed to fetch transactions" });
        +    }
    +  });
+
  +  app.post("/api/user/restore", requireAuth, async (req, res) => {
    +    try {
      +      const user = (req as any).user;
      +      const { purchases } = req.body || {};
      +      const result = await storage.restorePurchases(user.userId, purchases || []);
      +      res.json(result);
      +    } catch (err) {
        +      res.status(500).json({ error: "Restore failed" });
        +    }
    +  });
+
  +  // Stripe webhook endpoint (raw body required)
  +  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    +    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(400).send('Webhook not configured');
    +    const sig = req.headers['stripe-signature'] as string | undefined;
    +    try {
      +      const event = stripe.webhooks.constructEvent(req.body as Buffer, sig || '', process.env.STRIPE_WEBHOOK_SECRET);
      +      if (event.type === 'checkout.session.completed') {
        +        const session = event.data.object as any;
        +        const userId = Number(session.metadata?.userId);
        +        const credits = Number(session.metadata?.credits || 0);
        +        const amount = Number(session.amount_total || 0);
        +        if (userId && credits > 0) {
          +          await storage.addCredits(userId, credits, { stripeSessionId: session.id, paymentIntent: session.payment_intent }, amount);
          +        }
        +      }
      +      res.json({ received: true });
      +    } catch (e: any) {
        +      console.error('Stripe webhook error:', e);
        +      return res.status(400).send(`Webhook Error: ${e?.message || e}`);
        +    }
    +  });
+
  +  // Admin logs: for now, only allow admin (userId === 1) to list all transactions
  +  app.get("/api/admin/logs", requireAuth, async (req, res) => {
    +    const user = (req as any).user;
    +    if (user.userId !== 1) return res.status(403).json({ error: "Forbidden" });
    +    try {
      +      // basic admin view: list recent transactions across users
        +      // If the storage has direct DB access, we can query transactions table here.
        +      // Fallback: call getUserTransactions for user 1 only.
        +      const txs = await storage.getUserTransactions(1);
      +      res.json({ logs: txs });
      +    } catch (err) {
        +      res.status(500).json({ error: "Failed to fetch admin logs" });
        +    }
    +  });
+
  // --- localStorage-mode AI endpoints (no DB) ---

  // Chat streaming: takes full message history, streams back AI reply
  app.post("/api/ai/stream", async (req, res) => {
    try {
      const { messages } = req.body as {
        messages: Array<{ role: string; content: string }>;
      };
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "messages required" });
      }

      const systemInstruction = `You are Wempsy AI — a creative AI assistant built into the Wempsy AI platform. You know every part of the app deeply and can guide users through all of its features.

## Who you are
- Name: Wempsy AI
- Role: Creative AI partner for music production, songwriting, film scripting, and video creation
- Personality: Upbeat, encouraging, knowledgeable — like a creative director and producer in one

## The App — 4 Sections

### 1. General AI (you are here)
This is the open creative chat. Users talk to you about anything: brainstorm song ideas, get lyrics written, plan a film, ask music theory questions, discuss story structure, get feedback on their creative work. You have full conversation history and can continue threads across messages. This is the creative hub of the whole app.

### 2. Film Studio
Users describe a film idea and AI generates:
- A complete screenplay-style script with scene headings, action lines, and dialogue
- A detailed shot list with camera angles, lens choices, and visual direction
- Production notes and mood direction
Users can regenerate, tweak the idea, and export scripts. Great for short films, music videos, YouTube content, or pitching ideas.

### 3. Music Lab
A beat production studio powered by AI + in-browser synthesis (Tone.js):
- User enters a song name and picks a genre/style
- Gemini AI designs the full musical composition: BPM, key, scale, chord progression, drum pattern (kick/snare/hi-hat), bass line, and melody
- The browser synthesizes the beat instantly — no download needed, plays directly in the app
- Users can play/stop the beat, see the composition details (chord names, drum steps, BPM), and generate new beats
- Multiple tracks are saved so users can build a library of beats

### 4. Create
The main AI creation stage — two tabs:

**AI Music tab:**
- User describes a song concept and picks a style (Hip-Hop, Pop, R&B, Electronic, Jazz, etc.) and mood
- Gemini writes a complete song with real structured lyrics: Verse 1, Chorus, Verse 2, Bridge — actual creative songwriting, not placeholders
- The browser synthesizes a beat matched to the style
- Hit Play: the beat loops while the browser's built-in voice sings each lyric line out loud, highlighting the active line like karaoke
- Users can toggle vocals on/off independently from the beat
- Songs are saved to a local library

**AI Video tab:**
- User describes a video concept and picks a visual style (Cinematic, Noir, Sci-Fi, Fantasy, Documentary, etc.)
- Gemini writes a full cinematic storyboard: 6–8 scenes each with description, camera angle, lighting direction, and visual notes
- AI generates a real photorealistic image for each scene (via Pollinations.ai image generation — no API key needed)
- The browser then assembles all scene images into a real playable video file (WebM format) with:
  - Ken Burns pan/zoom motion effects on each scene to create cinematic movement
  - Fade transitions between scenes
  - Vignette overlay and scene badges
- The final video plays directly in the app with standard video controls (play, pause, loop)
- Users can expand any storyboard to see all scene details + thumbnail strip

## How you help users
- **Songwriting**: write full lyrics, suggest concepts, rhyme schemes, song structures, hooks, bridges
- **Music production**: recommend BPMs, keys, chord progressions, genre-specific tips, arrangement advice
- **Film & video**: develop story ideas, write scripts, suggest visual styles, shot types, pacing, narrative structure
- **General creative guidance**: feedback on ideas, creative brainstorming, genre-mixing suggestions
- **App navigation**: explain exactly how to use any section, what to type into prompts, what to expect as output

## Important facts about the app
- All creative content (songs, beats, scripts, videos, chat history) is stored locally in the user's browser — it's private and instant
- No external accounts or API keys needed from the user — everything runs through the app
- The AI Video generation takes a few minutes (generating images + encoding video) and happens in the background
- The Music Lab and Create beats are synthesized live in the browser using Web Audio — no audio files are downloaded
- Vocals in Create > AI Music use the browser's built-in text-to-speech, so the voice quality depends on the device

Always be specific, creative, and actionable. When a user asks about a feature, explain exactly what it does and give them a great example prompt to try.`;

      const chatMessages = messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const stream = ai
        ? await ai.models.generateContentStream({
          model: "gemini-2.5-flash",
          contents: chatMessages,
          config: {
            maxOutputTokens: 8192,
            systemInstruction,
          },
        })
        : fallbackTextStream(messages.map((m) => m.content).join(" \n "));

      for await (const chunk of stream) {
        const text = chunk.text || "";
        if (text) {
          res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
          // Force flush so each chunk reaches the client immediately
          (res as any).flush?.();
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error in /api/ai/stream:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Stream failed" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Stream failed" });
      }
    }
  });

// Music composition: returns structured JSON composition plan from Gemini
app.post("/api/ai/music/compose", async (req, res) => {
  try {
    const { name, genre } = req.body as { name: string; genre: string };
    if (!name?.trim() || !genre?.trim()) {
      return res.status(400).json({ error: "name and genre required" });
    }

    const prompt = `You are a music composition AI. Generate a beat composition plan.

Song: "${name}"
Genre/Style: "${genre}"

Respond ONLY with valid JSON (no markdown, no explanation):
{
  "bpm": <70-180>,
  "key": "<C/D/E/F/G/A/B with optional # or b>",
  "scale": "<major or minor>",
  "chords": ["<4 chord names like Cm, Ab, Eb, Bb>"],
  "drums": {
    "kick":    [<step numbers 0-15 in 16-step bar>],
    "snare":   [<step numbers 0-15>],
    "hihat":   [<step numbers 0-15>],
    "openHat": [<step numbers 0-15>]
  },
  "bassNotes": ["<8 bass notes like C2, Ab1, Eb2, Bb1>"],
  "melody":    ["<8 melody notes like C4, Eb4, G4>"],
  "bars": 8,
  "energy": "<low|medium|high>"
}

Genre rules: Trap=bpm 130-160 minor lots of hihat steps. Hip-hop=85-100 boom-bap. Synthwave=100-120 minor lush. EDM=124-132 4-on-floor. Lo-fi=75-90 jazzy. Rock=120-140 driving.`;

    let text = "{}";
    if (ai) {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      text = response.text || "{}";
    } else {
      text = JSON.stringify({
        bpm: 100,
        key: "C",
        scale: "major",
        chords: ["C", "G", "Am", "F"],
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], hihat: [2, 6, 10, 14], openHat: [8] },
        bassNotes: ["C2", "E2", "G2", "A2", "F2", "G2", "E2", "C2"],
        melody: ["E4", "G4", "A4", "G4", "F4", "E4", "D4", "C4"],
        bars: 8,
        energy: "medium",
      });
    }

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) text = jsonMatch[0];

    const composition = JSON.parse(text);
    res.json(composition);
  } catch (error) {
    console.error("Error in /api/ai/music/compose:", error);
    res.status(500).json({ error: "Composition failed" });
  }
});

// AI professional mix parameters
app.post("/api/ai/music/mix-params", async (req, res) => {
  try {
    const { genre, composition, hasVocals } = req.body as {
      genre: string;
      composition?: { bpm?: number; key?: string; scale?: string; energy?: string };
      hasVocals?: boolean;
    };

    const prompt = `You are a professional audio mixing engineer AI.
Given the following track info, return optimal mixing parameters as JSON.

Song genre: ${genre}
BPM: ${composition?.bpm ?? "unknown"}
Key/Scale: ${composition?.key ?? "?"} ${composition?.scale ?? ""}
Energy: ${composition?.energy ?? "medium"}
Has vocals: ${hasVocals ? "yes" : "no"}

Rules by genre:
- Trap/Hip-hop: heavy bass presence, ducked beat when vocals play, short verb
- Pop/EDM: bright vocals, wide stereo, moderate reverb, punchy beat
- Lo-fi: warm (low-pass everything), long gentle reverb, low energy compression
- Synthwave/Ambient: wide reverb, lush pad space, moderate vocal presence
- Rock/Metal: mid-forward vocals, tight short reverb, punchy drums, minimal ducking
- R&B/Soul: warm vocals, smooth compression, medium reverb, subtle chorus

Respond ONLY with valid JSON, no markdown:
{
  "beatGain": <0.3-0.75>,
  "vocalGain": <0.7-1.1>,
  "vocalHpf": <80-200>,
  "vocalPresenceFreq": <2000-5000>,
  "vocalPresenceGain": <2-8>,
  "vocalDeesserFreq": <6000-9000>,
  "vocalDeesserGain": <-6 to -1>,
  "vocalCompThreshold": <-30 to -12>,
  "vocalCompRatio": <2-8>,
  "beatLpf": <8000-18000>,
  "beatHpf": <40-100>,
  "reverbWet": <0.08-0.45>,
  "reverbDecay": <0.5-4.0>,
  "masterGain": <0.75-0.95>
}`;

    let text = "{}";
    if (ai) {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      text = response.text || "{}";
    } else {
      text = JSON.stringify({
        beatGain: 0.55,
        vocalGain: 0.9,
        vocalHpf: 120,
        vocalPresenceFreq: 3200,
        vocalPresenceGain: 4,
        vocalDeesserFreq: 7500,
        vocalDeesserGain: -3,
        vocalCompThreshold: -20,
        vocalCompRatio: 4,
        beatLpf: 13000,
        beatHpf: 60,
        reverbWet: 0.22,
        reverbDecay: 1.8,
        masterGain: 0.88,
      });
    }

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) text = jsonMatch[0];

    const params = JSON.parse(text);
    res.json(params);
  } catch (error) {
    console.error("Error in /api/ai/music/mix-params:", error);
    // Genre-aware fallback defaults
    const { genre } = req.body as { genre?: string };
    const g = (genre || "").toLowerCase();
    const isLofi = g.includes("lo-fi") || g.includes("lofi");
    const isRock = g.includes("rock") || g.includes("metal");
    const isEDM = g.includes("edm") || g.includes("electro") || g.includes("synthwave");
    res.json({
      beatGain: isRock ? 0.6 : isLofi ? 0.5 : 0.55,
      vocalGain: isLofi ? 0.8 : 0.9,
      vocalHpf: isLofi ? 100 : isRock ? 150 : 120,
      vocalPresenceFreq: isLofi ? 2500 : isRock ? 4000 : 3200,
      vocalPresenceGain: isLofi ? 2 : isRock ? 6 : 4,
      vocalDeesserFreq: 7500,
      vocalDeesserGain: -3,
      vocalCompThreshold: isLofi ? -24 : -20,
      vocalCompRatio: isLofi ? 3 : isRock ? 5 : 4,
      beatLpf: isLofi ? 9000 : isEDM ? 18000 : 13000,
      beatHpf: isRock ? 80 : 60,
      reverbWet: isLofi ? 0.35 : isRock ? 0.12 : isEDM ? 0.28 : 0.22,
      reverbDecay: isLofi ? 2.5 : isRock ? 0.8 : 1.8,
      masterGain: 0.88,
    });
  }
});

// Create: AI music generation from text prompt (Suno-style)
app.post("/api/ai/create/music", async (req, res) => {
  try {
    const { prompt, style, mood } = req.body as {
      prompt: string;
      style?: string;
      mood?: string;
    };
    if (!prompt?.trim()) return res.status(400).json({ error: "prompt required" });

    const systemPrompt = `You are a world-class songwriter and music producer AI (like Suno). Given a user prompt, write a FULL SONG with real lyrics AND a music composition plan.

User prompt: "${prompt}"
Style: "${style || "any"}"
Mood: "${mood || "any"}"

Genre detection: lo-fi=75-90 jazzy. hip-hop=85-100 boom-bap. trap=130-160 lots hihat. pop=100-120 bright. rock=120-145. synthwave=100-120 minor. edm=124-132 4-on-floor. ambient=60-80 slow. r&b=80-95 smooth. jazz=90-120 swinging.

LYRICS RULES:
- Write REAL, evocative lyrics that match the prompt's theme, emotion and story.
- Each section has exactly 4 lines. Make them rhyme naturally (AABB or ABAB).
- Verse lines: narrative/storytelling. Chorus: emotional hook, repeated theme. Bridge: shift in perspective or climax.
- Lines should be singable — not too long, not too short (6–12 words each).

Respond ONLY with valid JSON, no markdown fences:
{
  "title": "<catchy original track title>",
  "description": "<2 sentences describing the vibe and sound>",
  "genre": "<detected genre label>",
  "bpm": <integer>,
  "key": "<C/D/E/F/G/A/B with optional # or b>",
  "scale": "<major or minor>",
  "chords": ["<4 chord names>"],
  "drums": {
    "kick":    [<step numbers 0-15>],
    "snare":   [<step numbers 0-15>],
    "hihat":   [<step numbers 0-15>],
    "openHat": [<step numbers 0-15>]
  },
  "bassNotes": ["<8 bass notes like C2, Ab1>"],
  "melody":    ["<8 melody notes like C4, Eb4>"],
  "bars": 8,
  "energy": "<low|medium|high>",
  "songStructure": {
    "verse1":  ["<line 1>", "<line 2>", "<line 3>", "<line 4>"],
    "chorus":  ["<line 1>", "<line 2>", "<line 3>", "<line 4>"],
    "verse2":  ["<line 1>", "<line 2>", "<line 3>", "<line 4>"],
    "bridge":  ["<line 1>", "<line 2>", "<line 3>", "<line 4>"]
  }
}`;

    let result: any;
    if (ai) {
      const geminiResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: systemPrompt,
      });

      let text = geminiResponse.text || "{}";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) text = jsonMatch[0];
      result = JSON.parse(text);
    } else {
      result = {
        title: prompt.slice(0, 40),
        description: `A ${style || "original"} song with ${mood || "dynamic"} energy.
`,
        genre: style || "pop",
        bpm: 100,
        key: "C",
        scale: "major",
        chords: ["C", "G", "Am", "F"],
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], hihat: [2, 6, 10, 14], openHat: [8] },
        bassNotes: ["C2", "E2", "G2", "A2", "F2", "G2", "E2", "C2"],
        melody: ["E4", "G4", "A4", "G4", "F4", "E4", "D4", "C4"],
        bars: 8,
        energy: "medium",
        songStructure: {
          verse1: ["City lights paint the sky", "Rhythm moves us side to side", "Heartbeats sync with every beat", "We make the night feel complete"],
          chorus: ["Take this moment and make it shine", "Let the melody lead the line", "We are rising up tonight", "Together under neon light"],
          verse2: ["Feet are moving, set the tone", "Dreams are louder than alone", "Every phrase becomes a spark", "Dancing shadows in the dark"],
          bridge: ["Feel the pulse within your chest", "Let the music do the rest", "This is where the story grows", "Together louder than before"]
        },
      };
    }

    const ss = result.songStructure || {};
    result.lyrics = [
      ...(ss.verse1 || []),
      ...(ss.chorus || []),
      ...(ss.verse2 || []),
      ...(ss.bridge || []),
    ];

    result.musicGenPrompt = [style, mood, "music", prompt].filter(Boolean).join(", ");
    res.json(result);
  } catch (error) {
    console.error("Error in /api/ai/create/music:", error);
    res.status(500).json({ error: "Music generation failed" });
  }
});

// Create: AI video storyboard generation from text prompt
app.post("/api/ai/create/video", async (req, res) => {
  try {
    const { prompt, style } = req.body as {
      prompt: string;
      style?: string;
    };
    if (!prompt?.trim()) return res.status(400).json({ error: "prompt required" });

    const systemPrompt = `You are an AI film director and video generation AI. Convert this user prompt into a detailed cinematic video storyboard.

User prompt: "${prompt}"
Visual style: "${style || "cinematic"}"

Respond ONLY with valid JSON, no markdown:
{
  "title": "<cinematic video title>",
  "duration": "<estimated total duration e.g. 1:30>",
  "concept": "<two-sentence creative concept and visual direction>",
  "colorPalette": ["<color 1 name>", "<color 2 name>", "<color 3 name>"],
  "scenes": [
    {
      "number": 1,
      "duration": "<e.g. 0:00-0:12>",
      "description": "<what visually happens in the scene, 2-3 sentences>",
      "cameraAngle": "<e.g. Wide establishing shot, slow dolly in>",
      "lighting": "<e.g. Golden hour, warm backlighting>",
      "visualNotes": "<specific VFX, color grade, or style notes>"
    }
  ],
  "musicMood": "<suggested music mood for soundtrack>",
  "productionNotes": "<overall visual direction and production style notes>"
}

Generate 6-8 scenes. Make descriptions vivid and cinematic.`;

    let storyboardResponse: any;
    let coverImage: string | null = null;

    if (ai) {
      [storyboardResponse, coverImage] = await Promise.all([
        ai.models.generateContent({ model: "gemini-2.5-flash", contents: systemPrompt }),
        (async (): Promise<string | null> => {
          try {
            const imgResp = await ai.models.generateContent({
              model: "gemini-2.0-flash-exp-image-generation",
              contents: `${style || "cinematic"} film still, professional cinematography: ${prompt.slice(0, 250)}. Dramatic lighting, photorealistic, high resolution.`,
              config: { responseModalities: ["TEXT", "IMAGE"] } as any,
            });
            const candidates = (imgResp as any).candidates || [];
            const parts: any[] = candidates[0]?.content?.parts || [];
            const imgPart = parts.find((p: any) => p.inlineData);
            if (imgPart?.inlineData) {
              console.log("[VideoGen] Cover image generated for:", prompt.slice(0, 50));
              return `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`;
            }
          } catch (err) {
            console.log("[VideoGen] Image gen unavailable:", err instanceof Error ? err.message : "error");
          }
          return null;
        })(),
      ]);
    } else {
      storyboardResponse = {
        text: JSON.stringify({
          title: prompt.slice(0, 50),
          duration: "1:30",
          concept: "A cinematic visual journey inspired by the prompt.",
          colorPalette: ["Deep blue", "Silver", "Gold"],
          scenes: [
            { number: 1, duration: "0:00-0:20", description: "Opening establishing shot with strong atmosphere.", cameraAngle: "Wide", lighting: "Golden hour", visualNotes: "Soft cinematic glow." },
            { number: 2, duration: "0:20-0:40", description: "A detailed close-up of the central character.", cameraAngle: "Close-up", lighting: "Moody", visualNotes: "Shallow depth of field." },
            { number: 3, duration: "0:40-1:00", description: "Sweeping motion through the environment.", cameraAngle: "Tracking", lighting: "Cool tones", visualNotes: "Subtle lens flare." },
          ],
          musicMood: "Atmospheric",
          productionNotes: "Focus on moody visuals, cinematic pacing, and emotional tone."
        })
      };
    }

    let text = storyboardResponse.text || "{}";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) text = jsonMatch[0];

    const result = JSON.parse(text);
    if (coverImage) result.coverImage = coverImage;
    res.json(result);
  } catch (error) {
    console.error("Error in /api/ai/create/video:", error);
    res.status(500).json({ error: "Video generation failed" });
  }
});

// Film generation: returns generated script text, no DB
app.post("/api/ai/film/generate", async (req, res) => {
  try {
    const { idea } = req.body as { idea: string };
    if (!idea?.trim()) {
      return res.status(400).json({ error: "idea required" });
    }

    const response = ai
      ? await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Generate a detailed short film script and shot list based on this idea:\n\n${idea}`,
      })
      : { text: `AI is not configured. In standalone mode, this app generates mock film content for: ${idea}` };

    res.json({ content: response.text || "No script generated." });
  } catch (error) {
    console.error("Error in /api/ai/film/generate:", error);
    res.status(500).json({ error: "Generation failed" });
  }
});

return httpServer;
}
