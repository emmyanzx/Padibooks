import Link from "next/link";
import { ArrowLeft, FileSearch } from "lucide-react";

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-bg px-4 py-16 flex items-center justify-center">
      <section className="w-full max-w-lg rounded-[8px] bg-surface border border-line p-8 space-y-6">
        <div className="flex items-center gap-3 text-ink-muted">
          <FileSearch className="size-5 shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold">Page not found</span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold leading-tight text-ink text-balance">
            This cashbook page does not exist.
          </h1>
          <p className="text-base text-ink-muted leading-relaxed text-pretty max-w-[60ch]">
            If you opened a receipt link and landed here, ask the seller to
            resend the link from their book.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover active:translate-y-px"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to PadiBooks</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
