import { useState, useEffect, useCallback } from "react";
import {
  getConversations,
  getConversation,
  createConversation,
  addMessage,
  deleteConversation,
  type LocalConversation,
} from "@/lib/localStore";
import { useToast } from "@/hooks/use-toast";

// ---- useConversations ----
export function useConversations() {
  const [data, setData] = useState<LocalConversation[]>(() => getConversations());

  const refresh = useCallback(() => setData(getConversations()), []);

  return { data, isLoading: false, refresh };
}

// ---- useConversation ----
export function useConversation(id: string | null) {
  const [data, setData] = useState<LocalConversation | null>(null);

  useEffect(() => {
    if (!id) { setData(null); return; }
    setData(getConversation(id));
  }, [id]);

  const refresh = useCallback(() => {
    if (id) setData(getConversation(id));
  }, [id]);

  return { data, isLoading: false, refresh };
}

// ---- useCreateConversation ----
export function useCreateConversation() {
  const [isPending, setIsPending] = useState(false);

  const mutateAsync = async (title?: string): Promise<LocalConversation> => {
    setIsPending(true);
    const conv = createConversation(title || "New AI Session");
    setIsPending(false);
    return conv;
  };

  return { mutateAsync, isPending };
}

// ---- useDeleteConversation ----
export function useDeleteConversation() {
  const [isPending, setIsPending] = useState(false);

  const mutate = (id: string) => {
    deleteConversation(id);
  };

  return { mutate, isPending };
}

// ---- useChatStream ----
export function useChatStream(conversationId: string | null, onUpdate: () => void) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState("");
  const { toast } = useToast();

  const sendMessage = async (content: string) => {
    if (!content.trim() || isStreaming || !conversationId) return;

    setIsStreaming(true);
    setStreamedContent("");

    // Save user message
    addMessage(conversationId, "user", content);
    onUpdate();

    try {
      const conv = getConversation(conversationId);
      const messages = (conv?.messages ?? []).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/ai/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });

      if (!res.ok) throw new Error("Failed to get AI response");

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("No stream available");

      let fullResponse = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.error) throw new Error(data.error);
              if (data.done) break;
              if (data.content) {
                fullResponse += data.content;
                setStreamedContent(fullResponse);
              }
            } catch (e) {
              console.error("Failed to parse SSE chunk", e);
            }
          }
        }
      }

      // Save assistant message
      addMessage(conversationId, "assistant", fullResponse);
      onUpdate();
    } catch (error: any) {
      toast({ title: "Stream Error", description: error.message, variant: "destructive" });
    } finally {
      setIsStreaming(false);
      setStreamedContent("");
    }
  };

  return { sendMessage, isStreaming, streamedContent };
}
