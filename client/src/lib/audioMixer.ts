// Client-side audio mixing using Web Audio API
// Combines instrumental + vocal tracks into a single mixed song

function encodeWav(buffer: AudioBuffer): Blob {
  const numCh = 2;
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const bps = 16;
  const blockAlign = numCh * (bps / 8);
  const dataLen = len * blockAlign;
  const ab = new ArrayBuffer(44 + dataLen);
  const v = new DataView(ab);

  const ws = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };

  ws(0, "RIFF");
  v.setUint32(4, 36 + dataLen, true);
  ws(8, "WAVE");
  ws(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * blockAlign, true);
  v.setUint16(32, blockAlign, true);
  v.setUint16(34, bps, true);
  ws(36, "data");
  v.setUint32(40, dataLen, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  let off = 44;
  for (let i = 0; i < len; i++) {
    const l = Math.max(-1, Math.min(1, ch0[i]));
    const r = Math.max(-1, Math.min(1, ch1[i]));
    v.setInt16(off, l < 0 ? l * 32768 : l * 32767, true); off += 2;
    v.setInt16(off, r < 0 ? r * 32768 : r * 32767, true); off += 2;
  }

  return new Blob([ab], { type: "audio/wav" });
}

async function decodeUrl(ctx: AudioContext, dataUrl: string): Promise<AudioBuffer> {
  const resp = await fetch(dataUrl);
  const ab = await resp.arrayBuffer();
  return ctx.decodeAudioData(ab);
}

/**
 * Mix two audio tracks into a single WAV blob URL.
 * - trackA: instrumental (looped to fill vocal length)
 * - trackB: vocals
 * - gainA: instrumental volume (0–1, default 0.38)
 * - gainB: vocal volume (0–1, default 0.82)
 */
export async function mixAudioTracks(
  trackAUrl: string,
  trackBUrl: string,
  gainA = 0.38,
  gainB = 0.82
): Promise<string> {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();

  const [bufA, bufB] = await Promise.all([
    decodeUrl(ctx, trackAUrl),
    decodeUrl(ctx, trackBUrl),
  ]);
  await ctx.close();

  // Use vocal length as master, loop instrumental if shorter
  const sr = 44100;
  const totalLen = Math.max(bufA.length, bufB.length);

  const off = new OfflineAudioContext(2, totalLen, sr);

  // Instrumental — loop to match
  const srcA = off.createBufferSource();
  srcA.buffer = bufA;
  srcA.loop = bufA.length < totalLen;
  const gA = off.createGain();
  gA.gain.value = gainA;
  srcA.connect(gA);
  gA.connect(off.destination);
  srcA.start(0);

  // Vocals
  const srcB = off.createBufferSource();
  srcB.buffer = bufB;
  const gB = off.createGain();
  gB.gain.value = gainB;
  srcB.connect(gB);
  gB.connect(off.destination);
  srcB.start(0);

  const rendered = await off.startRendering();
  const blob = encodeWav(rendered);
  return URL.createObjectURL(blob);
}
