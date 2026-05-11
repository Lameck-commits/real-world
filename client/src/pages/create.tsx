import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles, Music2, Video, Loader2, Play, Pause, Trash2,
  ChevronDown, ChevronUp, Mic2, Camera, Zap, FileText, ImageIcon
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

// ── Music generation hook ─────────────────────────────────────────────────────

function useMusicGeneration() {
  const [stage, setStage] = useState<MusicStage>("idle");
  const [tracks, setTracks] = useState<LocalCreatedTrack[]>(() => getCreatedTracks());
  const [beatUrls, setBeatUrls] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const refresh = useCallback(() => setTracks(getCreatedTracks()), []);

  const generate = async (
    prompt: string,
    style: string,
    mood: string,
    withLyrics: boolean,
  ) => {
    setStage("generating");
    let result: any;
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

    // If MusicGen returned real audio, use it directly — skip Tone.js synthesis
    let audioUrl: string = result.audio || "";

    if (!audioUrl) {
      setStage("synthesizing");
      try {
        const { synthesizeBeat } = await import("@/lib/beatSynthesizer");
        audioUrl = await synthesizeBeat(composition);
      } catch (err) {
        console.error("Synthesis fallback error:", err);
      }
    }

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

    if (audioUrl) setBeatUrls((prev) => ({ ...prev, [track.id]: audioUrl }));
    refresh();
    setStage("idle");
    const isAI = result.audio ? "AI audio generated" : "Beat synthesized";
    toast({ title: "Track Ready!", description: `${isAI}: "${track.title}"` });
    return { track, audioUrl };
  };

  const remove = (id: string) => {
    deleteCreatedTrack(id);
    setBeatUrls((prev) => { const n = { ...prev }; delete n[id]; return n; });
    refresh();
  };

  return { stage, tracks, beatUrls, setBeatUrls, generate, remove };
}

// ── Video generation hook ─────────────────────────────────────────────────────

function useVideoGeneration() {
  const [stage, setStage] = useState<VideoStage>("idle");
  const [storyboards, setStoryboards] = useState<LocalVideoStoryboard[]>(() => getVideoStoryboards());
  const [coverImages, setCoverImages] = useState<Record<string, string>>({});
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

    // Store AI-generated cover image in state (not localStorage — too large)
    if (result.coverImage) {
      setCoverImages((prev) => ({ ...prev, [board.id]: result.coverImage }));
    }

    refresh();
    setStage("idle");
    const hasImage = result.coverImage ? " with AI visual" : "";
    toast({ title: "Storyboard Ready!", description: `"${board.title}" generated${hasImage}.` });
  };

  const remove = (id: string) => {
    deleteVideoStoryboard(id);
    setCoverImages((prev) => { const n = { ...prev }; delete n[id]; return n; });
    refresh();
  };

  return { stage, storyboards, coverImages, generate, remove };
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

