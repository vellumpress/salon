import { useLayoutEffect, useState } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { PagesShell } from "@/components/pages-shell";
import { TbrNav } from "@/components/tbr-chrome";
import { Wordmark } from "@/components/wordmark";
import { shelfWork } from "@/lib/catalog/shelf";
import { placeAliasAt } from "@/lib/colonel-place";
import { canonicalWorkId } from "@/lib/work-id-alias";
import { documentIsWordmarkShell } from "@/lib/wordmark-shell";

export const Route = createFileRoute("/book/$workId")({
  component: BookPage,
});

function BookPage() {
  const { workId } = Route.useParams();
  const id = canonicalWorkId(workId);
  const [booted, setBooted] = useState(
    () => typeof document !== "undefined" && !documentIsWordmarkShell(document),
  );
  useLayoutEffect(() => {
    setBooted(true);
  }, []);
  if (!booted) return <PagesShell />;
  const known = shelfWork(id);
  if (known) {
    let at: number | undefined;
    if (typeof window !== "undefined") {
      const raw = new URL(window.location.href).searchParams.get("at");
      if (raw && /^\d+$/.test(raw)) {
        const n = Number(raw);
        at = workId !== id ? placeAliasAt(workId, n) : n;
      }
    }
    return (
      <Navigate
        to="/read/$workId"
        params={{ workId: id }}
        search={at != null ? { at } : {}}
        replace
      />
    );
  }
  return (
    <main className="board board-doors tbr-home">
      <header className="tbr-top">
        <Wordmark />
      </header>
      <p className="tbr-sub">
        <span>missing book</span>
      </p>
      <section className="tbr-block tbr-paper tbr-rest">
        <p className="tbr-tile-label">1 Book</p>
        <p className="tbr-tile-title">This book is not on the shelf.</p>
        <Link to="/" className="tbr-tile-action">
          home →
        </Link>
      </section>
      <TbrNav current="read" />
    </main>
  );
}
