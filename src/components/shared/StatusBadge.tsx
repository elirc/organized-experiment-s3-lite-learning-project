import type { StoredFileStatus } from "../../types/storage.ts";

const classes: Record<StoredFileStatus, string> = {
  UPLOADING: "bg-amber-100 text-amber-900",
  READY: "bg-emerald-100 text-emerald-900",
  DELETED: "bg-slate-200 text-slate-700",
  FAILED: "bg-rose-100 text-rose-900"
};

export function StatusBadge({ status }: { status: StoredFileStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${classes[status]}`}
    >
      {status}
    </span>
  );
}
