import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";

export function useBilling() {
    const creditsQuery = useQuery(["/api/user/credits"], {
        queryFn: async () => {
            const res = await fetch("/api/user/credits", { credentials: "include" });
            if (res.status === 401) return { credits: 0 };
            if (!res.ok) throw new Error("Failed to fetch credits");
            return await res.json();
        },
        staleTime: 1000 * 60 * 5,
    });

    const purchase = useMutation(async (payload: { productId: string; amount: number; credits: number; verificationToken?: string }) => {
        const res = await apiRequest("POST", "/api/user/purchase", payload);
        return await res.json();
    }, { onSuccess: () => queryClient.invalidateQueries(["/api/user/credits", "/api/user/transactions"]) });

    const deduct = useMutation(async (payload: { credits: number; reason?: string }) => {
        const res = await apiRequest("POST", "/api/user/deduct", payload);
        return await res.json();
    }, { onSuccess: () => queryClient.invalidateQueries(["/api/user/credits", "/api/user/transactions"]) });

    const transactionsQuery = useQuery(["/api/user/transactions"], async () => {
        const res = await fetch("/api/user/transactions", { credentials: "include" });
        if (res.status === 401) return { transactions: [] };
        if (!res.ok) throw new Error("Failed to fetch transactions");
        return await res.json();
    }, { staleTime: 1000 * 60 * 5 });

    return {
        credits: creditsQuery.data?.credits ?? 0,
        creditsLoading: creditsQuery.isLoading,
        purchase,
        deduct,
        transactions: transactionsQuery.data?.transactions ?? [],
        transactionsLoading: transactionsQuery.isLoading,
        refetch: () => { creditsQuery.refetch(); transactionsQuery.refetch(); },
    };
}

export default useBilling;
