import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

export function useFilmScripts() {
  return useQuery({
    queryKey: [api.film.list.path],
    queryFn: async () => {
      const res = await fetch(api.film.list.path);
      if (!res.ok) throw new Error("Failed to fetch film scripts");
      return api.film.list.responses[200].parse(await res.json());
    }
  });
}

export function useFilmScript(id: number | null) {
  return useQuery({
    queryKey: [api.film.get.path, id],
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.film.get.path, { id });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch film script");
      return api.film.get.responses[200].parse(await res.json());
    },
    enabled: !!id
  });
}

export function useCreateFilmScript() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (idea: string) => {
      const res = await fetch(api.film.create.path, {
        method: api.film.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea }),
      });
      if (!res.ok) throw new Error("Failed to generate film script");
      return api.film.create.responses[201].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [api.film.list.path] });
      toast({ title: "Success", description: "Film script generated successfully!" });
    },
    onError: (error) => {
      toast({ title: "Generation Error", description: error.message, variant: "destructive" });
    }
  });
}
