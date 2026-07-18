"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FileListItem } from "../types/storage.ts";

const demoHeaders = {
  "x-user-id": "user_alice",
  "x-tenant-id": "tenant_acme"
};

async function readJson(response: Response) {
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.message ?? "Request failed");
  }

  return payload;
}

export function useFiles() {
  return useQuery({
    queryKey: ["files", "tenant_acme"],
    queryFn: async () => {
      const response = await fetch("/api/files", {
        headers: demoHeaders
      });
      const payload = await readJson(response);
      return payload.data as FileListItem[];
    }
  });
}

export function useCreateSignedUrl() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (fileId: string) => {
      const response = await fetch(`/api/files/${fileId}/signed-url`, {
        method: "POST",
        headers: {
          ...demoHeaders,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          expiresInSeconds: 900
        })
      });
      return readJson(response);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["files", "tenant_acme"] });
    }
  });
}
