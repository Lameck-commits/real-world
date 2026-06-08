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
  videoUrl: string;      // blob URL for <video> playback; "" if unsupported
  sceneImages: string[]; // blob URLs, one per scene
}

// ── Image generation via Pollinations.ai (free, no key, CORS-friendly) ────────

export async function generateSceneImage(
  description: string,
  style: string,
  colorPalette: string[] = []
): Promise<string> {
  const paletteHint = colorPalette.length
    ? `, ${colorPalette.slice(0, 3).join(", ")} tones`
    : "";
  const prompt = `${style} cinematic film still: ${description}${paletteHint}, professional cinematography, dramatic lighting, high quality`;
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=1280&height=720&nologo=true&model=flux&seed=${(Date.now() + Math.random() * 1e6) | 0}`;

  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) throw new Error(`Pollinations error ${resp.status}`);
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

// ── Canvas helpers ─────────────────────────────────────────────────────────────

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wait(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

const W = 1280, H = 720;

function drawFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  alpha: number,
  sceneIdx: number
) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  if (img && alpha > 0) {
    ctx.globalAlpha = alpha;

    // Cover-fit
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const sw = img.naturalWidth * scale;
    const sh = img.naturalHeight * scale;
    ctx.drawImage(img, (W - sw) / 2, (H - sh) / 2, sw, sh);
    ctx.globalAlpha = 1;

    // Vignette
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.9);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(1, `rgba(0,0,0,${0.55 * alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Scene badge (visible once mostly faded in)
    if (alpha > 0.6) {
      const badgeAlpha = Math.min(1, (alpha - 0.6) / 0.3);
      ctx.globalAlpha = badgeAlpha;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      const bx = 24, by = H - 56, bw = 150, bh = 32, r = 6;
      ctx.roundRect(bx, by, bw, bh, r);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px system-ui";
      ctx.letterSpacing = "2px";
      ctx.fillText(`SCENE ${sceneIdx + 1}`, bx + 14, by + 21);
      ctx.letterSpacing = "0px";
      ctx.globalAlpha = 1;
    }
  }
}

// ── Main pipeline ─────────────────────────────────────────────────────────────

export async function generateAIVideo(
  scenes: VideoScene[],
  style: string,
  colorPalette: string[],
  onProgress: (p: VideoProgress) => void
): Promise<VideoResult> {
  const FPS = 24;
  const SECS = 3.5;           // seconds per scene
  const FADE = Math.round(FPS * 0.45); // ~11 frames fade
  const HOLD = Math.round(SECS * FPS) - FADE * 2;

  // ── Phase 1: AI image for each scene ─────────────────────────────────────
  const sceneImages: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    onProgress({ phase: "images", current: i, total: scenes.length });
    const s = scenes[i];
    const desc = [
      s.description,
      s.cameraAngle && `${s.cameraAngle} camera angle`,
      s.lighting && `${s.lighting} lighting`,
      s.visualNotes,
    ].filter(Boolean).join(". ");

    try {
      sceneImages.push(await generateSceneImage(desc, style, colorPalette));
    } catch (err) {
      console.warn("[VideoAI] Scene image failed:", err);
      sceneImages.push("");
    }
    onProgress({ phase: "images", current: i + 1, total: scenes.length });
  }

  // ── Phase 2: Encode canvas → WebM ────────────────────────────────────────
  onProgress({ phase: "video", current: 0, total: 1 });

  const mimeType = ["video/webm;codecs=vp9", "video/webm"].find((m) =>
    MediaRecorder.isTypeSupported(m)
  );

  if (!mimeType) {
    onProgress({ phase: "done", current: 1, total: 1 });
    return { videoUrl: "", sceneImages };
  }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const encodingDone = new Promise<string>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve(URL.createObjectURL(blob));
    };
  });

  // Preload images in parallel
  const imgs = await Promise.all(
    sceneImages.map((u) => (u ? loadImg(u).catch(() => null) : Promise.resolve(null)))
  );

  const frameMs = 1000 / FPS;

  recorder.start(100); // collect data every 100ms

  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    // Fade in
    for (let f = 0; f <= FADE; f++) {
      drawFrame(ctx, img, f / FADE, i);
      await wait(frameMs);
    }
    // Hold
    for (let f = 0; f < HOLD; f++) {
      drawFrame(ctx, img, 1, i);
      await wait(frameMs);
    }
    // Fade out
    for (let f = FADE; f >= 0; f--) {
      drawFrame(ctx, img, f / FADE, i);
      await wait(frameMs);
    }
  }

  recorder.stop();
  const videoUrl = await encodingDone;

  onProgress({ phase: "done", current: 1, total: 1 });
  return { videoUrl, sceneImages };
}
