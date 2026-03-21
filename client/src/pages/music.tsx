import { SidebarLayout, useSidebar } from "@/components/layout/SidebarLayout";
import { useMusicProjects, useMusicProject, useCreateMusicProject, useUploadVocal, useMixMusic } from "@/hooks/use-music";
import { useState, useRef } from "react";
import { Music, Plus, Loader2, Play, Mic, Upload, Settings2, Disc3 } from "lucide-react";
import { motion } from "framer-motion";

export default function MusicPage() {
  const projectsHook = useMusicProjects();
  const projects = projectsHook.data;
  const createProjectMutation = useCreateMusicProject();
  const uploadVocalMutation = useUploadVocal();
  const mixMusicMutation = useMixMusic();
  const { setIsCollapsed } = useSidebar();

  const [activeId, setActiveId] = useState<string | null>(null);
  const projectHook = useMusicProject(activeId);
  const activeProject = projectHook.data;

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [genre, setGenre] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !genre.trim()) return;

    const newProject = await createProjectMutation.mutateAsync({ name, genre });
    projectsHook.refresh();
    setName("");
    setGenre("");
    setIsCreating(false);
    setActiveId(newProject.id);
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
      }
    });
  };

  const handleMix = () => {
    if (!activeId) return;
    mixMusicMutation.mutate(activeId, () => {
      projectHook.refresh();
      projectsHook.refresh();
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'text-muted-foreground';
      case 'beat_ready': return 'text-blue-400';
      case 'vocal_added': return 'text-yellow-400';
      case 'mixed': return 'text-green-400';
      default: return 'text-white';
    }
  };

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
        {projects?.map(project => (
          <div
            key={project.id}
            onClick={() => handleSelectProject(project.id)}
            data-testid={`track-item-${project.id}`}
            className={`
              flex items-center gap-2 p-2 rounded-md cursor-pointer transition-all
              ${activeId === project.id && !isCreating ? 'bg-blue-400/10 border border-blue-400/20' : 'hover:bg-white/5 border border-transparent'}
            `}
          >
            <Disc3 className={`w-3.5 h-3.5 shrink-0 ${getStatusColor(project.status)}`} />
            <div className="truncate">
              <p className="text-xs font-medium truncate text-foreground">{project.name}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderStatusStep = (step: number, title: string, currentStatus: string) => {
    const statusMap = { 'draft': 0, 'beat_ready': 1, 'vocal_added': 2, 'mixed': 3 };
    const currentIndex = statusMap[currentStatus as keyof typeof statusMap] || 0;
    const isActive = currentIndex >= step;

    return (
      <div className={`flex flex-col items-center gap-2 ${isActive ? 'opacity-100' : 'opacity-40 grayscale'}`}>
        <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${isActive ? 'border-blue-400 bg-blue-400/20 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.5)]' : 'border-white/20 bg-white/5'}`}>
          {step === 1 && <Music className="w-4 h-4" />}
          {step === 2 && <Mic className="w-4 h-4" />}
          {step === 3 && <Settings2 className="w-4 h-4" />}
        </div>
        <span className="text-xs font-display tracking-widest uppercase">{title}</span>
      </div>
    );
  };

  return (
    <SidebarLayout footerSlot={MusicTracksFooter}>
      <div className="flex h-full w-full">

        {/* Projects List Pane */}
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
            {projects?.map(project => (
              <div
                key={project.id}
                onClick={() => handleSelectProject(project.id)}
                data-testid={`desktop-track-${project.id}`}
                className={`
                  flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all
                  ${activeId === project.id && !isCreating ? 'bg-blue-400/10 border border-blue-400/20' : 'hover:bg-white/5 border border-transparent'}
                `}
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

        {/* Main Area */}
        <div className="flex-1 flex flex-col relative z-10 bg-background/50 backdrop-blur-sm overflow-y-auto scrollbar-hidden">
          {isCreating || (!activeId && !projects?.length) ? (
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
                    <p className="text-muted-foreground text-sm">Generate an AI beat baseline</p>
                  </div>
                </div>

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

                  <button
                    type="submit"
                    disabled={!name.trim() || !genre.trim() || createProjectMutation.isPending}
                    data-testid="button-create-beat"
                    className="w-full py-4 mt-4 rounded-xl font-display font-bold tracking-widest uppercase bg-gradient-to-r from-blue-400 to-cyan-500 text-white shadow-[0_0_20px_hsla(200,100%,50%,0.3)] hover:shadow-[0_0_30px_hsla(200,100%,50%,0.5)] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {createProjectMutation.isPending ? (
                      <><Loader2 className="w-5 h-5 animate-spin" /> Generating...</>
                    ) : (
                      <><Play className="w-5 h-5 fill-current" /> Create Beat</>
                    )}
                  </button>
                </form>
              </div>
            </motion.div>
          ) : activeId ? (
            <div className="max-w-4xl mx-auto w-full p-6 md:p-12">
              {activeProject ? (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">

                  {/* Header */}
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
                    <div>
                      <div className="inline-block px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-display tracking-widest uppercase mb-4 text-blue-400">
                        {activeProject.genre}
                      </div>
                      <h1 className="text-4xl md:text-5xl font-display font-bold text-glow text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-white">
                        {activeProject.name}
                      </h1>
                    </div>

                    {/* Workflow pipeline */}
                    <div className="flex items-center gap-6 glass-panel px-6 py-4 rounded-2xl">
                      {renderStatusStep(1, "Beat", activeProject.status)}
                      <div className="w-8 h-px bg-white/20" />
                      {renderStatusStep(2, "Vocals", activeProject.status)}
                      <div className="w-8 h-px bg-white/20" />
                      {renderStatusStep(3, "Mix", activeProject.status)}
                    </div>
                  </div>

                  {/* Step 1: Base Beat */}
                  {activeProject.beatUrl && (
                    <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-blue-400">
                      <h3 className="font-display tracking-widest uppercase text-sm mb-4 text-blue-400 flex items-center gap-2">
                        <Music className="w-4 h-4" /> AI Base Beat
                      </h3>
                      <audio controls src={activeProject.beatUrl} className="w-full custom-audio" />
                    </div>
                  )}

                  {/* Step 2: Vocals */}
                  {(activeProject.status === 'beat_ready' || activeProject.status === 'vocal_added' || activeProject.status === 'mixed') && (
                    <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-yellow-400">
                      <h3 className="font-display tracking-widest uppercase text-sm mb-4 text-yellow-400 flex items-center gap-2">
                        <Mic className="w-4 h-4" /> Vocal Track
                      </h3>

                      {activeProject.vocalUrl ? (
                        <audio controls src={activeProject.vocalUrl} className="w-full custom-audio" />
                      ) : (
                        <div className="border-2 border-dashed border-white/10 hover:border-yellow-400/50 transition-colors rounded-xl p-8 flex flex-col items-center justify-center text-center">
                          <Upload className="w-8 h-8 text-muted-foreground mb-4" />
                          <p className="text-foreground font-medium mb-2">Upload your vocal recording</p>
                          <p className="text-sm text-muted-foreground mb-6">Must sync with the AI base beat</p>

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
                  {activeProject.status === 'vocal_added' && (
                    <div className="flex justify-center py-4">
                      <button
                        onClick={handleMix}
                        disabled={mixMusicMutation.isPending}
                        data-testid="button-generate-mix"
                        className="px-10 py-5 rounded-2xl bg-gradient-to-r from-green-500 to-emerald-400 text-black font-display font-bold text-lg uppercase tracking-widest shadow-[0_0_30px_rgba(34,197,94,0.4)] hover:shadow-[0_0_40px_rgba(34,197,94,0.6)] hover:scale-105 transition-all flex items-center gap-3 disabled:opacity-50 disabled:hover:scale-100"
                      >
                        {mixMusicMutation.isPending ? <Loader2 className="w-6 h-6 animate-spin" /> : <Settings2 className="w-6 h-6" />}
                        Generate Final Mix
                      </button>
                    </div>
                  )}

                  {activeProject.finalMixUrl && (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-panel p-8 rounded-2xl border border-green-500/30 bg-green-500/5 shadow-[0_0_40px_rgba(34,197,94,0.1)]">
                      <h3 className="font-display tracking-widest uppercase text-sm mb-6 text-green-400 flex items-center gap-2">
                        <Disc3 className="w-5 h-5 animate-spin-slow" /> Final Master
                      </h3>
                      <audio controls src={activeProject.finalMixUrl} className="w-full h-14" />
                    </motion.div>
                  )}

                </motion.div>
              ) : null}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center flex-col gap-4 text-muted-foreground">
              <Disc3 className="w-16 h-16 opacity-20" />
              <p className="font-display tracking-widest uppercase">Select a track to start</p>
            </div>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
