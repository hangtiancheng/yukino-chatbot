import { useMutation } from "@tanstack/react-query";
import fetchClient from "@/api/fetch-client";
import type { BaseResponse } from "@/types";

interface AuthResponse extends BaseResponse {
  token?: string;
  username?: string;
}

export function useAuth(action: "login" | "register") {
  return useMutation({
    mutationFn: async (params: { email: string; password: string }) => {
      const { data } = await fetchClient.post<AuthResponse>(
        `/user/${action}`,
        params,
      );
      return data;
    },
    gcTime: 0,
  });
}
