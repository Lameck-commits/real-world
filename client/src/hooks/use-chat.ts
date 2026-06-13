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

  const pendingRef   = useRef("");
  const dripTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fullResponseRef = useRef("");

  const stopDrip = useCallback(() => {
    if (dripTimerRef.current) {
      clearInterval(dripTimerRef.current);
      dripTimerRef.current = null;
    }
  }, []);

  const startDrip = useCallback(() => {
    if (dripTimerRef.current) return;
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

    addMessage(conversationId, "user", content);
    onUpdate();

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

      if (!res.ok) throw new Error(`Server error ${res.status}`);

      // ── Robust SSE reading ────────────────────────────────────────────────
      // Network chunks on mobile are variable-sized; a single SSE "data: ...\n\n"
      // event can be split across multiple reads. We buffer raw bytes and only
      // process complete events (terminated by the double-newline boundary).
      const reader  = res.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error("Streaming not supported on this browser");

      let rawBuffer  = "";   // accumulates bytes across reads
      let streamDone = false;

      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;

        rawBuffer += decoder.decode(value, { stream: true });

        // Split on the SSE event boundary (\n\n).
        // The last element may be an incomplete event — keep it in the buffer.
        const parts = rawBuffer.split("\n\n");
        rawBuffer = parts.pop() ?? "";   // save the trailing incomplete piece

        for (const event of parts) {
          // An SSE event can have multiple lines; find the data line.
          const dataLine = event.split("\n").find((l) => l.startsWith("data: "));
          if (!dataLine) continue;

          try {
            const data = JSON.parse(dataLine.slice(6));
            if (data.error) throw new Error(data.error);
            if (data.done) { streamDone = true; break; }
            if (data.content) {
              fullResponseRef.current += data.content;
              pendingRef.current      += data.content;
            }
          } catch (e: any) {
            if (e.message && e.message !== "Stream failed") {
              console.warn("[chat] SSE parse:", e.message);
            }
          }
        }
      }

      // Flush any remaining bytes in the TextDecoder
      const tail = decoder.decode(undefined, { stream: false });
      if (tail) {
        rawBuffer += tail;
        for (const event of rawBuffer.split("\n\n")) {
          const dataLine = event.split("\n").find((l) => l.startsWith("data: "));
          if (!dataLine) continue;
          try {
            const data = JSON.parse(dataLine.slice(6));
            if (data.content) {
              fullResponseRef.current += data.content;
              pendingRef.current      += data.content;
            }
          } catch { /* ignore */ }
        }
      }

      // Wait for the drip buffer to empty before finishing
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          if (pendingRef.current.length === 0) {
            clearInterval(check);
            resolve();
          }
        }, 20);
      });

      stopDrip();

      addMessage(conversationId, "assistant", fullResponseRef.current);
      onUpdate();
    } catch (error: any) {
      stopDrip();
      toast({
        title: "Couldn't get a response",
        description: error.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsStreaming(false);
      setStreamedContent("");
      pendingRef.current = "";
    }
  };

  useEffect(() => () => stopDrip(), [stopDrip]);

  return { sendMessage, isStreaming, streamedContent };
}
