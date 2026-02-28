import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

export function useMusicProjects() {
  return useQuery({
    queryKey: [api.music.list.path],
    queryFn: async () => {
      const res = await fetch(api.music.list.path);
      if (!res.ok) throw new Error("Failed to fetch music projects");
      return api.music.list.responses[200].parse(await res.json());
    }
  });
}

export function useMusicProject(id: number | null) {
  return useQuery({
    queryKey: [api.music.get.path, id],
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.music.get.path, { id });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch music project");
      return api.music.get.responses[200].parse(await res.json());
    },
    enabled: !!id
  });
}

export function useCreateMusicProject() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: { name: string; genre: string }) => {
      const res = await fetch(api.music.create.path, {
        method: api.music.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create music project");
      return api.music.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.music.list.path] });
      toast({ title: "Beat Generated", description: "Your new project beat is ready!" });
    },
    onError: (error) => {
      toast({ title: "Creation Error", description: error.message, variant: "destructive" });
    }
  });
}

export function useUploadVocal() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, file }: { id: number; file: File | Blob }) => {
      const formData = new FormData();
      formData.append("vocal", file);

      const url = buildUrl(api.music.uploadVocal.path, { id });
      const res = await fetch(url, {
        method: api.music.uploadVocal.method,
        body: formData,
      });
      if (!res.ok) throw new Error("Failed to upload vocals");
      return api.music.uploadVocal.responses[200].parse(await res.json());
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: [api.music.get.path, id] });
      queryClient.invalidateQueries({ queryKey: [api.music.list.path] });
      toast({ title: "Vocals Uploaded", description: "Successfully added vocals to the track." });
    },
    onError: (error) => {
      toast({ title: "Upload Error", description: error.message, variant: "destructive" });
    }
  });
}

export function useMixMusic() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.music.mix.path, { id });
      const res = await fetch(url, { method: api.music.mix.method });
      if (!res.ok) throw new Error("Failed to mix track");
      return api.music.mix.responses[200].parse(await res.json());
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [api.music.get.path, id] });
      queryClient.invalidateQueries({ queryKey: [api.music.list.path] });
      toast({ title: "Mix Complete", description: "The final mix is ready for playback." });
    },
    onError: (error) => {
      toast({ title: "Mixing Error", description: error.message, variant: "destructive" });
    }
  });
}
