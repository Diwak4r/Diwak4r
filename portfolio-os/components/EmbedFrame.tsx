"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowClockwise, ArrowSquareOut, GlobeSimple, ShieldWarning } from "@phosphor-icons/react";
import { isEmbeddable, useSystem } from "@/lib/system";
import SiteSnapshot from "./SiteSnapshot";

export function prettyUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname !== "/" ? u.pathname : "");
  } catch {
    return url;
  }
}

export function EmbedFallbackCard({
  url,
  title,
  icon,
  reason,
  onRetry,
  onTrySnapshot,
}: {
  url: string;
  title: string;
  icon?: ReactNode;
  reason?: string;
  onRetry?: () => void;
  onTrySnapshot?: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 bg-ink-850 p-6 text-center">
      <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.06]">
        {icon ?? <GlobeSimple size={30} weight="fill" className="text-white/85" />}
      </span>
      <h2 className="text-[15px] font-semibold text-white/90">{title}</h2>
      <p className="text-[12px] text-white/40">{prettyUrl(url)}</p>
      <p className="mt-2 max-w-[340px] text-[13px] leading-relaxed text-white/60">
        {reason ??
          "This site restricts iframe embedding (X-Frame-Options / frame-ancestors), so it opens cleanly in its own tab."}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          className="flex items-center gap-1.5 rounded-lg bg-(--accent-btn) px-4 py-2 text-[13px] font-semibold text-(--accent-contrast) transition hover:brightness-110 active:scale-[0.98]"
        >
          Open in New Tab
          <ArrowSquareOut size={14} weight="bold" />
        </button>
        {onTrySnapshot && (
          <button
            onClick={onTrySnapshot}
            className="rounded-lg border border-white/15 bg-white/[0.07] px-3.5 py-2 text-[12.5px] font-medium text-white/85 transition hover:bg-white/[0.12]"
          >
            View Snapshot
          </button>
        )}
        {onRetry && (
          <button
            onClick={onRetry}
            className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-[12.5px] text-white/65 transition hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowClockwise size={13} />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

/** Handles both embeddable sites (with X-Frame-Options/CSP/timeout fallback)
 *  and non-embeddable external sites (live snapshot -> fallback card). */
export default function EmbedFrame({
  url,
  title,
  icon,
}: {
  url: string;
  title: string;
  icon?: ReactNode;
}) {
  const wifiOn = useSystem((s) => s.wifiOn);
  const embeddable = isEmbeddable(url);
  const [mode, setMode] = useState<"embed" | "snapshot" | "fallback">(
    embeddable ? "embed" : "snapshot",
  );
  const [loading, setLoading] = useState(embeddable);
  const [attempt, setAttempt] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setMode(embeddable ? "embed" : "snapshot");
    setLoading(embeddable);
    setAttempt(0);
  }, [url, embeddable]);

  useEffect(() => {
    if (mode !== "embed" || !loading || !wifiOn) return;
    const timer = window.setTimeout(() => {
      setLoading(false);
      setMode("fallback");
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [mode, loading, wifiOn, attempt]);

  if (!wifiOn) {
    return (
      <EmbedFallbackCard
        url={url}
        title={title}
        icon={icon}
        reason="Wi-Fi is turned off, so this page cannot be loaded inside DiwakarOS."
      />
    );
  }

  if (mode === "fallback") {
    return (
      <EmbedFallbackCard
        url={url}
        title={title}
        icon={icon}
        onRetry={
          embeddable
            ? () => {
                setAttempt((a) => a + 1);
                setLoading(true);
                setMode("embed");
              }
            : undefined
        }
        onTrySnapshot={() => setMode("snapshot")}
      />
    );
  }

  if (mode === "snapshot") {
    return (
      <SiteSnapshot
        url={url}
        title={title}
        fallback={<EmbedFallbackCard url={url} title={title} icon={icon} />}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.03] px-3 text-[11.5px]">
        <span className="flex min-w-0 items-center gap-1.5 truncate text-white/50">
          <ShieldWarning size={13} className="shrink-0 text-amber-300/80" aria-hidden />
          <span className="truncate">Blank frame? Site headers may block embedding.</span>
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setMode("snapshot")}
            className="rounded px-2 py-0.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            Snapshot
          </button>
          <button
            onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
            className="flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 font-medium text-white/90 transition-colors hover:bg-white/20"
          >
            Open Tab
            <ArrowSquareOut size={11} />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <iframe
          key={`${url}-${attempt}`}
          ref={iframeRef}
          src={url}
          title={`Browsing ${prettyUrl(url)}`}
          onLoad={() => {
            setLoading(false);
            try {
              const doc = iframeRef.current?.contentDocument;
              if (doc && doc.location?.href === "about:blank") {
                setMode("fallback");
              }
            } catch {
              // Cross-origin frame loaded; user also has the Snapshot/Open Tab bar if blocked.
            }
          }}
          onError={() => {
            setLoading(false);
            setMode("fallback");
          }}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          className="h-full w-full border-0 bg-white"
        />
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink-850">
            <p className="animate-pulse text-[13px] text-white/55">
              Loading {prettyUrl(url)}…
            </p>
            <button
              onClick={() => setMode("fallback")}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white/60 transition hover:bg-white/[0.08] hover:text-white"
            >
              Open options
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
