"use client";

import { useState } from "react";
import { FileTable } from "./FileTable.tsx";
import { useCreateSignedUrl, useFiles } from "../../hooks/useFiles.ts";

export function StorageDashboard() {
  const filesQuery = useFiles();
  const createSignedUrl = useCreateSignedUrl();
  const [lastSignedUrl, setLastSignedUrl] = useState<string | null>(null);

  async function handleCreateSignedUrl(fileId: string) {
    const payload = await createSignedUrl.mutateAsync(fileId);
    setLastSignedUrl(payload.data.url);
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <article className="rounded-[30px] border border-black/10 bg-white/80 p-8 shadow-[0_24px_60px_rgba(15,23,42,0.08)]">
          <p className="text-sm uppercase tracking-[0.28em] text-coral">
            Active Demo Session
          </p>
          <h1 className="mt-3 font-display text-4xl font-semibold">
            Alice in Acme tenant
          </h1>
          <p className="mt-4 max-w-2xl text-ink/70">
            The UI intentionally stays thin. File lifecycle, retries, quota rules,
            signed URLs, and tenant isolation all live in the backend service
            layer.
          </p>
        </article>
        <article className="rounded-[30px] border border-black/10 bg-ink p-8 text-white shadow-[0_20px_48px_rgba(15,23,42,0.18)]">
          <p className="text-sm uppercase tracking-[0.28em] text-white/70">Try This</p>
          <pre className="mt-4 overflow-x-auto text-xs leading-6 text-white/85">
{`POST /api/files
Headers:
  x-user-id: user_alice
  x-tenant-id: tenant_acme
Body:
  {
    "originalName": "hello.txt",
    "mimeType": "text/plain",
    "sizeBytes": 11,
    "totalParts": 2,
    "visibility": "PRIVATE",
    "idempotencyKey": "demo-1"
  }`}
          </pre>
          {lastSignedUrl ? (
            <p className="mt-4 break-all text-sm text-teal-200">{lastSignedUrl}</p>
          ) : null}
        </article>
      </section>

      {filesQuery.isLoading ? (
        <div className="rounded-[24px] border border-black/10 bg-white/80 p-8">
          Loading files...
        </div>
      ) : filesQuery.error ? (
        <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-8 text-rose-900">
          {(filesQuery.error as Error).message}
        </div>
      ) : (
        <FileTable
          files={filesQuery.data ?? []}
          onCreateSignedUrl={handleCreateSignedUrl}
        />
      )}
    </div>
  );
}
