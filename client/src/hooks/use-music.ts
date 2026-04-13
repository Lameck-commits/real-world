import { useState, useEffect, useCallback } from "react";
import {
  getMusicProjects,
  getMusicProject,
  saveMusicProject,
  updateMusicProject,
  fileToBase64,
  type LocalMusicProject,
  type MusicComposition,
} from "@/lib/localStore";
import { useToast } from "@/hooks/use-toast";
import { defaultComposition } from "@/lib/beatSynthesizer";

export function useMusicProjects() {
  const [data, setData] = useState<LocalMusicProject[]>(() => getMusicProjects());
  const refresh = useCallback(() => setData(getMusicProjects()), []);
  return { data, isLoading: false, refresh };
}

export function useMusicProject(id: string | null) {
  const [data, setData] = useState<LocalMusicProject | null>(null);

  useEffect(() => {
    if (!id) { setData(null); return; }
    setData(getMusicProject(id));
  }, [id]);

  const refresh = useCallback(() => {
    if (id) setData(getMusicProject(id));
  }, [id]);

  return { data, isLoading: false, refresh };
}

export function useCreateMusicProject() {
  const [isPending, setIsPending] = useState(false);
  const [stage, setStage] = useState<"idle" | "composing" | "synthesizing">("idle");
  const { toast } = useToast();

  const mutateAsync = async (
    input: { name: string; genre: string },
  ): Promise<{ project: LocalMusicProject; beatUrl: string }> => {
    setIsPending(true);
    setStage("composing");
    let composition: MusicComposition;

    try {
      const resp = await fetch("/api/ai/music/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: input.name, genre: input.genre }),
      });
      if (!resp.ok) throw new Error("Composition API failed");
      composition = await resp.json();
    } catch {
      composition = defaultComposition(input.genre);
    }

    setStage("synthesizing");
    let beatUrl = "";
    try {
      const { synthesizeBeat } = await import("@/lib/beatSynthesizer");
      beatUrl = await synthesizeBeat(composition);
    } catch (err) {
      console.error("Beat synthesis error:", err);
      toast({
        title: "Synthesis Warning",
        description: "Could not synthesize audio in this browser. Try refreshing.",
        variant: "destructive",
      });
    }

    const project = saveMusicProject({
      name: input.name,
      genre: input.genre,
      status: "beat_ready",
      composition,
    });

    setStage("idle");
    setIsPending(false);
    toast({ title: "Beat Ready!", description: "Your AI beat has been generated." });
    return { project, beatUrl };
  };

  return { mutateAsync, isPending, stage };
}

export function useSynthesizeBeat() {
  const [isPending, setIsPending] = useState(false);
  const { toast } = useToast();

  const synthesize = useCallback(async (composition: MusicComposition): Promise<string | null> => {
    setIsPending(true);
    try {
      const { synthesizeBeat } = await import("@/lib/beatSynthesizer");
      const url = await synthesizeBeat(composition);
      return url;
    } catch (err) {
      console.error("Synthesis error:", err);
      toast({
        title: "Audio Error",
        description: "Failed to synthesize audio. Try again.",
        variant: "destructive",
      });
      return null;
    } finally {
      setIsPending(false);
    }
  }, [toast]);

  return { synthesize, isPending };
}

export function useUploadVocal() {
  const [isPending, setIsPending] = useState(false);
  const { toast } = useToast();

  const mutate = async ({ id, file, onDone }: { id: string; file: File | Blob; onDone?: () => void }) => {
    setIsPending(true);
    try {
      const base64 = await fileToBase64(file);
      updateMusicProject(id, { status: "vocal_added", vocalUrl: base64 });
      toast({ title: "Vocals Added", description: "Vocal track uploaded successfully." });
      onDone?.();
    } catch (error: any) {
      toast({ title: "Upload Error", description: error.message, variant: "destructive" });
    } finally {
      setIsPending(false);
    }
  };

  return { mutate, isPending };
}

export function useMixMusic() {
  const [isPending, setIsPending] = useState(false);
  const [mixStage, setMixStage] = useState<"idle" | "analyzing" | "mixing">("idle");
  const { toast } = useToast();

  const mutate = async (id: string, beatUrl: string | null, onDone?: () => void) => {
    setIsPending(true);
    const project = getMusicProject(id);

    try {
      if (beatUrl && project?.vocalUrl) {
        // Step 1: Ask AI for professional mix parameters
        setMixStage("analyzing");
        let params;
        try {
          const resp = await fetch("/api/ai/music/mix-params", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              genre: project.genre,
              composition: project.composition
                ? {
                    bpm: project.composition.bpm,
                    key: project.composition.key,
                    scale: project.composition.scale,
                    energy: project.composition.energy,
                  }
                : undefined,
              hasVocals: true,
            }),
          });
          if (resp.ok) params = await resp.json();
        } catch {
          // Fall through to defaults
        }

        // Step 2: Run professional DSP mix with AI params
        setMixStage("mixing");
        const { mixAudio } = await import("@/lib/beatSynthesizer");
        const finalMixUrl = await mixAudio(beatUrl, project.vocalUrl, params ?? undefined);
        updateMusicProject(id, { status: "mixed", finalMixUrl });
      } else {
        setMixStage("mixing");
        updateMusicProject(id, {
          status: "mixed",
          finalMixUrl: project?.vocalUrl || "",
        });
      }

      toast({ title: "Mix Complete!", description: "Your professional master is ready." });
    } catch {
      updateMusicProject(id, { status: "mixed", finalMixUrl: project?.vocalUrl || "" });
      toast({ title: "Mix Done", description: "Track finalized." });
    } finally {
      setIsPending(false);
      setMixStage("idle");
      onDone?.();
    }
  };

  return { mutate, isPending, mixStage };
}
