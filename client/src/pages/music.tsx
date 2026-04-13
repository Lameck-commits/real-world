import { SidebarLayout, useSidebar } from "@/components/layout/SidebarLayout";
import {
  useMusicProjects,
  useMusicProject,
  useCreateMusicProject,
  useUploadVocal,
  useMixMusic,
} from "@/hooks/use-music";
import { useState, useRef, useEffect } from "react";
import { Music, Plus, Loader2, Mic, Upload, Settings2, Disc3, Zap } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function MusicPage() {
  const projectsHook = useMusicProjects();
  const projects = projectsHook.data;
  const createProjectMutation = useCreateMusicProject();
  const uploadVocalMutation = useUploadVocal();
  const mixMusicMutation = useMixMusic();
  const { mixStage } = mixMusicMutation;
  const { setIsCollapsed } = useSidebar();

  const [activeId, setActiveId] = useState<string | null>(null);
  const projectHook = useMusicProject(activeId);
  const activeProject = projectHook.data;

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [genre, setGenre] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Beat URLs cache: projectId → blob URL (ephemeral, reconstructed from composition)
  const [beatUrls, setBeatUrls] = useState<Record<string, string>>({});
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  // Auto-synthesize beat when switching to a project that has a composition
  const synthesizingFor = useRef<string | null>(null);
  useEffect(() => {
    if (!activeProject?.composition) return;
    if (beatUrls[activeProject.id]) return; // already in cache
    if (synthesizingFor.current === activeProject.id) return; // already in progress

    synthesizingFor.current = activeProject.id;
    setIsSynthesizing(true);
    import("@/lib/beatSynthesizer").then(({ synthesizeBeat }) =>
      synthesizeBeat(activeProject.composition!)
        .then((url) => {
          setBeatUrls((prev) => ({ ...prev, [activeProject.id]: url }));
        })
        .catch((err) => console.error("Auto-synthesis error:", err))
        .finally(() => {
          setIsSynthesizing(false);
          synthesizingFor.current = null;
        })
    );
  }, [activeProject?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !genre.trim()) return;

    const { project, beatUrl } = await createProjectMutation.mutateAsync({ name, genre });
    if (beatUrl) setBeatUrls((prev) => ({ ...prev, [project.id]: beatUrl }));
    projectsHook.refresh();
    setName("");
    setGenre("");
    setIsCreating(false);
    setActiveId(project.id);
    setIsCollapsed(true);
  };

  const handleSelectProject = (id: string) => {
    setActiveId(id);
    setIsCreating(false);
    setIsCollapsed(true);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeId) return;
    uploadVocalMutation.mutate({
      id: activeId,
      file,
      onDone: () => {
        projectHook.refresh();
        projectsHook.refresh();
      },
    });
  };

  const handleMix = () => {
    if (!activeId) return;
    const beatUrl = activeId ? beatUrls[activeId] ?? null : null;
    mixMusicMutation.mutate(activeId, beatUrl, () => {
      projectHook.refresh();
      projectsHook.refresh();
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "beat_ready": return "text-blue-400";
      case "vocal_added": return "text-yellow-400";
      case "mixed": return "text-green-400";
      default: return "text-muted-foreground";
    }
  };

  const activeBeatUrl = activeId ? beatUrls[activeId] ?? null : null;

  const stageLabel: Record<string, string> = {
    composing: "Composing with AI…",
    synthesizing: "Synthesizing audio…",
    idle: "",
  };

  // ── Sidebar track list ────────────────────────────────────────────────────
  const MusicTracksFooter = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5 flex items-center justify-between">
        <h2 className="font-display font-semibold text-sm text-blue-400">Tracks</h2>
        <button
          onClick={() => { setIsCreating(true); setActiveId(null); }}
          className="p-1.5 rounded-md bg-blue-400/10 text-blue-400 hover:bg-blue-400/20 transition-colors"
          data-testid="button-new-track-mobile"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1 scrollbar-hidden max-h-[300px]">
        {projects?.map((project) => (
          <div
            key={project.id}
            onClick={() => handleSelectProject(project.id)}
            data-testid={`track-item-${project.id}`}
            className={`flex items-center gap-2 p-2 rounded-md cursor-pointer transition-all ${
              activeId === project.id && !isCreating
                ? "bg-blue-400/10 border border-blue-400/20"
                : "hover:bg-white/5 border border-transparent"
            }`}
          >
            <Disc3 className={`w-3.5 h-3.5 shrink-0 ${getStatusColor(project.status)}`} />
            <p className="text-xs font-medium truncate text-foreground">{project.name}</p>
          </div>
        ))}
      </div>
    </div>
  );

  // ── Step indicator ────────────────────────────────────────────────────────
  const renderStep = (step: number, title: string, icon: React.ReactNode, currentStatus: string) => {
    const statusMap: Record<string, number> = { beat_ready: 1, vocal_added: 2, mixed: 3 };
    const current = statusMap[currentStatus] ?? 0;
    const done = current >= step;
    const active = current + 1 === step;
    return (
      <div className={`flex flex-col items-center gap-2 transition-all ${done ? "opacity-100" : active ? "opacity-70" : "opacity-30 grayscale"}`}>
        <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
          done
            ? "border-blue-400 bg-blue-400/20 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.5)]"
            : "border-white/20 bg-white/5 text-muted-foreground"
        }`}>
          {icon}
        </div>
        <span className="text-xs font-display tracking-widest uppercase">{title}</span>
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SidebarLayout footerSlot={MusicTracksFooter}>
      <div className="flex h-full w-full">

        {/* Desktop track list */}
        <div className="w-64 glass-panel border-r border-white/5 flex flex-col relative z-10 hidden lg:flex">
          <div className="p-4 border-b border-white/5 flex items-center justify-between">
            <h2 className="font-display font-semibold text-lg text-blue-400">Tracks</h2>
            <button
              onClick={() => { setIsCreating(true); setActiveId(null); }}
              className="p-2 rounded-lg bg-blue-400/10 text-blue-400 hover:bg-blue-400/20 transition-colors"
              data-testid="button-new-track"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-hidden">
            {projects?.map((project) => (
              <div
                key={project.id}
                onClick={() => handleSelectProject(project.id)}
                data-testid={`desktop-track-${project.id}`}
                className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${
                  activeId === project.id && !isCreating
                    ? "bg-blue-400/10 border border-blue-400/20"
                    : "hover:bg-white/5 border border-transparent"
                }`}
              >
                <Disc3 className={`w-4 h-4 shrink-0 ${getStatusColor(project.status)}`} />
                <div className="truncate">
                  <p className="text-sm font-medium truncate text-foreground">{project.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{project.genre}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Main area */}
        <div className="flex-1 flex flex-col relative z-10 bg-background/50 backdrop-blur-sm overflow-y-auto scrollbar-hidden">

          {/* New track form */}
          {(isCreating || (!activeId && !projects?.length)) ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex items-center justify-center p-6"
            >
              <div className="w-full max-w-md glass-panel rounded-2xl p-8 relative overflow-hidden neon-border hover:border-blue-400/70 hover:shadow-[0_0_30px_rgba(59,130,246,0.2)]">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 to-cyan-500" />

                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 rounded-xl bg-blue-400/20 flex items-center justify-center">
                    <Music className="w-6 h-6 text-blue-400" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-display font-bold">New Track</h2>
                    <p className="text-muted-foreground text-sm">AI composes & synthesizes your beat</p>
                  </div>
                </div>

                {/* Generation stages */}
                <AnimatePresence>
                  {createProjectMutation.isPending && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mb-6 overflow-hidden"
                    >
                      <div className="bg-blue-400/5 border border-blue-400/20 rounded-xl p-4 flex items-center gap-3">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-blue-300">
                            {stageLabel[createProjectMutation.stage] || "Working…"}
                          </p>
                          <div className="flex gap-1 mt-1.5">
                            {(["composing", "synthesizing"] as const).map((s) => (
                              <div
                                key={s}
                                className={`h-1 flex-1 rounded-full transition-all ${
                                  createProjectMutation.stage === s
                                    ? "bg-blue-400"
                                    : createProjectMutation.stage === "synthesizing" && s === "composing"
                                    ? "bg-blue-400/60"
                                    : "bg-white/10"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleCreate} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-foreground/80 mb-2">Track Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Neon Nights"
                      data-testid="input-track-name"
                      className="w-full bg-card/50 border border-white/10 rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/50 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground/80 mb-2">Genre / Style</label>
                    <input
                      type="text"
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                      placeholder="Synthwave, 120bpm"
                      data-testid="input-track-genre"
                      className="w-full bg-card/50 border border-white/10 rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/50 transition-all"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {["Trap","Hip-Hop","Synthwave","EDM","Lo-fi","Rock"].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGenre(g)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          genre === g
                            ? "bg-blue-400/20 border-blue-400/50 text-blue-300"
                            : "bg-white/5 border-white/10 text-muted-foreground hover:border-blue-400/30 hover:text-foreground"
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!name.trim() || !genre.trim() || createProjectMutation.isPending}
                    data-testid="button-create-beat"
                    className="w-full py-4 mt-4 rounded-xl font-display font-bold tracking-widest uppercase bg-gradient-to-r from-blue-400 to-cyan-500 text-white shadow-[0_0_20px_hsla(200,100%,50%,0.3)] hover:shadow-[0_0_30px_hsla(200,100%,50%,0.5)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {createProjectMutation.isPending ? (
                      <><Loader2 className="w-5 h-5 animate-spin" /> {stageLabel[createProjectMutation.stage] || "Generating…"}</>
                    ) : (
                      <><Zap className="w-5 h-5" /> Generate Beat</>
                    )}
                  </button>
                </form>
              </div>
            </motion.div>

          /* Active project view */
          ) : activeId ? (
            <div className="max-w-4xl mx-auto w-full p-6 md:p-12">
              {activeProject ? (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">

                  {/* Header */}
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
                    <div>
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-display tracking-widest uppercase mb-4 text-blue-400">
                        {activeProject.composition && (
                          <span className="text-muted-foreground">{activeProject.composition.bpm} BPM · {activeProject.composition.key} {activeProject.composition.scale}</span>
                        )}
                        <span>{activeProject.genre}</span>
                      </div>
                      <h1 className="text-4xl md:text-5xl font-display font-bold text-glow text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-white">
                        {activeProject.name}
                      </h1>
                    </div>

                    {/* Pipeline */}
                    <div className="flex items-center gap-6 glass-panel px-6 py-4 rounded-2xl">
                      {renderStep(1, "Beat", <Music className="w-4 h-4" />, activeProject.status)}
                      <div className="w-8 h-px bg-white/20" />
                      {renderStep(2, "Vocals", <Mic className="w-4 h-4" />, activeProject.status)}
                      <div className="w-8 h-px bg-white/20" />
                      {renderStep(3, "Mix", <Settings2 className="w-4 h-4" />, activeProject.status)}
                    </div>
                  </div>

                  {/* Step 1: Beat */}
                  <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-blue-400">
                    <h3 className="font-display tracking-widest uppercase text-sm mb-4 text-blue-400 flex items-center gap-2">
                      <Music className="w-4 h-4" /> AI Beat
                      {activeProject.composition && (
                        <span className="text-muted-foreground text-xs normal-case font-sans font-normal tracking-normal">
                          · {activeProject.composition.chords.join(" – ")}
                        </span>
                      )}
                    </h3>

                    {isSynthesizing ? (
                      <div className="flex items-center gap-3 py-4">
                        <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                        <span className="text-sm text-muted-foreground">Synthesizing audio…</span>
                        <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                          <motion.div
                            className="h-full bg-gradient-to-r from-blue-400 to-cyan-500"
                            animate={{ x: ["-100%", "100%"] }}
                            transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                          />
                        </div>
                      </div>
                    ) : activeBeatUrl ? (
                      <audio controls src={activeBeatUrl} className="w-full" />
                    ) : (
                      <div className="flex items-center gap-3 py-4 text-muted-foreground text-sm">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading beat…
                      </div>
                    )}
                  </div>

                  {/* Step 2: Vocals */}
                  {(activeProject.status === "beat_ready" || activeProject.status === "vocal_added" || activeProject.status === "mixed") && (
                    <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-yellow-400">
                      <h3 className="font-display tracking-widest uppercase text-sm mb-4 text-yellow-400 flex items-center gap-2">
                        <Mic className="w-4 h-4" /> Vocal Track
                      </h3>

                      {activeProject.vocalUrl ? (
                        <audio controls src={activeProject.vocalUrl} className="w-full" />
                      ) : (
                        <div className="border-2 border-dashed border-white/10 hover:border-yellow-400/50 transition-colors rounded-xl p-8 flex flex-col items-center justify-center text-center">
                          <Upload className="w-8 h-8 text-muted-foreground mb-4" />
                          <p className="text-foreground font-medium mb-2">Upload your vocal recording</p>
                          <p className="text-sm text-muted-foreground mb-6">Record yourself, then upload to mix over the beat</p>
                          <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileUpload}
                            accept="audio/*"
                            className="hidden"
                          />
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploadVocalMutation.isPending}
                            data-testid="button-upload-vocal"
                            className="px-6 py-3 rounded-lg bg-yellow-400/10 text-yellow-400 hover:bg-yellow-400/20 font-medium transition-colors flex items-center gap-2"
                          >
                            {uploadVocalMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            Select Audio File
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step 3: Mix */}
                  {activeProject.status === "vocal_added" && (
                    <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-green-400">
                      <h3 className="font-display tracking-widest uppercase text-sm mb-4 text-green-400 flex items-center gap-2">
                        <Settings2 className="w-4 h-4" /> Professional Master
                      </h3>
                      <p className="text-sm text-muted-foreground mb-6">
                        AI will analyze your genre, composition energy, and BPM to calculate custom EQ, compression, reverb, and gain staging before rendering your final master.
                      </p>

                      {mixMusicMutation.isPending ? (
                        <div className="space-y-3">
                          {/* Stage 1 */}
                          <div className={`flex items-center gap-3 transition-opacity ${mixStage === "analyzing" ? "opacity-100" : mixStage === "mixing" ? "opacity-40" : "opacity-50"}`}>
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${mixStage === "analyzing" ? "border-blue-400" : mixStage === "mixing" ? "border-green-400 bg-green-400/20" : "border-white/20"}`}>
                              {mixStage === "mixing" ? (
                                <Zap className="w-3 h-3 text-green-400" />
                              ) : mixStage === "analyzing" ? (
                                <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />
                              ) : null}
                            </div>
                            <span className="text-sm font-medium text-foreground">Analyzing track with AI…</span>
                            {mixStage === "analyzing" && (
                              <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                                <motion.div className="h-full bg-gradient-to-r from-blue-400 to-cyan-400" animate={{ x: ["-100%", "100%"] }} transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }} />
                              </div>
                            )}
                          </div>
                          {/* Stage 2 */}
                          <div className={`flex items-center gap-3 transition-opacity ${mixStage === "mixing" ? "opacity-100" : "opacity-40"}`}>
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${mixStage === "mixing" ? "border-green-400" : "border-white/20"}`}>
                              {mixStage === "mixing" && <Loader2 className="w-3 h-3 text-green-400 animate-spin" />}
                            </div>
                            <span className="text-sm font-medium text-foreground">Processing audio — EQ · Compression · Reverb · Limiter</span>
                            {mixStage === "mixing" && (
                              <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                                <motion.div className="h-full bg-gradient-to-r from-green-400 to-emerald-400" animate={{ x: ["-100%", "100%"] }} transition={{ repeat: Infinity, duration: 1.0, ease: "linear" }} />
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-center">
                          <button
                            onClick={handleMix}
                            data-testid="button-generate-mix"
                            className="px-10 py-5 rounded-2xl bg-gradient-to-r from-green-500 to-emerald-400 text-black font-display font-bold text-lg uppercase tracking-widest shadow-[0_0_30px_rgba(34,197,94,0.4)] hover:shadow-[0_0_40px_rgba(34,197,94,0.6)] hover:scale-105 transition-all flex items-center gap-3"
                          >
                            <Settings2 className="w-6 h-6" /> Generate Final Master
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Final mix */}
                  {activeProject.finalMixUrl && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="glass-panel p-8 rounded-2xl border border-green-500/30 bg-green-500/5 shadow-[0_0_40px_rgba(34,197,94,0.15)]"
                    >
                      <div className="flex items-start justify-between mb-6 gap-4">
                        <h3 className="font-display tracking-widest uppercase text-sm text-green-400 flex items-center gap-2">
                          <Disc3 className="w-5 h-5" /> Final Master
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {[
                            "HPF/LPF",
                            "Presence EQ",
                            "De-esser",
                            "Compression",
                            "Reverb",
                            "Limiter",
                          ].map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-display tracking-widest uppercase px-2 py-0.5 rounded-full bg-green-400/10 text-green-400 border border-green-400/20"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                      <audio controls src={activeProject.finalMixUrl} className="w-full h-14" />
                      <p className="text-xs text-muted-foreground mt-3 text-center">
                        AI-mixed · Genre-adaptive · Professional master chain applied
                      </p>
                    </motion.div>
                  )}

                </motion.div>
              ) : null}
            </div>

          /* Empty state */
          ) : (
            <div className="flex-1 flex items-center justify-center flex-col gap-4 text-muted-foreground">
              <Disc3 className="w-16 h-16 opacity-20" />
              <p className="font-display tracking-widest uppercase">Select a track or create one</p>
            </div>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
