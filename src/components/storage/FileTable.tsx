"use client";

import { StatusBadge } from "../shared/StatusBadge.tsx";
import type { FileListItem } from "../../types/storage.ts";

export function FileTable({
  files,
  onCreateSignedUrl
}: {
  files: FileListItem[];
  onCreateSignedUrl: (fileId: string) => Promise<void>;
}) {
  return (
    <div className="overflow-hidden rounded-[24px] border border-black/10 bg-white/80 shadow-sm">
      <table className="min-w-full divide-y divide-black/5">
        <thead className="bg-black/[0.03] text-left text-xs uppercase tracking-[0.2em] text-ink/60">
          <tr>
            <th className="px-5 py-4">Name</th>
            <th className="px-5 py-4">Status</th>
            <th className="px-5 py-4">Visibility</th>
            <th className="px-5 py-4">Size</th>
            <th className="px-5 py-4">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-black/5 text-sm">
          {files.map((file) => (
            <tr key={file.id}>
              <td className="px-5 py-4">
                <div className="font-semibold">{file.originalName}</div>
                <div className="text-xs text-ink/55">{file.mimeType}</div>
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={file.status} />
              </td>
              <td className="px-5 py-4">{file.visibility}</td>
              <td className="px-5 py-4">{file.sizeBytes.toLocaleString()} bytes</td>
              <td className="px-5 py-4">
                <button
                  className="rounded-full border border-ink/10 px-3 py-2 text-xs font-semibold"
                  disabled={file.status !== "READY"}
                  onClick={() => void onCreateSignedUrl(file.id)}
                  type="button"
                >
                  Signed URL
                </button>
              </td>
            </tr>
          ))}
          {files.length === 0 ? (
            <tr>
              <td className="px-5 py-10 text-center text-sm text-ink/60" colSpan={5}>
                No files yet. Start by `POST`ing to `/api/files` with Alice's demo headers.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
