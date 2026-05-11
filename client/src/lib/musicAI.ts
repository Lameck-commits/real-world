// Client-side HuggingFace API calls for music generation
// Runs in the browser to avoid server-side network proxy issues

const HF_BASE = "https://api-inference.huggingface.co/models";

function arrayBufferToBase64(ab: ArrayBuffer): string {
  const bytes = new Uint8Array(ab);
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function callHF(
  model: string,
  body: unknown,
  timeoutMs = 120_000
): Promise<ArrayBuffer | null> {
  const url = `${HF_BASE}/${model}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);

      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      if (resp.ok) return await resp.arrayBuffer();

      if (resp.status === 503) {
        let wait = 25_000;
        try {
          const j = (await resp.json()) as { estimated_time?: number };
          wait = Math.min((j.estimated_time ?? 25) * 1000, 50_000);
        } catch { /* ignore */ }
        console.log(`[HF/${model}] Loading, waiting ${Math.round(wait / 1000)}s (attempt ${attempt + 1}/3)`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }

      console.error(`[HF/${model}] HTTP ${resp.status}`);
      return null;
    } catch (err) {
      console.error(`[HF/${model}] Error:`, err instanceof Error ? err.message : err);
      return null;
    }
  }
  return null;
}

// Generate instrumental music using facebook/musicgen-small
export async function generateInstrumental(prompt: string): Promise<string | null> {
  console.log("[MusicAI] Generating instrumental for:", prompt.slice(0, 60));
  const ab = await callHF(
    "facebook/musicgen-small",
    { inputs: prompt, parameters: { max_new_tokens: 1200 } },
    120_000
  );
  if (!ab) return null;
  const b64 = arrayBufferToBase64(ab);
  console.log("[MusicAI] Instrumental ready, size:", Math.round(ab.byteLength / 1024), "KB");
  return `data:audio/flac;base64,${b64}`;
}

// Generate sung vocals using suno/bark
export async function generateVocals(
  lyrics: string[],
  style?: string
): Promise<string | null> {
  if (!lyrics?.length) return null;

  // Format lyrics for Bark singing — ♪ wraps each line
  const lines = lyrics.slice(0, 6);
  const singingText = "[MUSIC] " + lines.map((l) => `♪ ${l} ♪`).join(" ");

  console.log("[MusicAI] Generating vocals:", singingText.slice(0, 80));
  const ab = await callHF(
    "suno/bark-small",
    { inputs: singingText },
    180_000 // Bark can be slow
  );
  if (!ab) return null;
  const b64 = arrayBufferToBase64(ab);
  console.log("[MusicAI] Vocals ready, size:", Math.round(ab.byteLength / 1024), "KB");
  return `data:audio/wav;base64,${b64}`;
}
