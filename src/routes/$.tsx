import { useLayoutEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PagesShell } from "@/components/pages-shell";
import { TbrNav } from "@/components/tbr-chrome";
import { Wordmark } from "@/components/wordmark";
import { documentIsWordmarkShell } from "@/lib/wordmark-shell";

export const Route = createFileRoute("/$")({
  component: MissingPage,
});

function MissingPage() {
  // A direct open of an unknown address is the wordmark shell. Painting the
  // missing-page copy into it raises hydration error #418 on WebKit.
  const [booted, setBooted] = useState(
    () => typeof document !== "undefined" && !documentIsWordmarkShell(document),
  );
  useLayoutEffect(() => {
    setBooted(true);
  }, []);
  if (!booted) return <PagesShell />;
  return (
    <main className="board board-doors tbr-home">
      <header className="tbr-top">
        <Wordmark />
      </header>
      <p className="tbr-sub">
        <span>missing page</span>
      </p>
      <section className="tbr-block tbr-paper" style={{ flex: 1 }}>
        <p className="tbr-block-label">1</p>
        <p className="tbr-title">This page is not on the shelf.</p>
        <Link to="/" className="tbr-action">
          home →
        </Link>
      </section>
      <TbrNav current="home" />
    </main>
  );
}