function TrackCard({
  track,
  beatUrl,
  onRemove,
}: {
  track: LocalCreatedTrack;
  beatUrl?: string;
  onRemove: () => void;
}) {
  const [showLyrics, setShowLyrics] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  const isAIAudio = beatUrl?.startsWith("data:audio");

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play(); setPlaying(true); }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-xl p-4 border border-white/5 hover:border-orange-400/20 transition-all"
      data-testid={`track-card-${track.id}`}
    >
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
            {beatUrl && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-display tracking-wider uppercase ${
                isAIAudio
                  ? "bg-green-400/10 text-green-400 border-green-400/20"
                  : "bg-white/5 text-muted-foreground border-white/10"
              }`}>
                {isAIAudio ? "✦ AI Audio" : "Synthesized"}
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

      {beatUrl && (
        <audio ref={audioRef} src={beatUrl} onEnded={() => setPlaying(false)} className="hidden" />
      )}

      {!beatUrl && (
        <div className="mt-3 h-8 rounded-lg bg-white/5 flex items-center justify-center">
          <span className="text-xs text-muted-foreground">Audio generates on play…</span>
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
            <div className="mt-4 pt-4 border-t border-white/5 space-y-1">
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
  coverImage,
}: {
  board: LocalVideoStoryboard;
  onRemove: () => void;
  coverImage?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-xl border border-white/5 hover:border-violet-400/20 transition-all overflow-hidden"
      data-testid={`storyboard-card-${board.id}`}
    >
      {/* AI-generated cover image banner */}
      {coverImage && (
        <div className="relative w-full h-40 sm:h-48 overflow-hidden">
          <img
            src={coverImage}
            alt={board.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-background/90" />
          <div className="absolute bottom-2 left-3 flex items-center gap-1.5">
            <ImageIcon className="w-3 h-3 text-violet-300" />
            <span className="text-[9px] px-2 py-0.5 rounded-full bg-violet-500/70 text-white font-display tracking-widest uppercase backdrop-blur-sm border border-violet-400/30">
              AI Visual
            </span>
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

        {/* Color palette */}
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
              {board.scenes.map((scene) => (
                <div key={scene.number} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold text-violet-400">{scene.number}</span>
                  </div>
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

  // Music form state
  const [musicPrompt, setMusicPrompt]   = useState("");
  const [musicStyle, setMusicStyle]     = useState("");
  const [musicMood, setMusicMood]       = useState("");
  const [withLyrics, setWithLyrics]     = useState(false);

  // Video form state
  const [videoPrompt, setVideoPrompt]   = useState("");
  const [videoStyle, setVideoStyle]     = useState("Cinematic");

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
    generating: "Generating with AI…",
    synthesizing: "Synthesizing beat…",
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
          <p className="text-sm text-muted-foreground max-w-xl mt-2 md:mt-3">
            Generate full music tracks or cinematic video visuals — all powered by AI.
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

                  <h2 className="font-display tracking-widest uppercase text-sm text-orange-400 flex items-center gap-2 mb-4 md:mb-5">
                    <Mic2 className="w-4 h-4" /> Describe Your Music
                  </h2>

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
                        <span className="text-sm text-muted-foreground">Generate lyrics</span>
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
                          <><Sparkles className="w-4 h-4" />Generate</>
                        )}
                      </button>
                    </div>

                    {/* Progress bars */}
                    <AnimatePresence>
                      {musicBusy && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden space-y-2"
                        >
                          {(["generating", "synthesizing"] as const).map((s, i) => {
                            const isActive  = music.stage === s;
                            const isDone    = music.stage === "synthesizing" && i === 0;
                            const label     = s === "generating"
                              ? "Generating AI music (may take up to 60 s)"
                              : "Synthesizing fallback beat…";
                            return (
                              <div key={s} className={`flex items-center gap-3 transition-opacity ${isActive ? "opacity-100" : isDone ? "opacity-40" : "opacity-30"}`}>
                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isActive ? "border-orange-400" : isDone ? "border-green-400 bg-green-400/20" : "border-white/20"}`}>
                                  {isDone    ? <Zap className="w-2.5 h-2.5 text-green-400" />
                                  : isActive ? <Loader2 className="w-2.5 h-2.5 text-orange-400 animate-spin" />
                                  : null}
                                </div>
                                <span className="text-xs text-muted-foreground">{label}</span>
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
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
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
                          onRemove={() => music.remove(track.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {music.tracks.length === 0 && !musicBusy && (
                  <div className="text-center py-12 md:py-16 text-muted-foreground">
                    <Music2 className="w-12 h-12 mx-auto mb-3 opacity-10" />
                    <p className="font-display tracking-widest uppercase text-xs">Describe a track above to get started</p>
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
                {/* Generator card */}
                <div className="glass-panel rounded-2xl p-4 md:p-6 border border-violet-500/10 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-violet-500 via-purple-400 to-transparent" />

                  <h2 className="font-display tracking-widest uppercase text-sm text-violet-400 flex items-center gap-2 mb-1">
                    <Camera className="w-4 h-4" /> Describe Your Video
                  </h2>
                  <p className="text-xs text-muted-foreground mb-4 md:mb-5">
                    AI generates a real cinematic scene image plus a full storyboard with scenes, camera angles, and visual direction.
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
                          <><Loader2 className="w-4 h-4 animate-spin" />Generating visuals…</>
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
                          <div className="space-y-2">
                            {[
                              { label: "Writing storyboard with AI…", color: "from-violet-500 to-purple-400" },
                              { label: "Generating scene visual with AI…", color: "from-violet-400 to-pink-400" },
                            ].map(({ label, color }, i) => (
                              <div key={i} className="flex items-center gap-3">
                                <Loader2 className="w-4 h-4 text-violet-400 animate-spin shrink-0" />
                                <span className="text-xs text-muted-foreground">{label}</span>
                                <div className="flex-1 h-0.5 bg-white/5 rounded-full overflow-hidden">
                                  <motion.div
                                    className={`h-full bg-gradient-to-r ${color}`}
                                    animate={{ x: ["-100%", "100%"] }}
                                    transition={{ repeat: Infinity, duration: 1.4 + i * 0.3, ease: "linear" }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
                </div>

                {/* Storyboards library */}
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
                          coverImage={video.coverImages[board.id]}
                          onRemove={() => video.remove(board.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {video.storyboards.length === 0 && !videoBusy && (
                  <div className="text-center py-12 md:py-16 text-muted-foreground">
                    <Video className="w-12 h-12 mx-auto mb-3 opacity-10" />
                    <p className="font-display tracking-widest uppercase text-xs">Describe a video above to generate visuals</p>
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
