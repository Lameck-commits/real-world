export interface VideoScene {
  number: number;
  description: string;
  cameraAngle?: string;
  lighting?: string;
  visualNotes?: string;
}

export type VideoPhase = "images" | "video" | "done";

export interface VideoProgress {
  phase: VideoPhase;
  current: number;
  total: number;
}

export interface VideoResult {
  videoUrl: string;
  sceneImages: string[];
}

// ── Image generation via Pollinations.ai ──────────────────────────────────────

export async function generateSceneImage(
  description: string,
  style: string,
  colorPalette: string[] = []
): Promise<string> {
  const paletteHint = colorPalette.length
    ? `, ${colorPalette.slice(0, 3).join(", ")} color palette`
    : "";
  const prompt =
    `${style} cinematic film still, ${description}${paletteHint}, ` +
    `professional cinematography, dramatic lighting, photorealistic, high quality, 4k`;
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=1280&height=720&nologo=true&model=flux&seed=${(Date.now() + Math.random() * 1e6) | 0}`;

  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) throw new Error(`Pollinations ${resp.status}`);
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload  = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const W = 1280, H = 720;

// Ken Burns: each scene gets a random slow pan/zoom transform
interface KBTransform { x0: number; y0: number; x1: number; y1: number; s0: number; s1: number }
function randomKenBurns(): KBTransform {
  const s0 = 1 + Math.random() * 0.08;        // start scale 1.0–1.08
  const s1 = s0 + 0.04 + Math.random() * 0.06; // end scale +0.04–0.10 more
  const panX = (Math.random() - 0.5) * 0.05;  // ±2.5% pan
  const panY = (Math.random() - 0.5) * 0.04;
  return { x0: -panX / 2, y0: -panY / 2, x1: panX / 2, y1: panY / 2, s0, s1 };
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  alpha: number,
  sceneIdx: number,
  kb: KBTransform,
  t: number            // 0–1 within this scene
) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  if (img && alpha > 0) {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Ken Burns transform
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const s    = (kb.s0 + (kb.s1 - kb.s0) * t) * scale;
    const cx   = (kb.x0 + (kb.x1 - kb.x0) * t) * W;
    const cy   = (kb.y0 + (kb.y1 - kb.y0) * t) * H;
    const sw   = img.naturalWidth  * s;
    const sh   = img.naturalHeight * s;
    ctx.drawImage(img, W / 2 - sw / 2 + cx, H / 2 - sh / 2 + cy, sw, sh);

    ctx.globalAlpha = 1;

    // Vignette
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(1, `rgba(0,0,0,${0.5 * alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Scene badge
    if (alpha > 0.5) {
      const ba = Math.min(1, (alpha - 0.5) / 0.35);
      ctx.globalAlpha = ba * 0.85;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      const bx = 24, by = H - 58, bw = 140, bh = 30;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 5);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.letterSpacing = "2px";
      ctx.fillText(`SCENE ${sceneIdx + 1}`, bx + 12, by + 20);
      ctx.letterSpacing = "0px";
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }
}

// ── Main pipeline ─────────────────────────────────────────────────────────────

export async function generateAIVideo(
  scenes: VideoScene[],
  style: string,
  colorPalette: string[],
  onProgress: (p: VideoProgress) => void
): Promise<VideoResult> {
  // ── Phase 1: generate AI images ───────────────────────────────────────────
  const sceneImages: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    onProgress({ phase: "images", current: i, total: scenes.length });
    const s = scenes[i];
    const desc = [
      s.description,
      s.cameraAngle && `${s.cameraAngle} shot`,
      s.lighting    && `${s.lighting} lighting`,
      s.visualNotes,
    ].filter(Boolean).join(", ");

    try {
      sceneImages.push(await generateSceneImage(desc, style, colorPalette));
    } catch (err) {
      console.warn("[VideoAI] scene image failed:", err);
      sceneImages.push("");
    }
    onProgress({ phase: "images", current: i + 1, total: scenes.length });
  }

  // ── Phase 2: encode video ─────────────────────────────────────────────────
  onProgress({ phase: "video", current: 0, total: 1 });

  // Find supported codec
  const mimeType = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find((m) => {
    try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
  });

  if (!mimeType || typeof document === "undefined") {
    onProgress({ phase: "done", current: 1, total: 1 });
    return { videoUrl: "", sceneImages };
  }

  const canvas = document.createElement("canvas");
  canvas.width  = W;
  canvas.height = H;
  // Must be in DOM for captureStream in some browsers
  canvas.style.position = "fixed";
  canvas.style.opacity  = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "-1";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d", { willReadFrequently: false })!;

  // Preload all images in parallel
  const imgs = await Promise.all(
    sceneImages.map((u) => (u ? loadImg(u).catch(() => null) : Promise.resolve(null)))
  );

  const stream   = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const encodingDone = new Promise<string>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve(URL.createObjectURL(blob));
    };
  });

  const FPS       = 30;
  const SECS      = 3.0;          // seconds per scene
  const TOTAL_F   = Math.round(SECS * FPS);   // 90 frames
  const FADE_F    = Math.round(FPS * 0.4);    // 12 frames fade
  const HOLD_F    = TOTAL_F - FADE_F * 2;     // 66 frames hold

  // Ken Burns params per scene (pre-generate for consistency)
  const kbs = scenes.map(() => randomKenBurns());

  recorder.start(50); // flush chunks every 50ms

  // rAF-based loop: one Promise per frame for accurate timing
  const raf = (): Promise<void> =>
    new Promise<void>((res) => requestAnimationFrame(() => res()));

  for (let si = 0; si < imgs.length; si++) {
    const img = imgs[si];
    const kb  = kbs[si];

    // Fade in
    for (let f = 0; f <= FADE_F; f++) {
      drawFrame(ctx, img, f / FADE_F, si, kb, f / TOTAL_F);
      await raf();
    }
    // Hold
    for (let f = 0; f < HOLD_F; f++) {
      drawFrame(ctx, img, 1, si, kb, (FADE_F + f) / TOTAL_F);
      await raf();
    }
    // Fade out
    for (let f = FADE_F; f >= 0; f--) {
      drawFrame(ctx, img, f / FADE_F, si, kb, (FADE_F + HOLD_F + (FADE_F - f)) / TOTAL_F);
      await raf();
    }
  }

  recorder.stop();
  const videoUrl = await encodingDone;

  // Clean up
  document.body.removeChild(canvas);

  onProgress({ phase: "done", current: 1, total: 1 });
  return { videoUrl, sceneImages };
}
