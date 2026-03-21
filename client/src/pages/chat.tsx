import { SidebarLayout, useSidebar } from "@/components/layout/SidebarLayout";
import { useConversations, useConversation, useCreateConversation, useDeleteConversation, useChatStream } from "@/hooks/use-chat";
import { useState, useRef, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Plus, Trash2, Send, Bot, User, Loader2 } from "lucide-react";
import { motion } from "framer-motion";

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
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (conversations?.length && !activeId) {
      setActiveId(conversations[0].id);
    }
  }, [conversations, activeId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages, streamedContent]);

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
  };

  const SessionsFooter = (
    <div className="glass-panel border border-white/5 rounded-xl flex flex-col overflow-hidden lg:hidden mb-4">
      <div className="p-3 border-b border-white/5 flex items-center justify-between bg-white/5">
        <h2 className="font-display font-semibold text-sm">Sessions</h2>
        <button
          onClick={handleCreate}
          disabled={createConvMutation.isPending}
          className="p-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          data-testid="button-create-session-mobile"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-48 overflow-y-auto p-1.5 space-y-1 scrollbar-hidden">
        {conversations?.map(conv => (
          <div
            key={conv.id}
            onClick={() => handleSelectSession(conv.id)}
            data-testid={`session-item-${conv.id}`}
            className={`
              flex items-center justify-between p-2 rounded-md cursor-pointer transition-all group
              ${activeId === conv.id ? 'bg-primary/10 border border-primary/20' : 'hover:bg-white/5 border border-transparent'}
            `}
          >
            <div className="truncate flex-1">
              <p className="text-xs font-medium truncate text-foreground">{conv.title}</p>
            </div>
            <button
              onClick={(e) => handleDelete(e, conv.id)}
              className="p-1 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded transition-all"
              data-testid={`button-delete-session-${conv.id}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const SidebarSessions = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5 flex items-center justify-between">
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

      <div className="flex-1 overflow-y-auto p-1.5 space-y-1 scrollbar-hidden min-h-[100px] max-h-[300px]">
        {conversations?.map(conv => (
          <div
            key={conv.id}
            onClick={() => handleSelectSession(conv.id)}
            data-testid={`sidebar-session-${conv.id}`}
            className={`
              flex items-center justify-between p-2 rounded-md cursor-pointer transition-all group
              ${activeId === conv.id ? 'bg-primary/10 border border-primary/20' : 'hover:bg-white/5 border border-transparent'}
            `}
          >
            <div className="truncate flex-1">
              <p className="text-xs font-medium truncate text-foreground">{conv.title}</p>
            </div>
            <button
              onClick={(e) => handleDelete(e, conv.id)}
              className="p-1 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded transition-all"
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

        {/* Conversations List Pane */}
        <div className="w-64 glass-panel border-r border-white/5 flex flex-col relative z-10 hidden xl:flex">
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
            {conversations?.map(conv => (
              <div
                key={conv.id}
                onClick={() => handleSelectSession(conv.id)}
                data-testid={`desktop-session-${conv.id}`}
                className={`
                  flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all group
                  ${activeId === conv.id ? 'bg-primary/10 border border-primary/20' : 'hover:bg-white/5 border border-transparent'}
                `}
              >
                <div className="truncate flex-1">
                  <p className="text-sm font-medium truncate text-foreground">{conv.title}</p>
                  <p className="text-xs text-muted-foreground">{format(new Date(conv.createdAt), "MMM d, HH:mm")}</p>
                </div>
                <button
                  onClick={(e) => handleDelete(e, conv.id)}
                  className="p-1.5 opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 rounded-md transition-all"
                  data-testid={`desktop-delete-${conv.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col relative z-10 bg-background/50 backdrop-blur-sm">
          {!activeId ? (
            <div className="flex-1 flex items-center justify-center flex-col gap-4 text-muted-foreground">
              <Bot className="w-16 h-16 opacity-20" />
              <p className="font-display tracking-widest uppercase">Select or create a session</p>
            </div>
          ) : (
            <>
              {/* Messages Header */}
              <div className="h-16 border-b border-white/5 flex items-center px-6 glass-panel sticky top-0 z-20">
                <h3 className="font-display font-medium">{activeConv?.title || "New Session"}</h3>
              </div>

              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto p-4 md:p-8 scrollbar-hidden">
                <div className="max-w-3xl mx-auto space-y-6">
                  {activeConv?.messages.map((msg, idx) => (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      key={msg.id || idx}
                      className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        msg.role === 'user'
                          ? 'bg-primary/20 text-primary'
                          : 'bg-secondary/20 text-secondary'
                      }`}>
                        {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                      </div>
                      <div className={`
                        px-5 py-3.5 rounded-2xl max-w-[80%] text-sm leading-relaxed
                        ${msg.role === 'user'
                          ? 'bg-primary/10 border border-primary/20 text-primary-foreground'
                          : 'glass-panel text-foreground'}
                      `}>
                        {msg.content}
                      </div>
                    </motion.div>
                  ))}

                  {/* Streaming bubble */}
                  {isStreaming && streamedContent && (
                    <motion.div
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="flex gap-4"
                    >
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-secondary/20 text-secondary">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div className="px-5 py-3.5 rounded-2xl max-w-[80%] text-sm leading-relaxed glass-panel border-secondary/30 shadow-[0_0_15px_rgba(170,0,255,0.1)]">
                        {streamedContent}
                        <span className="inline-block w-1.5 h-4 ml-1 bg-secondary animate-pulse align-middle" />
                      </div>
                    </motion.div>
                  )}

                  {isStreaming && !streamedContent && (
                    <div className="flex gap-4">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-secondary/20 text-secondary">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div className="px-5 py-3.5 rounded-2xl glass-panel">
                        <Loader2 className="w-4 h-4 animate-spin text-secondary" />
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} className="h-4" />
                </div>
              </div>

              {/* Input Area */}
              <div className="p-4 md:p-6 bg-background/80 backdrop-blur-xl border-t border-white/5">
                <form onSubmit={handleSend} className="max-w-3xl mx-auto relative flex items-center">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type a message..."
                    disabled={isStreaming}
                    data-testid="input-message"
                    className="w-full bg-card/50 border border-white/10 rounded-xl pl-5 pr-14 py-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50 transition-all neon-border"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isStreaming}
                    data-testid="button-send"
                    className="absolute right-2 p-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50 disabled:bg-white/10 disabled:text-muted-foreground hover:shadow-[0_0_15px_hsla(var(--primary)/0.5)] transition-all"
                  >
                    {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
