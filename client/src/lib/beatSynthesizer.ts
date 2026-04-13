import * as Tone from "tone";

export interface MusicComposition {
  bpm: number;
  key: string;
  scale: "major" | "minor";
  chords: string[];
  drums: {
    kick: number[];
    snare: number[];
    hihat: number[];
    openHat?: number[];
  };
  bassNotes: string[];
  melody?: string[];
  bars: number;
  energy: "low" | "medium" | "high";
}

// ── Note / chord helpers ──────────────────────────────────────────────────────

const SEMITONES: Record<string, number> = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4,
  F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8,
  A: 9, "A#": 10, Bb: 10, B: 11,
};
const NOTE_NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];

function chordToNotes(chord: string, octave = 3): string[] {
  const m = chord.match(/^([A-G][b#]?)(m|maj|dim|aug)?/);
  if (!m) return [`C${octave}`, `E${octave}`, `G${octave}`];
  const [, root, quality] = m;
  const rootSt = SEMITONES[root] ?? 0;
  const third = quality === "m" || quality === "dim" ? 3 : 4;
  const fifth = quality === "dim" ? 6 : quality === "aug" ? 8 : 7;
  const toNote = (semi: number) => {
    const oct = octave + Math.floor((rootSt + semi) / 12);
    return `${NOTE_NAMES[(rootSt + semi) % 12]}${oct}`;
  };
  return [`${root}${octave}`, toNote(third), toNote(fifth)];
}

// ── WAV encoder ───────────────────────────────────────────────────────────────

function audioBufferToWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const sr = buf.sampleRate;
  const len = buf.length;
  const dataSize = len * ch * 2;
  const ab = new ArrayBuffer(44 + dataSize);
  const v = new DataView(ab);
  const s = (o: number, t: string) =>
    Array.from(t).forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));

  s(0, "RIFF"); v.setUint32(4, 36 + dataSize, true);
  s(8, "WAVE"); s(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.max(-1, Math.min(1, buf.getChannelData(c)[i]));
      v.setInt16(off, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}

// ── Default / fallback composition ────────────────────────────────────────────

export function defaultComposition(genre: string): MusicComposition {
  const g = genre.toLowerCase();
  if (g.includes("trap")) {
    return {
      bpm: 140, key: "C", scale: "minor",
      chords: ["Cm", "Ab", "Eb", "Bb"],
      drums: { kick: [0, 10], snare: [4, 12], hihat: [0,2,4,6,8,10,12,14], openHat: [6,14] },
      bassNotes: ["C2","C2","Ab1","Ab1","Eb2","Eb2","Bb1","Bb1"],
      melody: ["C4","Eb4","G4","Bb4","G4","Eb4","C4","Bb3"],
      bars: 8, energy: "high",
    };
  }
  if (g.includes("hip") || g.includes("hop")) {
    return {
      bpm: 90, key: "F", scale: "minor",
      chords: ["Fm", "Db", "Ab", "Eb"],
      drums: { kick: [0, 6, 10], snare: [4, 12], hihat: [0,4,8,12], openHat: [6] },
      bassNotes: ["F2","F2","Db2","Db2","Ab1","Ab1","Eb2","Eb2"],
      melody: ["F4","Ab4","C5","Db5","C5","Ab4","F4","Eb4"],
      bars: 8, energy: "medium",
    };
  }
  if (g.includes("edm") || g.includes("house")) {
    return {
      bpm: 128, key: "A", scale: "minor",
      chords: ["Am", "F", "C", "G"],
      drums: { kick: [0,4,8,12], snare: [4,12], hihat: [0,2,4,6,8,10,12,14], openHat: [6,14] },
      bassNotes: ["A1","A1","F1","F1","C2","C2","G1","G1"],
      melody: ["A4","C5","E5","F5","E5","C5","A4","G4"],
      bars: 8, energy: "high",
    };
  }
  if (g.includes("synth") || g.includes("wave") || g.includes("retro")) {
    return {
      bpm: 110, key: "D", scale: "minor",
      chords: ["Dm", "Bb", "F", "C"],
      drums: { kick: [0,4,8,12], snare: [4,12], hihat: [2,6,10,14], openHat: [6,14] },
      bassNotes: ["D2","D2","Bb1","Bb1","F2","F2","C2","C2"],
      melody: ["D4","F4","A4","Bb4","A4","F4","D4","C4"],
      bars: 8, energy: "medium",
    };
  }
  return {
    bpm: 100, key: "C", scale: "minor",
    chords: ["Cm", "Ab", "Eb", "Bb"],
    drums: { kick: [0,8], snare: [4,12], hihat: [0,4,8,12], openHat: [6] },
    bassNotes: ["C2","C2","Ab1","Ab1","Eb2","Eb2","Bb1","Bb1"],
    melody: ["C4","Eb4","G4","Bb4","G4","Eb4","C4","Bb3"],
    bars: 8, energy: "medium",
  };
}

// ── Main beat synthesizer ─────────────────────────────────────────────────────

export async function synthesizeBeat(comp: MusicComposition): Promise<string> {
  const { bpm, drums, bassNotes, chords, bars, energy } = comp;
  const eGain = { low: 0.7, medium: 1.0, high: 1.2 }[energy] ?? 1.0;
  const duration = (bars * 4 * 60) / bpm;

  const toneBuffer = await Tone.Offline(({ transport }) => {
    transport.bpm.value = bpm;

    // ── Kick drum ─────────────────────────────────────────────────────────
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 10,
      envelope: { attack: 0.001, decay: 0.4, sustain: 0, release: 1 },
      volume: -4 + (eGain > 1 ? 2 : 0),
    }).toDestination();

    // ── Snare ─────────────────────────────────────────────────────────────
    const snareNoise = new Tone.NoiseSynth({
      noise: { type: "white" as const },
      envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.05 },
    });
    const snareFilter = new Tone.Filter(2800, "bandpass").toDestination();
    const snareGain = new Tone.Gain(0.45 * eGain).connect(snareFilter);
    snareNoise.connect(snareGain);

    // ── Closed hi-hat ─────────────────────────────────────────────────────
    const hihat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.07, release: 0.01 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 4000,
      octaves: 1.5,
    });
    hihat.frequency.value = 400;
    const hihatGain = new Tone.Gain(0.12 * eGain).toDestination();
    hihat.connect(hihatGain);

    // ── Open hi-hat ───────────────────────────────────────────────────────
    const openHat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.28, release: 0.08 },
      harmonicity: 8,
      modulationIndex: 48,
      resonance: 6000,
      octaves: 2.0,
    });
    openHat.frequency.value = 600;
    const openHatGain = new Tone.Gain(0.1 * eGain).toDestination();
    openHat.connect(openHatGain);

    // ── Bass synth ────────────────────────────────────────────────────────
    const bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" as const },
      filter: { Q: 3, frequency: 160, type: "lowpass" as const },
      envelope: { attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.2 },
      filterEnvelope: {
        attack: 0.01, decay: 0.12, sustain: 0.4, release: 0.1,
        baseFrequency: 70, octaves: 2,
      },
      volume: -9,
    });
    const bassGain = new Tone.Gain(eGain).toDestination();
    bass.connect(bassGain);

    // ── Pad / chords ──────────────────────────────────────────────────────
    const pad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" as const },
      envelope: { attack: 0.6, decay: 0.6, sustain: 0.7, release: 2.5 },
      volume: -24,
    });
    const delay = new Tone.FeedbackDelay("4n", 0.18);
    const padGain = new Tone.Gain(0.55).toDestination();
    pad.connect(delay);
    delay.connect(padGain);

    // ── Melody lead ───────────────────────────────────────────────────────
    const lead = new Tone.Synth({
      oscillator: { type: "square" as const },
      envelope: { attack: 0.02, decay: 0.15, sustain: 0.5, release: 0.4 },
      volume: -20,
    });
    const leadDelay = new Tone.FeedbackDelay("8n", 0.15);
    const leadGain = new Tone.Gain(0.4).toDestination();
    lead.connect(leadDelay);
    leadDelay.connect(leadGain);

    // ── Schedule drums (16-step grid per bar) ─────────────────────────────
    for (let bar = 0; bar < bars; bar++) {
      for (let step = 0; step < 16; step++) {
        const t = `${bar}:${Math.floor(step / 4)}:${step % 4}`;
        if (drums.kick.includes(step))
          transport.schedule((time) => kick.triggerAttackRelease("C1", "8n", time), t);
        if (drums.snare.includes(step))
          transport.schedule((time) => snareNoise.triggerAttackRelease("8n", time), t);
        if (drums.hihat.includes(step))
          transport.schedule((time) => hihat.triggerAttackRelease("32n", time), t);
        if (drums.openHat?.includes(step))
          transport.schedule((time) => openHat.triggerAttackRelease("16n", time), t);
      }
    }

    // ── Schedule bass (one note per beat) ─────────────────────────────────
    const totalBeats = bars * 4;
    for (let beat = 0; beat < totalBeats; beat++) {
      const bar = Math.floor(beat / 4);
      const beatInBar = beat % 4;
      const note = bassNotes[beat % bassNotes.length] || "C2";
      transport.schedule(
        (time) => bass.triggerAttackRelease(note, "4n", time),
        `${bar}:${beatInBar}:0`,
      );
    }

    // ── Schedule chords (one per 2 bars, cycling) ─────────────────────────
    for (let bar = 0; bar < bars; bar++) {
      const chord = chords[Math.floor(bar / 2) % chords.length];
      const notes = chordToNotes(chord, 3);
      transport.schedule(
        (time) => pad.triggerAttackRelease(notes, "2m", time),
        `${bar}:0:0`,
      );
    }

    // ── Schedule melody (8-note phrase, looped) ───────────────────────────
    if (comp.melody && comp.melody.length > 0) {
      const melodyNotes = comp.melody;
      const notesPerBar = 2;
      for (let bar = 0; bar < bars; bar++) {
        for (let n = 0; n < notesPerBar; n++) {
          const noteIdx = (bar * notesPerBar + n) % melodyNotes.length;
          const note = melodyNotes[noteIdx];
          const beat = n * 2;
          transport.schedule(
            (time) => lead.triggerAttackRelease(note, "4n", time),
            `${bar}:${beat}:0`,
          );
        }
      }
    }

    transport.start();
  }, duration);

  const audioBuffer = toneBuffer.get();
  if (!audioBuffer) throw new Error("Audio render failed");
  const blob = audioBufferToWav(audioBuffer);
  return URL.createObjectURL(blob);
}

