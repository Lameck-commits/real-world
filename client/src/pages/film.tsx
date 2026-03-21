import { SidebarLayout, useSidebar } from "@/components/layout/SidebarLayout";
import { useFilmScripts, useFilmScript, useCreateFilmScript, useDeleteFilmScript } from "@/hooks/use-film";
import { useState } from "react";
import { Clapperboard, Plus, Loader2, Sparkles, FileText, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function FilmPage() {
  const scriptsHook = useFilmScripts();
  const scripts = scriptsHook.data;
  const createScriptMutation = useCreateFilmScript();
  const deleteScriptMutation = useDeleteFilmScript();
  const { setIsCollapsed } = useSidebar();

  const [activeId, setActiveId] = useState<string | null>(null);
  const scriptHook = useFilmScript(activeId);
  const activeScript = scriptHook.data;

  const [isCreating, setIsCreating] = useState(false);
  const [idea, setIdea] = useState("");

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) return;

    const newScript = await createScriptMutation.mutateAsync(idea);
    scriptsHook.refresh();
    setIdea("");
    setIsCreating(false);
    setActiveId(newScript.id);
    scriptHook.refresh();
    setIsCollapsed(true);
  };

  const handleSelectScript = (id: string) => {
    setActiveId(id);
    setIsCreating(false);
    setIsCollapsed(true);
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteScriptMutation.mutate(id);
    scriptsHook.refresh();
    if (activeId === id) setActiveId(null);
  };

  const FilmVaultFooter = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5 flex items-center justify-between">
        <h2 className="font-display font-semibold text-sm text-secondary">Film Vault</h2>
        <button
          onClick={() => { setIsCreating(true); setActiveId(null); }}
          className="p-1.5 rounded-md bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors"
          data-testid="button-new-script-mobile"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-1 scrollbar-hidden max-h-[300px]">
        {scripts?.map(script => (
          <div
            key={script.id}
            onClick={() => handleSelectScript(script.id)}
            data-testid={`script-item-${script.id}`}
            className={`
              flex items-center gap-2 p-2 rounded-md cursor-pointer transition-all group
              ${activeId === script.id && !isCreating ? 'bg-secondary/10 border border-secondary/20' : 'hover:bg-white/5 border border-transparent'}
            `}
          >
            <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
            <p className="text-xs font-medium truncate text-foreground flex-1">{script.idea}</p>
            <button
              onClick={(e) => handleDelete(e, script.id)}
              className="p-1 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded transition-all"
              data-testid={`delete-script-${script.id}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <SidebarLayout footerSlot={FilmVaultFooter}>
      <div className="flex h-full w-full">

        {/* Scripts List Pane */}
        <div className="w-64 glass-panel border-r border-white/5 flex flex-col relative z-10 hidden lg:flex">
          <div className="p-4 border-b border-white/5 flex items-center justify-between">
            <h2 className="font-display font-semibold text-lg text-secondary">Film Vault</h2>
            <button
              onClick={() => { setIsCreating(true); setActiveId(null); }}
              className="p-2 rounded-lg bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors"
              data-testid="button-new-script"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-hidden">
            {scripts?.map(script => (
              <div
                key={script.id}
                onClick={() => handleSelectScript(script.id)}
                data-testid={`desktop-script-${script.id}`}
                className={`
                  flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all group
                  ${activeId === script.id && !isCreating ? 'bg-secondary/10 border border-secondary/20' : 'hover:bg-white/5 border border-transparent'}
                `}
              >
                <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />
                <p className="text-sm font-medium truncate text-foreground flex-1">{script.idea}</p>
                <button
                  onClick={(e) => handleDelete(e, script.id)}
                  className="p-1.5 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded-md transition-all"
                  data-testid={`desktop-delete-script-${script.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Main Area */}
        <div className="flex-1 flex flex-col relative z-10 bg-background/50 backdrop-blur-sm overflow-hidden">
          {isCreating || (!activeId && !scripts?.length) ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex items-center justify-center p-6"
            >
              <div className="w-full max-w-2xl glass-panel rounded-2xl p-8 md:p-12 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-secondary to-accent" />

                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 rounded-xl bg-secondary/20 flex items-center justify-center">
                    <Clapperboard className="w-6 h-6 text-secondary" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-display font-bold">Generate Script</h2>
                    <p className="text-muted-foreground text-sm">Enter your concept and the AI will draft a scene</p>
                  </div>
                </div>

                <form onSubmit={handleGenerate} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-foreground/80 mb-2 font-display tracking-wide uppercase">The Vision</label>
                    <textarea
                      value={idea}
                      onChange={(e) => setIdea(e.target.value)}
                      placeholder="A cyberpunk detective discovers a synth-wave underground club..."
                      rows={5}
                      data-testid="input-film-idea"
                      className="w-full bg-card/50 border border-white/10 rounded-xl p-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-secondary/50 focus:ring-1 focus:ring-secondary/50 transition-all resize-none shadow-inner"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!idea.trim() || createScriptMutation.isPending}
                    data-testid="button-generate-script"
                    className="w-full py-4 rounded-xl font-display font-bold tracking-widest uppercase bg-gradient-to-r from-secondary to-accent text-white shadow-[0_0_20px_hsla(var(--secondary)/0.3)] hover:shadow-[0_0_30px_hsla(var(--secondary)/0.5)] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {createScriptMutation.isPending ? (
                      <><Loader2 className="w-5 h-5 animate-spin" /> Generating Magic...</>
                    ) : (
                      <><Sparkles className="w-5 h-5" /> Write Script</>
                    )}
                  </button>
                </form>
              </div>
            </motion.div>
          ) : activeId ? (
            <div className="flex-1 overflow-y-auto scrollbar-hidden">
              <div className="max-w-4xl mx-auto p-6 md:p-12">
                {activeScript ? (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                    <div className="glass-panel p-6 rounded-2xl border-secondary/20 bg-secondary/5">
                      <h3 className="text-xs font-display text-secondary tracking-widest uppercase mb-2">Original Concept</h3>
                      <p className="text-lg font-medium">{activeScript.idea}</p>
                    </div>

                    <div className="glass-panel p-8 rounded-2xl prose prose-invert max-w-none">
                      {activeScript.content ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {activeScript.content}
                        </ReactMarkdown>
                      ) : (
                        <p className="text-muted-foreground italic">Content is still generating or unavailable.</p>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center flex-col gap-4 text-muted-foreground">
              <Clapperboard className="w-16 h-16 opacity-20" />
              <p className="font-display tracking-widest uppercase">Select a script to read</p>
            </div>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
