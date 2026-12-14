import { useLayoutEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { PagesShell } from "@/components/pages-shell";
import { documentIsWordmarkShell } from "@/lib/wordmark-shell";

export const Route = createFileRoute("/clubs")({
  component: ClubsRedirect,
});

/** Old club links open Read together. Match the wordmark shell first or WebKit raises hydration error #418. */
function ClubsRedirect() {
  const [booted, setBooted] = useState(
    () => typeof document !== "undefined" && !documentIsWordmarkShell(document),
  );
  useLayoutEffect(() => {
    setBooted(true);
  }, []);
  if (!booted) return <PagesShell />;
  return <Navigate to="/together" />;
}
