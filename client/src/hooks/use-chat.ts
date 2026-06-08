import { useState, useEffect, useCallback, useRef } from "react";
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
  const mutate = (id: string) => deleteConversation(id);
  return { mutate, isPending: false };
}

// ---- useChatStream ----
// Drip speed: characters per interval tick
const DRIP_CHARS = 3;
const DRIP_INTERVAL_MS = 16; // ~60 fps

export function useChatStream(conversationId: string | null, onUpdate: () => void) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState("");
  const { toast } = useToast();

  // Buffer of characters waiting to be dripped onto screen
  const pendingRef = useRef("");
  const dripTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fullResponseRef = useRef("");

  const stopDrip = useCallback(() => {
    if (dripTimerRef.current) {
      clearInterval(dripTimerRef.current);
      dripTimerRef.current = null;
    }
  }, []);

  const startDrip = useCallback(() => {
    if (dripTimerRef.current) return; // already running
    dripTimerRef.current = setInterval(() => {
      if (pendingRef.current.length === 0) return;
      const slice = pendingRef.current.slice(0, DRIP_CHARS);
      pendingRef.current = pendingRef.current.slice(DRIP_CHARS);
      setStreamedContent((prev) => prev + slice);
    }, DRIP_INTERVAL_MS);
  }, []);

  const sendMessage = async (content: string) => {
    if (!content.trim() || isStreaming || !conversationId) return;

    setIsStreaming(true);
    setStreamedContent("");
    pendingRef.current = "";
    fullResponseRef.current = "";

    // Save user message
    addMessage(conversationId, "user", content);
    onUpdate();

    // Start the drip ticker
    startDrip();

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

      let streamDone = false;

      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;

        const raw = decoder.decode(value, { stream: true });

        // SSE events are separated by \n\n
        for (const line of raw.split("\n\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.error) throw new Error(data.error);
            if (data.done) { streamDone = true; break; }
            if (data.content) {
              fullResponseRef.current += data.content;
              pendingRef.current += data.content;
            }
          } catch (e: any) {
            // Ignore JSON parse errors on partial lines
            if (e.message !== "Stream failed") console.warn("SSE parse:", e);
          }
        }
      }

      // Wait for drip to empty out the remaining buffer before finishing
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          if (pendingRef.current.length === 0) {
            clearInterval(check);
            resolve();
          }
        }, 20);
      });

      stopDrip();

      // Save full assistant message
      addMessage(conversationId, "assistant", fullResponseRef.current);
      onUpdate();
    } catch (error: any) {
      stopDrip();
      toast({ title: "Stream Error", description: error.message, variant: "destructive" });
    } finally {
      setIsStreaming(false);
      setStreamedContent("");
      pendingRef.current = "";
    }
  };

  // Cleanup on unmount
  useEffect(() => () => stopDrip(), [stopDrip]);

  return { sendMessage, isStreaming, streamedContent };
}
