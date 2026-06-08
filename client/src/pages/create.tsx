import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles, Music2, Video, Loader2, Play, Pause, Trash2,
  ChevronDown, ChevronUp, Mic2, Camera, Zap, FileText, ImageIcon, Radio
} from "lucide-react";
import {
  getCreatedTracks, saveCreatedTrack, deleteCreatedTrack,
  getVideoStoryboards, saveVideoStoryboard, deleteVideoStoryboard,
  type LocalCreatedTrack, type LocalVideoStoryboard, type MusicComposition,
} from "@/lib/localStore";
import { useToast } from "@/hooks/use-toast";
import { defaultComposition } from "@/lib/beatSynthesizer";

// ── Constants ─────────────────────────────────────────────────────────────────

const MUSIC_STYLES = ["Lo-fi", "Hip-hop", "Trap", "Pop", "Rock", "Synthwave", "EDM", "Jazz", "Ambient", "R&B", "Electronic", "Classical"];
const MUSIC_MOODS  = ["Chill", "Energetic", "Dark", "Uplifting", "Melancholic", "Dreamy", "Aggressive", "Romantic"];
const VIDEO_STYLES = ["Cinematic", "Animation", "Documentary", "Music Video", "Horror", "Sci-Fi", "Nature", "Fantasy", "Noir"];

type MusicStage = "idle" | "generating" | "synthesizing";
type VideoStage = "idle" | "generating";
type AudioSource = "tone" | "instrumental" | "full-song";
type BgStage = "instrumental" | "vocals" | "mixing";

// ── Music generation hook ─────────────────────────────────────────────────────

