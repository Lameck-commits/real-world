import { useState, useEffect, useCallback } from "react";
import {
  getMusicProjects,
  getMusicProject,
  saveMusicProject,
  updateMusicProject,
  deleteMusicProject,
  fileToBase64,
  type LocalMusicProject,
} from "@/lib/localStore";
import { useToast } from "@/hooks/use-toast";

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
  const { toast } = useToast();

  const mutateAsync = async (input: { name: string; genre: string }): Promise<LocalMusicProject> => {
    setIsPending(true);
    try {
      const project = saveMusicProject({
        name: input.name,
        genre: input.genre,
        status: "beat_ready",
        beatUrl: "/mock_beat.mp3",
      });
      toast({ title: "Beat Generated", description: "Your new project beat is ready!" });
      return project;
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}

export function useUploadVocal() {
  const [isPending, setIsPending] = useState(false);
  const { toast } = useToast();

  const mutate = async ({ id, file, onDone }: { id: string; file: File | Blob; onDone?: () => void }) => {
    setIsPending(true);
    try {
      const base64 = await fileToBase64(file);
      updateMusicProject(id, { status: "vocal_added", vocalUrl: base64 });
      toast({ title: "Vocals Uploaded", description: "Successfully added vocals to the track." });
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
  const { toast } = useToast();

  const mutate = (id: string, onDone?: () => void) => {
    setIsPending(true);
    const project = getMusicProject(id);
    updateMusicProject(id, {
      status: "mixed",
      finalMixUrl: project?.vocalUrl || "/mock_beat.mp3",
    });
    toast({ title: "Mix Complete", description: "The final mix is ready for playback." });
    setIsPending(false);
    onDone?.();
  };

  return { mutate, isPending };
}
