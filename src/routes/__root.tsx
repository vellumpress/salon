import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthProvider } from "@/lib/auth/provider";
import { DeferredRemoteSync } from "@/components/deferred-remote-sync";
import { OfflineMark } from "@/components/offline-mark";
import { StreakReminderHost } from "@/components/streak-reminder-host";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { APP_DESCRIPTION, APP_NAME, WORDMARK, withBase } from "@/lib/site";
import {
  PAGE_PAPER,
  applyStatusBarColorToDocument,
  readChromeBackground,
} from "@/lib/status-bar-color";
import { watchShellUpdates } from "@/lib/shell-update";
import { attachVisualViewport } from "@/lib/vvh";
import { FACE_HOLD_CSS, whenReaderFacesReady } from "@/lib/reader-faces";
import { applyTbrTime } from "@/lib/tbr-time";
import appCss from "../styles.css?url";

function VisualViewport() {
  useEffect(() => attachVisualViewport(), []);
  return null;
}

/**
 * The Pages boot watch (classic script in index.html) treats the shell as
 * stuck until this is set. It only runs after hydration, on every route.
 */
function BootMark() {
  useEffect(() => {
    document.documentElement.setAttribute("data-boot", "ready");
    watchShellUpdates();
  }, []);
  return null;
}

/**
 * Nothing is readable until Sorts Mill Goudy and Azeret Mono have loaded.
 * The hold is paint-only: it does not change face readiness or grouping.
 */
/** Day, dusk, and night. A head script paints before React; this keeps the clock moving. */
function TbrClock() {
  useEffect(() => {
    const tick = () => applyTbrTime(document.documentElement);
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);
  return null;
}

function FaceHold() {
  useEffect(() => {
    let live = true;
    void whenReaderFacesReady()
      .then(() => {
        if (!live) return;
        document.documentElement.dataset.faces = "ready";
      })
      .catch(() => {
        /* a missing face stays blank; a fallback glyph is never the substitute */
      });
    return () => {
      live = false;
    };
  }, []);
  return null;
}

/**
 * Safari: `theme-color` follows the page. Installed PWA: the strip paints the
 * safe area (deepened only when white status glyphs would fail). Daylight owns
 * the color while a live reader frame is on screen.
 *
 * The address changes before the leaving reader unmounts. A single pass yields
 * on that frame and never comes back, so the homepage keeps the reader tint.
 * Wait until the route is idle, then until the frame is actually gone.
 */
function StatusBarSync() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const status = useRouterState({ select: (state) => state.status });
  useEffect(() => {
    if (status !== "idle") return;
    let stopped = false;
    let observer: MutationObserver | null = null;
    const publish = () => {
      if (stopped) return;
      if (document.querySelector('[data-daylight]:not([data-daylight="off"])')) return;
      applyStatusBarColorToDocument(readChromeBackground(document) ?? PAGE_PAPER);
      stopped = true;
      observer?.disconnect();
    };
    publish();
    if (stopped) return;
    observer = new MutationObserver(publish);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-daylight"],
    });
    const timer = window.setTimeout(() => {
      publish();
      observer?.disconnect();
    }, 1500);
    return () => {
      stopped = true;
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [pathname, status]);
  return <div className="status-bar-fill" aria-hidden="true" />;
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual",
      },
      { title: WORDMARK },
      { name: "description", content: APP_DESCRIPTION },
      { property: "og:title", content: WORDMARK },
      { property: "og:description", content: APP_DESCRIPTION },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:image", content: "https://vellumpress.github.io/salon/og.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://vellumpress.github.io/salon/og.jpg" },
      { name: "twitter:title", content: WORDMARK },
      { name: "twitter:description", content: APP_DESCRIPTION },
      { name: "theme-color", content: "#ffffff" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "application-name", content: APP_NAME },
    ],
    links: [
      { rel: "icon", href: withBase("/favicon.ico"), sizes: "32x32" },
      { rel: "icon", type: "image/svg+xml", href: withBase("/favicon.svg") },
      { rel: "stylesheet", href: appCss },
      {
        rel: "preload",
        href: withBase("/fonts/azeret-mono-latin-400-normal.woff2"),
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: withBase("/fonts/sorts-mill-goudy-latin-400-normal.woff2"),
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: withBase("/fonts/sorts-mill-goudy-latin-400-italic.woff2"),
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "manifest", href: withBase("/manifest.webmanifest") },
      { rel: "apple-touch-icon", href: withBase("/icon-180.png") },
      { rel: "apple-touch-icon", sizes: "192x192", href: withBase("/icon-192.png") },
    ],
  }),
  component: () => (
    <html lang="en" className="antialiased" data-palette="v2" suppressHydrationWarning>
      <head>
        {/*
          data-face-hold lets the Pages build move this style ahead of the
          shell paint style. React hydrates its style onto the first <style>
          in head, and the paint style in front of it is error #418.
        */}
        <style data-face-hold="1">{FACE_HOLD_CSS}</style>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <StatusBarSync />
        <BootMark />
        <FaceHold />
        <TbrClock />
        <VisualViewport />
        <DeferredRemoteSync />
        <OfflineMark />
        <StreakReminderHost />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