function useMusicGeneration() {
  const [stage, setStage] = useState<MusicStage>("idle");
  const [tracks, setTracks] = useState<LocalCreatedTrack[]>(() => getCreatedTracks());
  const [beatUrls, setBeatUrls] = useState<Record<string, string>>({});
  const [audioSources, setAudioSources] = useState<Record<string, AudioSource>>({});
  const [bgStages, setBgStages] = useState<Record<string, BgStage | null>>({});
  const { toast } = useToast();

  const refresh = useCallback(() => setTracks(getCreatedTracks()), []);

  const setBg = (id: string, s: BgStage | null) =>
    setBgStages((prev) => ({ ...prev, [id]: s }));

  const generate = async (
    prompt: string,
    style: string,
    mood: string,
    withLyrics: boolean,
  ) => {
    // ── Stage 1: Gemini metadata (server, fast) ─────────────────────────────
    setStage("generating");
    let result: any = {};
    try {
      const resp = await fetch("/api/ai/create/music", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, style, mood, withLyrics }),
      });
      if (!resp.ok) throw new Error("API failed");
      result = await resp.json();
    } catch {
      const comp = defaultComposition(style || "pop");
      result = {
        title: prompt.slice(0, 40),
        description: `A ${style || "original"} track with ${mood || "varied"} energy.`,
        genre: style || "pop",
        lyrics: [],
        musicGenPrompt: [style, mood, "music", prompt].filter(Boolean).join(", "),
        ...comp,
      };
    }

    const composition: MusicComposition = {
      bpm: result.bpm,
      key: result.key,
      scale: result.scale,
      chords: result.chords,
      drums: result.drums,
      bassNotes: result.bassNotes,
      melody: result.melody,
      bars: result.bars,
      energy: result.energy,
    };

    // ── Stage 2: Immediate Tone.js synthesis (client, <1 s) ─────────────────
    setStage("synthesizing");
    let toneUrl = "";
    try {
      const { synthesizeBeat } = await import("@/lib/beatSynthesizer");
      toneUrl = await synthesizeBeat(composition);
    } catch (err) {
      console.error("Tone.js synthesis error:", err);
    }

    // Save track & show it immediately so user can play
    const track = saveCreatedTrack({
      prompt,
      style,
      mood,
      title: result.title || prompt.slice(0, 40),
      description: result.description || "",
      genre: result.genre || style,
      lyrics: withLyrics ? (result.lyrics || []) : undefined,
      composition,
    });

    if (toneUrl) {
      setBeatUrls((prev) => ({ ...prev, [track.id]: toneUrl }));
      setAudioSources((prev) => ({ ...prev, [track.id]: "tone" }));
    }
    refresh();
    setStage("idle"); // Re-enable Generate button immediately

    toast({
      title: "Track Ready!",
      description: `"${track.title}" — AI audio generating in background…`,
    });

    // ── Stage 3: Background AI audio generation (client → HuggingFace) ──────
    const mgPrompt = result.musicGenPrompt ||
      [style, mood, "music", prompt].filter(Boolean).join(", ");

    setBg(track.id, "instrumental");

    (async () => {
      try {
        const { generateInstrumental, generateVocals } = await import("@/lib/musicAI");
        const { mixAudioTracks } = await import("@/lib/audioMixer");

        // 3a. Generate instrumental (MusicGen)
        const instUrl = await generateInstrumental(mgPrompt);

        // 3b. If lyrics requested, generate sung vocals (Bark)
        let vocalUrl: string | null = null;
        if (withLyrics && result.lyrics?.length > 0) {
          setBg(track.id, "vocals");
          vocalUrl = await generateVocals(result.lyrics, style);
        }

        if (vocalUrl) {
          // 3c. Mix instrumental + vocals
          setBg(track.id, "mixing");
          const source = instUrl || toneUrl; // prefer MusicGen, fall back to Tone.js
          let finalUrl: string;
          if (source) {
            finalUrl = await mixAudioTracks(source, vocalUrl);
          } else {
            finalUrl = vocalUrl;
          }
          setBeatUrls((prev) => ({ ...prev, [track.id]: finalUrl }));
          setAudioSources((prev) => ({ ...prev, [track.id]: "full-song" }));
          toast({
            title: "Full Song Ready!",
            description: `"${track.title}" — AI instrumental + sung vocals mixed.`,
          });
        } else if (instUrl) {
          // Just the instrumental upgrade
          setBeatUrls((prev) => ({ ...prev, [track.id]: instUrl }));
          setAudioSources((prev) => ({ ...prev, [track.id]: "instrumental" }));
          toast({
            title: "AI Instrumental Ready",
            description: `"${track.title}" upgraded with real AI music.`,
          });
        }
      } catch (err) {
        console.error("[MusicAI] Background generation error:", err);
      } finally {
        setBg(track.id, null);
      }
    })();

    return { track };
  };

  const remove = (id: string) => {
    deleteCreatedTrack(id);
    setBeatUrls((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setAudioSources((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setBgStages((prev) => { const n = { ...prev }; delete n[id]; return n; });
    refresh();
  };

  return { stage, tracks, beatUrls, audioSources, bgStages, generate, remove };
}

// ── Video generation hook ─────────────────────────────────────────────────────

interface VidProgress { phase: string; current: number; total: number; }

function useVideoGeneration() {
  const [stage, setStage] = useState<VideoStage>("idle");
  const [storyboards, setStoryboards] = useState<LocalVideoStoryboard[]>(() => getVideoStoryboards());
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [sceneImgs, setSceneImgs] = useState<Record<string, string[]>>({});
  const [vidProgress, setVidProgress] = useState<Record<string, VidProgress>>({});
  const { toast } = useToast();

  const refresh = useCallback(() => setStoryboards(getVideoStoryboards()), []);

  const generate = async (prompt: string, style: string) => {
    setStage("generating");
    let result: any;
    try {
      const resp = await fetch("/api/ai/create/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, style }),
      });
      if (!resp.ok) throw new Error("API failed");
      result = await resp.json();
    } catch {
      result = {
        title: prompt.slice(0, 50),
        duration: "1:30",
        concept: "A visual journey through the described scene.",
        colorPalette: ["Deep blue", "Silver", "Gold"],
        scenes: [
          { number: 1, duration: "0:00-0:20", description: "Opening establishing shot.", cameraAngle: "Wide", lighting: "Natural", visualNotes: "Sharp focus." },
          { number: 2, duration: "0:20-0:45", description: "Close-up detail shots.", cameraAngle: "Macro", lighting: "Soft", visualNotes: "Shallow depth of field." },
          { number: 3, duration: "0:45-1:10", description: "Sweeping panoramic reveal.", cameraAngle: "Aerial", lighting: "Golden hour", visualNotes: "Wide lens flare." },
        ],
        musicMood: "Atmospheric",
        productionNotes: "Focus on natural beauty and authentic moments.",
      };
    }

    const board = saveVideoStoryboard({
      prompt,
      style,
      title: result.title || prompt.slice(0, 50),
      duration: result.duration || "",
      concept: result.concept || "",
      colorPalette: result.colorPalette || [],
      scenes: result.scenes || [],
      musicMood: result.musicMood || "",
      productionNotes: result.productionNotes || "",
    });

    refresh();
    setStage("idle");
    toast({ title: "Storyboard Ready!", description: `Generating AI visuals for "${board.title}"…` });

    // ── Background: generate actual AI video via Pollinations + Canvas ────────
    const boardId = board.id;
    const scenes = board.scenes;
    const palette = board.colorPalette;

    (async () => {
      try {
        const { generateAIVideo } = await import("@/lib/videoAI");
        const { videoUrl, sceneImages } = await generateAIVideo(
          scenes,
          style,
          palette,
          (p) => {
            setVidProgress((prev) => ({ ...prev, [boardId]: p }));
            // Update scene images as they arrive
            if (p.phase === "images" && p.current > 0) {
              setSceneImgs((prev) => {
                const cur = prev[boardId] || [];
                return { ...prev, [boardId]: sceneImages.slice(0, p.current) };
              });
            }
          }
        );
        setSceneImgs((prev) => ({ ...prev, [boardId]: sceneImages }));
        if (videoUrl) {
          setVideoUrls((prev) => ({ ...prev, [boardId]: videoUrl }));
          toast({ title: "AI Video Ready!", description: `"${board.title}" — your video is ready to play.` });
        } else {
          toast({ title: "Scene Images Ready!", description: `AI images generated for "${board.title}".` });
        }
      } catch (err) {
        console.error("[VideoAI] generation failed:", err);
      } finally {
        setVidProgress((prev) => { const n = { ...prev }; delete n[boardId]; return n; });
      }
    })();
  };

  const remove = (id: string) => {
    deleteVideoStoryboard(id);
    setVideoUrls((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setSceneImgs((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setVidProgress((prev) => { const n = { ...prev }; delete n[id]; return n; });
    refresh();
  };

  return { stage, storyboards, videoUrls, sceneImgs, vidProgress, generate, remove };
}

// ── Chip selector ─────────────────────────────────────────────────────────────

function Chips({ options, value, onChange, color }: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  color: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(value === o ? "" : o)}
          className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
            value === o
              ? `${color} border-current bg-current/10`
              : "text-muted-foreground border-white/10 hover:border-white/30 hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// ── Track card ────────────────────────────────────────────────────────────────

const BG_STAGE_LABELS: Record<BgStage, string> = {
  instrumental: "AI generating instrumental (MusicGen)…",
  vocals: "Bark AI generating sung vocals…",
  mixing: "Mixing full song…",
};

function TrackCard({
  track,
  beatUrl,
  audioSource,
  bgStage,
  onRemove,
}: {
  track: LocalCreatedTrack;
  beatUrl?: string;
  audioSource?: AudioSource;
  bgStage?: BgStage | null;
  onRemove: () => void;
}) {
  const [showLyrics, setShowLyrics] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play(); setPlaying(true); }
  };

  const sourceBadge = audioSource === "full-song"
    ? { label: "✦ Full AI Song", cls: "bg-green-400/10 text-green-400 border-green-400/20" }
    : audioSource === "instrumental"
    ? { label: "♫ AI Instrumental", cls: "bg-blue-400/10 text-blue-400 border-blue-400/20" }
    : audioSource === "tone"
    ? { label: "Synthesized", cls: "bg-white/5 text-muted-foreground border-white/10" }
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-xl border border-white/5 hover:border-orange-400/20 transition-all overflow-hidden"
      data-testid={`track-card-${track.id}`}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-400/10 border border-orange-400/20 flex items-center justify-center shrink-0">
            <Music2 className="w-5 h-5 text-orange-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold text-foreground truncate">{track.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">{track.description}</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-400/10 text-orange-400 border border-orange-400/20 font-display tracking-wider uppercase">{track.genre}</span>
              {track.composition.bpm && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10">{track.composition.bpm} BPM</span>
              )}
              {track.mood && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10">{track.mood}</span>
              )}
              {sourceBadge && (
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-display tracking-wider uppercase ${sourceBadge.cls}`}>
                  {sourceBadge.label}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {beatUrl && (
              <button
                onClick={togglePlay}
                className="p-2 rounded-lg bg-orange-400/10 text-orange-400 hover:bg-orange-400/20 transition-colors"
                data-testid={`button-play-${track.id}`}
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
            )}
            {track.lyrics && track.lyrics.length > 0 && (
              <button
                onClick={() => setShowLyrics(!showLyrics)}
                className="p-2 rounded-lg bg-white/5 text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                data-testid={`button-lyrics-${track.id}`}
              >
                <FileText className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onRemove}
              className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors"
              data-testid={`button-delete-${track.id}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Background AI processing indicator */}
        {bgStage && (
          <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-400/5 border border-orange-400/10">
            <Loader2 className="w-3 h-3 animate-spin text-orange-400 shrink-0" />
            <span className="text-[10px] text-orange-300/80">{BG_STAGE_LABELS[bgStage]}</span>
            <div className="flex-1 h-0.5 bg-white/5 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-orange-400 to-rose-400"
                animate={{ x: ["-100%", "100%"] }}
                transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
              />
            </div>
          </div>
        )}
      </div>

      {beatUrl && (
        <audio ref={audioRef} src={beatUrl} onEnded={() => setPlaying(false)} className="hidden" />
      )}

      {!beatUrl && !bgStage && (
        <div className="mx-4 mb-4 h-8 rounded-lg bg-white/5 flex items-center justify-center">
          <span className="text-xs text-muted-foreground">No audio available</span>
        </div>
      )}

      <AnimatePresence>
        {showLyrics && track.lyrics && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-0 border-t border-white/5 mt-0 space-y-1">
              <p className="text-[10px] font-display tracking-widest uppercase text-orange-400 mt-3 mb-2">Lyrics</p>
              {track.lyrics.map((line, i) => (
                <p key={i} className={`text-sm ${i === 2 || i === 3 ? "font-semibold text-orange-300" : "text-muted-foreground"}`}>
                  {line}
                </p>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Storyboard card ───────────────────────────────────────────────────────────

function StoryboardCard({
  board,
  onRemove,
  videoUrl,
  sceneImages,
  vidProgress,
}: {
  board: LocalVideoStoryboard;
  onRemove: () => void;
  videoUrl?: string;
  sceneImages?: string[];
  vidProgress?: VidProgress;
}) {
  const [expanded, setExpanded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const progressLabel = vidProgress
    ? vidProgress.phase === "images"
      ? `Generating AI scene ${vidProgress.current}/${vidProgress.total}…`
      : vidProgress.phase === "video"
      ? "Assembling AI video…"
      : ""
    : "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-xl border border-white/5 hover:border-violet-400/20 transition-all overflow-hidden"
      data-testid={`storyboard-card-${board.id}`}
    >
      {/* ── Video player (when video is ready) ── */}
      {videoUrl && (
        <div className="relative w-full aspect-video bg-black overflow-hidden">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            loop
            className="w-full h-full object-cover"
            data-testid={`video-player-${board.id}`}
          />
          <div className="absolute top-2 left-2 flex items-center gap-1.5 pointer-events-none">
            <span className="text-[9px] px-2 py-0.5 rounded-full bg-violet-600/80 text-white font-display tracking-widest uppercase backdrop-blur-sm border border-violet-400/30">
              ✦ AI Video
            </span>
          </div>
        </div>
      )}

      {/* ── Scene image strip (while generating or when no video) ── */}
      {!videoUrl && sceneImages && sceneImages.length > 0 && (
        <div className="relative overflow-x-auto flex gap-1.5 p-2 bg-black/30 scrollbar-hidden">
          {board.scenes.map((scene, i) => (
            <div
              key={scene.number}
              className="relative shrink-0 w-28 h-16 rounded-lg overflow-hidden bg-white/5 border border-white/10"
            >
              {sceneImages[i] ? (
                <img
                  src={sceneImages[i]}
                  alt={`Scene ${scene.number}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  {vidProgress && i === vidProgress.current ? (
                    <Loader2 className="w-4 h-4 text-violet-400 animate-spin" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-muted-foreground/30" />
                  )}
                </div>
              )}
              <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-1.5 py-0.5">
                <p className="text-[8px] text-white/80 font-display truncate">S{scene.number}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Progress bar ── */}
      {vidProgress && progressLabel && (
        <div className="mx-4 mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-violet-500/5 border border-violet-500/10">
          <Loader2 className="w-3 h-3 animate-spin text-violet-400 shrink-0" />
          <span className="text-[10px] text-violet-300/80 flex-1 min-w-0 truncate">{progressLabel}</span>
          <div className="w-16 h-0.5 bg-white/5 rounded-full overflow-hidden shrink-0">
            <motion.div
              className="h-full bg-gradient-to-r from-violet-400 to-pink-400"
              animate={{ x: ["-100%", "100%"] }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
            />
          </div>
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0">
            <Video className="w-5 h-5 text-violet-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold text-foreground truncate">{board.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{board.concept}</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/20 font-display tracking-wider uppercase">{board.style}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10">{board.duration}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10">{board.scenes.length} scenes</span>
              {videoUrl && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/20 font-display">✦ AI Video</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-2 rounded-lg bg-white/5 text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
              data-testid={`button-expand-${board.id}`}
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              onClick={onRemove}
              className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors"
              data-testid={`button-delete-board-${board.id}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {board.colorPalette?.length > 0 && (
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <span className="text-[10px] text-muted-foreground">Palette:</span>
            {board.colorPalette.map((c) => (
              <span key={c} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-foreground border border-white/10">{c}</span>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-4">
              {board.scenes.map((scene, i) => (
                <div key={scene.number} className="flex gap-3">
                  {/* Scene thumbnail if available */}
                  {sceneImages?.[i] ? (
                    <div className="w-12 h-8 rounded-md overflow-hidden shrink-0 mt-0.5 border border-white/10">
                      <img src={sceneImages[i]} alt="" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0 mt-0.5">
                      <span className="text-[10px] font-bold text-violet-400">{scene.number}</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-display font-semibold text-foreground">Scene {scene.number}</span>
                      <span className="text-[10px] text-muted-foreground">{scene.duration}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed mb-1">{scene.description}</p>
                    <div className="flex flex-wrap gap-2">
                      {scene.cameraAngle && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10 flex items-center gap-1">
                          <Camera className="w-2.5 h-2.5" /> {scene.cameraAngle}
                        </span>
                      )}
                      {scene.lighting && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/10">
                          {scene.lighting}
                        </span>
                      )}
                    </div>
                    {scene.visualNotes && (
                      <p className="text-[10px] text-violet-400/70 mt-1 italic">{scene.visualNotes}</p>
                    )}
                  </div>
                </div>
              ))}

              {board.productionNotes && (
                <div className="mt-4 p-3 rounded-xl bg-violet-500/5 border border-violet-500/10">
                  <p className="text-[10px] font-display tracking-widest uppercase text-violet-400 mb-1">Production Notes</p>
                  <p className="text-xs text-muted-foreground">{board.productionNotes}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CreatePage() {
  const [tab, setTab] = useState<"music" | "video">("music");

  const music = useMusicGeneration();
  const video = useVideoGeneration();

  const [musicPrompt, setMusicPrompt] = useState("");
  const [musicStyle, setMusicStyle]   = useState("");
  const [musicMood, setMusicMood]     = useState("");
  const [withLyrics, setWithLyrics]   = useState(true);

  const [videoPrompt, setVideoPrompt] = useState("");
  const [videoStyle, setVideoStyle]   = useState("Cinematic");

  const musicBusy = music.stage !== "idle";
  const videoBusy = video.stage !== "idle";

  const handleGenerateMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!musicPrompt.trim() || musicBusy) return;
    await music.generate(musicPrompt.trim(), musicStyle, musicMood, withLyrics);
    setMusicPrompt("");
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoPrompt.trim() || videoBusy) return;
    await video.generate(videoPrompt.trim(), videoStyle);
    setVideoPrompt("");
  };

  const musicStageLabel: Record<string, string> = {
    generating: "Writing composition with AI…",
    synthesizing: "Synthesizing preview beat…",
    idle: "",
  };

  return (
    <SidebarLayout>
      <div className="flex-1 flex flex-col h-full overflow-y-auto scrollbar-hidden">

        {/* Header */}
        <div className="px-4 md:px-6 pt-16 pb-4 md:pb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-orange-400/10 border border-orange-400/20 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-display font-bold text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-rose-400 to-violet-400">
                Create
              </h1>
              <p className="text-xs text-muted-foreground font-display tracking-widest uppercase">AI Generative Studio</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground max-w-xl mt-2">
            Generate complete AI songs with real sung vocals, or cinematic video storyboards.
          </p>
        </div>

        {/* Tabs */}
        <div className="px-4 md:px-6 mb-4 md:mb-6">
          <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-1 w-full sm:w-auto">
            <button
              onClick={() => setTab("music")}
              data-testid="tab-music"
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 md:px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                tab === "music"
                  ? "bg-orange-400/15 text-orange-400 border border-orange-400/30 shadow-[0_0_12px_rgba(251,146,60,0.2)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Music2 className="w-4 h-4" />
              AI Music
            </button>
            <button
              onClick={() => setTab("video")}
              data-testid="tab-video"
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 md:px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                tab === "video"
                  ? "bg-violet-500/15 text-violet-400 border border-violet-500/30 shadow-[0_0_12px_rgba(139,92,246,0.2)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Video className="w-4 h-4" />
              AI Video
            </button>
          </div>
        </div>

        <div className="px-4 md:px-6 pb-10 flex flex-col gap-6">
          <AnimatePresence mode="wait">

            {/* ── Music Tab ── */}
            {tab === "music" && (
              <motion.div
                key="music"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                {/* Generator card */}
                <div className="glass-panel rounded-2xl p-4 md:p-6 border border-orange-400/10 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-orange-400 via-rose-400 to-transparent" />

                  <div className="mb-4 md:mb-5">
                    <h2 className="font-display tracking-widest uppercase text-sm text-orange-400 flex items-center gap-2">
                      <Mic2 className="w-4 h-4" /> Describe Your Song
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      AI composes the track instantly, then upgrades to real AI music + sung vocals in the background.
                    </p>
                  </div>

                  <form onSubmit={handleGenerateMusic} className="flex flex-col gap-4 md:gap-5">
                    <textarea
                      value={musicPrompt}
                      onChange={(e) => setMusicPrompt(e.target.value)}
                      placeholder="A lo-fi hip-hop track about late nights in Tokyo, rainy, nostalgic with a jazzy piano loop…"
                      rows={3}
                      disabled={musicBusy}
                      data-testid="input-music-prompt"
                      className="w-full resize-none rounded-xl bg-white/5 border border-white/10 focus:border-orange-400/50 focus:ring-2 focus:ring-orange-400/20 outline-none px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 transition-all disabled:opacity-50"
                    />

                    <div>
                      <label className="text-xs font-display tracking-widest uppercase text-muted-foreground mb-2 block">Style</label>
                      <Chips options={MUSIC_STYLES} value={musicStyle} onChange={setMusicStyle} color="text-orange-400" />
                    </div>

                    <div>
                      <label className="text-xs font-display tracking-widest uppercase text-muted-foreground mb-2 block">Mood</label>
                      <Chips options={MUSIC_MOODS} value={musicMood} onChange={setMusicMood} color="text-rose-400" />
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <div
                          onClick={() => setWithLyrics(!withLyrics)}
                          data-testid="toggle-lyrics"
                          className={`w-10 h-5 rounded-full relative transition-colors ${withLyrics ? "bg-orange-400" : "bg-white/10"}`}
                        >
                          <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${withLyrics ? "translate-x-5" : "translate-x-0"}`} />
                        </div>
                        <div>
                          <span className="text-sm text-foreground">Sung lyrics (Bark AI)</span>
                          <p className="text-[10px] text-muted-foreground">Generates actual sung vocals — takes longer</p>
                        </div>
                      </label>

                      <button
                        type="submit"
                        disabled={!musicPrompt.trim() || musicBusy}
                        data-testid="button-generate-music"
                        className="w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-display font-bold text-sm uppercase tracking-widest shadow-[0_0_20px_rgba(251,146,60,0.3)] hover:shadow-[0_0_30px_rgba(251,146,60,0.5)] hover:scale-105 transition-all disabled:opacity-40 disabled:hover:scale-100"
                      >
                        {musicBusy ? (
                          <><Loader2 className="w-4 h-4 animate-spin" />{musicStageLabel[music.stage]}</>
                        ) : (
                          <><Sparkles className="w-4 h-4" />Generate Song</>
                        )}
                      </button>
                    </div>

                    {/* Stage 1 progress (blocking) */}
                    <AnimatePresence>
                      {musicBusy && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden space-y-2"
                        >
                          {(["generating", "synthesizing"] as const).map((s, i) => {
                            const isActive = music.stage === s;
                            const isDone   = music.stage === "synthesizing" && i === 0;
                            return (
                              <div key={s} className={`flex items-center gap-3 transition-opacity ${isActive ? "opacity-100" : isDone ? "opacity-40" : "opacity-30"}`}>
                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isActive ? "border-orange-400" : isDone ? "border-green-400 bg-green-400/20" : "border-white/20"}`}>
                                  {isDone ? <Zap className="w-2.5 h-2.5 text-green-400" />
                                  : isActive ? <Loader2 className="w-2.5 h-2.5 text-orange-400 animate-spin" />
                                  : null}
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {s === "generating" ? "AI writing composition + lyrics…" : "Synthesizing preview beat…"}
                                </span>
                                {isActive && (
                                  <div className="flex-1 h-0.5 bg-white/5 rounded-full overflow-hidden">
                                    <motion.div
                                      className="h-full bg-gradient-to-r from-orange-400 to-rose-400"
                                      animate={{ x: ["-100%", "100%"] }}
                                      transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* Background AI stages (shown during stage 1 as "coming soon") */}
                          <div className="opacity-20 flex items-center gap-3">
                            <div className="w-5 h-5 rounded-full border-2 border-white/20" />
                            <span className="text-xs text-muted-foreground">MusicGen AI instrumental (background)…</span>
                          </div>
                          {withLyrics && (
                            <div className="opacity-20 flex items-center gap-3">
                              <div className="w-5 h-5 rounded-full border-2 border-white/20" />
                              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <Radio className="w-3 h-3" /> Bark AI vocal singing (background)…
                              </span>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
                </div>

                {/* AI pipeline info */}
                <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-orange-400/5 border border-orange-400/10">
                  <Radio className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    <span className="text-orange-400 font-medium">How it works:</span> Your track appears instantly with a synthesized preview. In the background, MusicGen generates a real AI instrumental, and if lyrics are enabled, Bark AI generates actual sung vocals — then they're mixed into a full song. This can take 2–5 minutes.
                  </div>
                </div>

                {/* Tracks library */}
                {music.tracks.length > 0 && (
                  <div>
                    <h3 className="font-display tracking-widest uppercase text-xs text-muted-foreground mb-3 flex items-center gap-2">
                      <Music2 className="w-3.5 h-3.5" /> Generated Tracks ({music.tracks.length})
                    </h3>
                    <div className="space-y-3">
                      {music.tracks.map((track) => (
                        <TrackCard
                          key={track.id}
                          track={track}
                          beatUrl={music.beatUrls[track.id]}
                          audioSource={music.audioSources[track.id]}
                          bgStage={music.bgStages[track.id]}
                          onRemove={() => music.remove(track.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {music.tracks.length === 0 && !musicBusy && (
                  <div className="text-center py-12 md:py-16 text-muted-foreground">
                    <Music2 className="w-12 h-12 mx-auto mb-3 opacity-10" />
                    <p className="font-display tracking-widest uppercase text-xs">Describe a song above to get started</p>
                  </div>
                )}
              </motion.div>
            )}

            {/* ── Video Tab ── */}
            {tab === "video" && (
              <motion.div
                key="video"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div className="glass-panel rounded-2xl p-4 md:p-6 border border-violet-500/10 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-violet-500 via-purple-400 to-transparent" />

                  <h2 className="font-display tracking-widest uppercase text-sm text-violet-400 flex items-center gap-2 mb-1">
                    <Camera className="w-4 h-4" /> Describe Your Video
                  </h2>
                  <p className="text-xs text-muted-foreground mb-4 md:mb-5">
                    AI generates a cinematic storyboard with scenes, camera angles, and visual direction.
                  </p>

                  <form onSubmit={handleGenerateVideo} className="flex flex-col gap-4 md:gap-5">
                    <textarea
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      placeholder="A cinematic short film about an astronaut discovering an ancient alien city on Mars, with sweeping landscape shots and dramatic close-ups…"
                      rows={3}
                      disabled={videoBusy}
                      data-testid="input-video-prompt"
                      className="w-full resize-none rounded-xl bg-white/5 border border-white/10 focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20 outline-none px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 transition-all disabled:opacity-50"
                    />

                    <div>
                      <label className="text-xs font-display tracking-widest uppercase text-muted-foreground mb-2 block">Visual Style</label>
                      <Chips options={VIDEO_STYLES} value={videoStyle} onChange={setVideoStyle} color="text-violet-400" />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!videoPrompt.trim() || videoBusy}
                        data-testid="button-generate-video"
                        className="w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 text-white font-display font-bold text-sm uppercase tracking-widest shadow-[0_0_20px_rgba(139,92,246,0.3)] hover:shadow-[0_0_30px_rgba(139,92,246,0.5)] hover:scale-105 transition-all disabled:opacity-40 disabled:hover:scale-100"
                      >
                        {videoBusy ? (
                          <><Loader2 className="w-4 h-4 animate-spin" />Generating…</>
                        ) : (
                          <><Sparkles className="w-4 h-4" />Generate</>
                        )}
                      </button>
                    </div>

                    <AnimatePresence>
                      {videoBusy && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="flex items-center gap-3">
                            <Loader2 className="w-4 h-4 text-violet-400 animate-spin shrink-0" />
                            <span className="text-xs text-muted-foreground">AI is writing your storyboard…</span>
                            <div className="flex-1 h-0.5 bg-white/5 rounded-full overflow-hidden">
                              <motion.div
                                className="h-full bg-gradient-to-r from-violet-500 to-purple-400"
                                animate={{ x: ["-100%", "100%"] }}
                                transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
                              />
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
                </div>

                {video.storyboards.length > 0 && (
                  <div>
                    <h3 className="font-display tracking-widest uppercase text-xs text-muted-foreground mb-3 flex items-center gap-2">
                      <Video className="w-3.5 h-3.5" /> Generated Storyboards ({video.storyboards.length})
                    </h3>
                    <div className="space-y-3">
                      {video.storyboards.map((board) => (
                        <StoryboardCard
                          key={board.id}
                          board={board}
                          videoUrl={video.videoUrls[board.id]}
                          sceneImages={video.sceneImgs[board.id]}
                          vidProgress={video.vidProgress[board.id]}
                          onRemove={() => video.remove(board.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {video.storyboards.length === 0 && !videoBusy && (
                  <div className="text-center py-12 md:py-16 text-muted-foreground">
                    <Video className="w-12 h-12 mx-auto mb-3 opacity-10" />
                    <p className="font-display tracking-widest uppercase text-xs">Describe a video above to generate a storyboard</p>
                  </div>
                )}
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>
    </SidebarLayout>
  );
}
