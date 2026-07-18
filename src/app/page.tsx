import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-16">
      <section className="rounded-[32px] border border-black/10 bg-white/80 p-8 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur">
        <p className="mb-3 text-sm uppercase tracking-[0.3em] text-teal">
          S3-lite Learning Project
        </p>
        <h1 className="max-w-3xl font-display text-5xl font-semibold leading-tight">
          A production-style file storage system scaffolded for learning backend
          architecture.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink/75">
          The backend core supports chunked uploads, retries, signed downloads,
          tenant isolation, quota tracking, and duplicated chunk storage. The
          demo actors are Alice (`user_alice`) in Acme (`tenant_acme`) and Victor
          (`user_victor`) in Globex (`tenant_globex`).
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white"
            href="/files"
          >
            Open Storage Dashboard
          </Link>
          <a
            className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold"
            href="/api/files"
          >
            REST Endpoint
          </a>
        </div>
      </section>
    </main>
  );
}
