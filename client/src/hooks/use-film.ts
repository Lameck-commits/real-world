import { useState, useEffect, useCallback } from "react";
import {
  getFilmScripts,
  getFilmScript,
  saveFilmScript,
  deleteFilmScript,
  type LocalFilmScript,
} from "@/lib/localStore";
import { useToast } from "@/hooks/use-toast";

export function useFilmScripts() {
  const [data, setData] = useState<LocalFilmScript[]>(() => getFilmScripts());

  const refresh = useCallback(() => setData(getFilmScripts()), []);

  return { data, isLoading: false, refresh };
}

export function useFilmScript(id: string | null) {
  const [data, setData] = useState<LocalFilmScript | null>(null);

  useEffect(() => {
    if (!id) { setData(null); return; }
    setData(getFilmScript(id));
  }, [id]);

  const refresh = useCallback(() => {
    if (id) setData(getFilmScript(id));
  }, [id]);

  return { data, isLoading: false, refresh };
}

export function useCreateFilmScript() {
  const [isPending, setIsPending] = useState(false);
  const { toast } = useToast();

  const mutateAsync = async (idea: string): Promise<LocalFilmScript> => {
    setIsPending(true);
    try {
      const res = await fetch("/api/ai/film/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea }),
      });

      if (!res.ok) throw new Error("Failed to generate film script");

      const { content } = await res.json();
      const script = saveFilmScript(idea, content);
      toast({ title: "Success", description: "Film script generated!" });
      return script;
    } catch (error: any) {
      toast({ title: "Generation Error", description: error.message, variant: "destructive" });
      throw error;
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}

export function useDeleteFilmScript() {
  const mutate = (id: string) => deleteFilmScript(id);
  return { mutate };
}