// ── Professional mix types ────────────────────────────────────────────────────

export interface MixParams {
  beatGain: number;
  vocalGain: number;
  vocalHpf: number;
  vocalPresenceFreq: number;
  vocalPresenceGain: number;
  vocalDeesserFreq: number;
  vocalDeesserGain: number;
  vocalCompThreshold: number;
  vocalCompRatio: number;
  beatLpf: number;
  beatHpf: number;
  reverbWet: number;
  reverbDecay: number;
  masterGain: number;
}

const DEFAULT_MIX_PARAMS: MixParams = {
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
};

// Generate a synthetic exponential-decay reverb impulse response
function createReverbIR(ctx: OfflineAudioContext, decaySeconds: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.ceil(sr * Math.max(0.2, decaySeconds));
  const ir = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.2);
      d[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return ir;
}

// ── Professional mix beat + vocal ─────────────────────────────────────────────
// Signal chain:
//   Beat:  src → HPF → LPF → light compressor → gain ──────────────────────→ master bus
//   Vocal: src → HPF → presence EQ → de-esser → compressor → gain → dry ──→ master bus
//                                                           └→ reverb send → wet gain ──→ master bus
//   Master bus: DynamicsCompressor (limiter) → gain → destination

export async function mixAudio(
  beatUrl: string,
  vocalDataUrl: string,
  params: MixParams = DEFAULT_MIX_PARAMS,
): Promise<string> {
  // Decode in a temporary context first
  const tmpCtx = new AudioContext();
  const [beatBuf, vocalBuf] = await Promise.all([
    fetch(beatUrl).then((r) => r.arrayBuffer()).then((ab) => tmpCtx.decodeAudioData(ab)),
    fetch(vocalDataUrl).then((r) => r.arrayBuffer()).then((ab) => tmpCtx.decodeAudioData(ab)),
  ]);
  await tmpCtx.close();

  const sr = Math.max(beatBuf.sampleRate, vocalBuf.sampleRate);
  const maxLen = Math.max(beatBuf.duration, vocalBuf.duration);
  // Pad 0.5s for reverb tail
  const totalLen = Math.ceil((maxLen + 0.5) * sr);
  const offline = new OfflineAudioContext(2, totalLen, sr);

  // ── Master bus: limiter + output gain ───────────────────────────────────
  const masterLimiter = offline.createDynamicsCompressor();
  masterLimiter.threshold.value = -3;
  masterLimiter.knee.value = 1;
  masterLimiter.ratio.value = 20;
  masterLimiter.attack.value = 0.001;
  masterLimiter.release.value = 0.2;

  const masterGainNode = offline.createGain();
  masterGainNode.gain.value = params.masterGain;

  masterLimiter.connect(masterGainNode).connect(offline.destination);

  // ── Beat chain ───────────────────────────────────────────────────────────
  const beatSrc = offline.createBufferSource();
  beatSrc.buffer = beatBuf;
  beatSrc.loop = true;
  beatSrc.loopEnd = beatBuf.duration;

  const beatHpf = offline.createBiquadFilter();
  beatHpf.type = "highpass";
  beatHpf.frequency.value = params.beatHpf;
  beatHpf.Q.value = 0.7;

  const beatLpf = offline.createBiquadFilter();
  beatLpf.type = "lowpass";
  beatLpf.frequency.value = params.beatLpf;
  beatLpf.Q.value = 0.7;

  const beatComp = offline.createDynamicsCompressor();
  beatComp.threshold.value = -24;
  beatComp.knee.value = 6;
  beatComp.ratio.value = 2.5;
  beatComp.attack.value = 0.003;
  beatComp.release.value = 0.1;

  const beatGainNode = offline.createGain();
  beatGainNode.gain.value = params.beatGain;

  beatSrc
    .connect(beatHpf)
    .connect(beatLpf)
    .connect(beatComp)
    .connect(beatGainNode)
    .connect(masterLimiter);
  beatSrc.start(0);

  // ── Vocal chain ──────────────────────────────────────────────────────────
  const vocSrc = offline.createBufferSource();
  vocSrc.buffer = vocalBuf;

  const vocHpf = offline.createBiquadFilter();
  vocHpf.type = "highpass";
  vocHpf.frequency.value = params.vocalHpf;
  vocHpf.Q.value = 0.8;

  // Low-shelf warmth cut (reduce mud around 200Hz)
  const vocMudCut = offline.createBiquadFilter();
  vocMudCut.type = "lowshelf";
  vocMudCut.frequency.value = 250;
  vocMudCut.gain.value = -2;

  // Presence boost
  const vocPresence = offline.createBiquadFilter();
  vocPresence.type = "peaking";
  vocPresence.frequency.value = params.vocalPresenceFreq;
  vocPresence.Q.value = 1.2;
  vocPresence.gain.value = params.vocalPresenceGain;

  // De-esser (notch on harsh sibilance)
  const vocDeesser = offline.createBiquadFilter();
  vocDeesser.type = "peaking";
  vocDeesser.frequency.value = params.vocalDeesserFreq;
  vocDeesser.Q.value = 2.5;
  vocDeesser.gain.value = params.vocalDeesserGain;

  // Vocal compressor
  const vocComp = offline.createDynamicsCompressor();
  vocComp.threshold.value = params.vocalCompThreshold;
  vocComp.knee.value = 8;
  vocComp.ratio.value = params.vocalCompRatio;
  vocComp.attack.value = 0.003;
  vocComp.release.value = 0.12;

  // Build the EQ chain (not connected to destination yet)
  vocSrc
    .connect(vocHpf)
    .connect(vocMudCut)
    .connect(vocPresence)
    .connect(vocDeesser)
    .connect(vocComp);

  // Dry vocal path
  const vocDryGain = offline.createGain();
  vocDryGain.gain.value = params.vocalGain;
  vocComp.connect(vocDryGain).connect(masterLimiter);

  // Reverb send (parallel)
  const reverbConv = offline.createConvolver();
  reverbConv.buffer = createReverbIR(offline, params.reverbDecay);

  const vocWetGain = offline.createGain();
  vocWetGain.gain.value = params.vocalGain * params.reverbWet;

  vocComp.connect(reverbConv).connect(vocWetGain).connect(masterLimiter);

  vocSrc.start(0);

  const rendered = await offline.startRendering();
  return URL.createObjectURL(audioBufferToWav(rendered));
}
