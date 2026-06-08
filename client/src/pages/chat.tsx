import { SidebarLayout, useSidebar } from "@/components/layout/SidebarLayout";
import {
  useConversations,
  useConversation,
  useCreateConversation,
  useDeleteConversation,
  useChatStream,
} from "@/hooks/use-chat";
import { useState, useRef, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Plus, Trash2, Send, Bot, User, Loader2, MessageSquare, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function ChatPage() {
  const convsHook = useConversations();
  const conversations = convsHook.data;
  const createConvMutation = useCreateConversation();
  const deleteConvMutation = useDeleteConversation();
  const { setIsCollapsed } = useSidebar();

  const [activeId, setActiveId] = useState<string | null>(null);
  const convHook = useConversation(activeId);
  const activeConv = convHook.data;

  const onUpdate = useCallback(() => {
    convHook.refresh();
    convsHook.refresh();
  }, [convHook, convsHook]);

  const { sendMessage, isStreaming, streamedContent } = useChatStream(activeId, onUpdate);

  const [input, setInput] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (conversations?.length && !activeId) {
      setActiveId(conversations[0].id);
    }
  }, [conversations, activeId]);

  // Scroll to bottom — direct scrollTop is reliable on mobile; scrollIntoView is not
  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeConv?.messages, streamedContent, scrollToBottom]);

  // Re-anchor scroll when the mobile keyboard dismisses (visualViewport resize)
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handler = () => scrollToBottom(false);
    vv.addEventListener("resize", handler);
    return () => vv.removeEventListener("resize", handler);
  }, [scrollToBottom]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [input]);

  const handleCreate = async () => {
    const newConv = await createConvMutation.mutateAsync("New AI Session");
    convsHook.refresh();
    setActiveId(newConv.id);
    setIsCollapsed(true);
  };

  const handleSelectSession = (id: string) => {
    setActiveId(id);
    setIsCollapsed(true);
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteConvMutation.mutate(id);
    convsHook.refresh();
    if (activeId === id) setActiveId(null);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isStreaming || !activeId) return;
    sendMessage(input);
    setInput("");
    // Collapse textarea and dismiss mobile keyboard
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.blur();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(e as any);
    }
  };

  // ── Sidebar sessions slot ─────────────────────────────────────────────────
  const SidebarSessions = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5 flex items-center justify-between shrink-0">
        <h2 className="font-display font-semibold text-sm">Sessions</h2>
        <button
          onClick={handleCreate}
          disabled={createConvMutation.isPending}
          className="p-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          data-testid="button-create-session"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-1 scrollbar-hidden">
        {conversations?.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-6 px-2">
            No sessions yet. Tap + to start.
          </p>
        )}
        {conversations?.map((conv) => (
          <div
            key={conv.id}
            onClick={() => handleSelectSession(conv.id)}
            data-testid={`sidebar-session-${conv.id}`}
            className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-all group ${
              activeId === conv.id
                ? "bg-primary/10 border border-primary/20"
                : "hover:bg-white/5 border border-transparent"
            }`}
          >
            <div className="truncate flex-1 min-w-0">
              <p className="text-xs font-medium truncate text-foreground">{conv.title}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {format(new Date(conv.createdAt), "MMM d, HH:mm")}
              </p>
            </div>
            <button
              onClick={(e) => handleDelete(e, conv.id)}
              className="p-1 ml-1 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded transition-all shrink-0"
              data-testid={`sidebar-delete-${conv.id}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <SidebarLayout footerSlot={SidebarSessions}>
      <div className="flex h-full w-full">

        {/* ── Desktop sessions pane ── */}
        <div className="w-64 glass-panel border-r border-white/5 flex flex-col relative z-10 hidden xl:flex shrink-0">
          <div className="p-4 border-b border-white/5 flex items-center justify-between">
            <h2 className="font-display font-semibold text-lg">Sessions</h2>
            <button
              onClick={handleCreate}
              disabled={createConvMutation.isPending}
              className="p-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              data-testid="button-create-session-desktop"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-hidden">
            {conversations?.map((conv) => (
              <div
                key={conv.id}
                onClick={() => handleSelectSession(conv.id)}
                data-testid={`desktop-session-${conv.id}`}
                className={`flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all group ${
                  activeId === conv.id
                    ? "bg-primary/10 border border-primary/20"
                    : "hover:bg-white/5 border border-transparent"
                }`}
              >
                <div className="truncate flex-1 min-w-0">
                  <p className="text-sm font-medium truncate text-foreground">{conv.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(conv.createdAt), "MMM d, HH:mm")}
                  </p>
                </div>
                <button
                  onClick={(e) => handleDelete(e, conv.id)}
                  className="p-1.5 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded-md transition-all shrink-0"
                  data-testid={`desktop-delete-${conv.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* ── Chat area ── */}
        <div className="flex-1 flex flex-col relative z-10 min-w-0">
          <AnimatePresence mode="wait">

            {/* Empty state */}
            {!activeId ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center"
              >
                <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-[0_0_30px_hsla(var(--primary)/0.15)]">
                  <Bot className="w-8 h-8 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-display font-bold text-foreground mb-1">Wempsy AI</h2>
                  <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
                    Your creative AI partner for music &amp; film. Start a new session or pick one from the side.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
                  <button
                    onClick={handleCreate}
                    disabled={createConvMutation.isPending}
                    data-testid="button-create-session-empty"
                    className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:shadow-[0_0_20px_hsla(var(--primary)/0.4)] transition-all disabled:opacity-50"
                  >
                    {createConvMutation.isPending
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Plus className="w-4 h-4" />}
                    New Session
                  </button>
                  {(conversations?.length ?? 0) > 0 && (
                    <button
                      onClick={() => setIsCollapsed(false)}
                      className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-muted-foreground text-sm hover:bg-white/10 transition-all"
                    >
                      <MessageSquare className="w-4 h-4" />
                      Sessions
                    </button>
                  )}
                </div>

                {/* Suggestion chips */}
                <div className="mt-2 w-full max-w-sm">
                  <p className="text-[10px] font-display tracking-widest uppercase text-muted-foreground mb-3">Try asking…</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {[
                      "Write me lo-fi lyrics 🎵",
                      "Film idea for a short movie",
                      "Best chord progressions for R&B",
                      "How do I structure a music video?",
                    ].map((chip) => (
                      <button
                        key={chip}
                        onClick={async () => {
                          if (!activeId) {
                            const c = await createConvMutation.mutateAsync("New AI Session");
                            convsHook.refresh();
                            setActiveId(c.id);
                            setTimeout(() => sendMessage(chip), 100);
                          }
                        }}
                        className="px-3 py-1.5 rounded-full text-xs bg-white/5 border border-white/10 text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/20 transition-all"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="chat"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col min-h-0"
              >
                {/* Header */}
                <div className="h-14 border-b border-white/5 flex items-center gap-3 px-4 md:px-6 glass-panel shrink-0">
                  <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/20 flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display font-semibold text-sm truncate text-foreground">
                      {activeConv?.title || "New Session"}
                    </h3>
                    <p className="text-[10px] text-muted-foreground hidden sm:block">Wempsy AI · Creative assistant</p>
                  </div>
                  {/* New session shortcut on mobile */}
                  <button
                    onClick={handleCreate}
                    disabled={createConvMutation.isPending}
                    data-testid="button-new-session-header"
                    className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors shrink-0"
                    title="New session"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Messages */}
                <div ref={scrollContainerRef} className="flex-1 overflow-y-auto scrollbar-hidden">
                  <div className="px-4 md:px-8 pt-4 pb-6 md:pt-6 md:pb-10 space-y-4 max-w-3xl mx-auto">

                    {activeConv?.messages.map((msg, idx) => (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.02 }}
                        key={msg.id || idx}
                        className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                      >
                        {/* Avatar */}
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            msg.role === "user"
                              ? "bg-primary/20 text-primary"
                              : "bg-secondary/20 text-secondary"
                          }`}
                        >
                          {msg.role === "user"
                            ? <User className="w-3.5 h-3.5" />
                            : <Bot className="w-3.5 h-3.5" />}
                        </div>

                        {/* Bubble */}
                        <div
                          className={`px-4 py-3 rounded-2xl text-sm leading-relaxed max-w-[82%] sm:max-w-[75%] whitespace-pre-wrap ${
                            msg.role === "user"
                              ? "bg-primary/10 border border-primary/20 text-foreground rounded-tr-sm"
                              : "glass-panel text-foreground rounded-tl-sm"
                          }`}
                        >
                          {msg.content}
                        </div>
                      </motion.div>
                    ))}

                    {/* Streaming */}
                    {isStreaming && streamedContent && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex gap-2.5"
                      >
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 bg-secondary/20 text-secondary">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                        <div className="px-4 py-3 rounded-2xl rounded-tl-sm text-sm leading-relaxed glass-panel border-secondary/20 max-w-[82%] sm:max-w-[75%] whitespace-pre-wrap">
                          {streamedContent}
                          <span className="inline-block w-1 h-4 ml-1 bg-secondary/70 animate-pulse align-middle rounded-full" />
                        </div>
                      </motion.div>
                    )}

                    {isStreaming && !streamedContent && (
                      <div className="flex gap-2.5">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 bg-secondary/20 text-secondary">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                        <div className="px-4 py-3 rounded-2xl rounded-tl-sm glass-panel flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 animate-bounce [animation-delay:0ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 animate-bounce [animation-delay:150ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 animate-bounce [animation-delay:300ms]" />
                        </div>
                      </div>
                    )}

                  </div>
                </div>

                {/* Input */}
                <div className="shrink-0 px-3 py-2 md:px-5 md:py-3 bg-background/90 backdrop-blur-xl border-t border-white/5">
                  <form
                    onSubmit={handleSend}
                    className="max-w-3xl mx-auto flex items-end gap-2"
                  >
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Ask Wempsy AI anything…"
                      disabled={isStreaming}
                      data-testid="input-message"
                      className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all resize-none overflow-hidden leading-relaxed disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!input.trim() || isStreaming}
                      data-testid="button-send"
                      className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 disabled:opacity-30 disabled:bg-white/10 disabled:text-muted-foreground hover:shadow-[0_0_15px_hsla(var(--primary)/0.5)] transition-all"
                    >
                      {isStreaming
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Send className="w-3.5 h-3.5" />}
                    </button>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </SidebarLayout>
  );
}
