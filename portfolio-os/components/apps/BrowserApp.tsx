"use client";

import { useEffect, useState } from "react";
import {
  ArrowSquareOut,
  Article,
  CaretLeft,
  Cpu,
  GithubLogo,
  House,
  InstagramLogo,
  LinkedinLogo,
  LockSimple,
  XLogo,
  type Icon,
} from "@phosphor-icons/react";
import EmbedFrame, { prettyUrl } from "../EmbedFrame";

interface Bookmark {
  label: string;
  url: string;
  icon: Icon;
}

const FAVORITES: Bookmark[] = [
  { label: "Classic Portfolio", url: "https://www.diwakaryadav.com.np/", icon: House },
  { label: "Blog", url: "https://www.diwakaryadav.com.np/blog/", icon: Article },
  { label: "Nepal AI Gateway", url: "https://ai.diwakaryadav.com.np/", icon: Cpu },
  { label: "GitHub", url: "https://github.com/Diwak4r", icon: GithubLogo },
  { label: "LinkedIn", url: "https://www.linkedin.com/in/diwak4r/", icon: LinkedinLogo },
  { label: "X", url: "https://x.com/Norwakar", icon: XLogo },
  { label: "Instagram", url: "https://www.instagram.com/diwak4r/", icon: InstagramLogo },
];

function StartPage({ onOpen }: { onOpen: (url: string) => void }) {
  return (
    <div className="@container os-scroll h-full overflow-y-auto p-6">
      <h2 className="mb-3 text-[13px] font-semibold text-white/55">Favorites</h2>
      <div className="grid grid-cols-3 gap-3 @lg:grid-cols-4 @2xl:grid-cols-5">
        {FAVORITES.map((b) => (
          <button
            key={b.label}
            onClick={() => onOpen(b.url)}
            className="group flex flex-col items-center gap-2 rounded-xl p-3 transition-colors hover:bg-white/[0.06]"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.06] transition-transform group-hover:scale-[1.04] group-active:scale-[0.97]">
              <b.icon size={26} weight="fill" className="text-white/85" />
            </span>
            <span className="text-[12px] text-white/70">{b.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Safari-style browser window: favorites, and real in-frame browsing with
 *  graceful fallback for sites whose headers block embedding. */
export default function BrowserApp({ startUrl }: { startUrl?: string }) {
  const [url, setBrowserUrl] = useState<string | null>(startUrl ?? null);

  // A later openApp("browser", { url }) retargets this window.
  useEffect(() => {
    if (startUrl) {
      setBrowserUrl(startUrl);
    }
  }, [startUrl]);

  const bookmark = url ? FAVORITES.find((b) => b.url === url) : undefined;
  const BookmarkIcon = bookmark?.icon;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-11 shrink-0 items-center gap-1.5 border-b border-white/[0.07] px-2.5">
        <button
          onClick={() => setBrowserUrl(null)}
          disabled={!url}
          aria-label="Back to start page"
          className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10 disabled:opacity-30"
        >
          <CaretLeft size={16} weight="bold" />
        </button>
        <button
          onClick={() => setBrowserUrl(null)}
          aria-label="Start page"
          className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10"
        >
          <House size={16} weight="fill" />
        </button>

        <div className="mx-1 flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.07] px-3">
          {url && <LockSimple size={11} weight="fill" className="shrink-0 text-white/45" />}
          <span className="truncate text-[12px] text-white/60">
            {url ? prettyUrl(url) : "Start Page"}
          </span>
        </div>

        <button
          onClick={() => url && window.open(url, "_blank", "noopener,noreferrer")}
          disabled={!url}
          aria-label="Open in new tab"
          className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10 disabled:opacity-30"
        >
          <ArrowSquareOut size={16} />
        </button>
      </div>

      {/* Page area */}
      <div className="relative min-h-0 flex-1">
        {url === null ? (
          <StartPage onOpen={setBrowserUrl} />
        ) : (
          <EmbedFrame
            url={url}
            title={bookmark?.label ?? prettyUrl(url)}
            icon={BookmarkIcon ? <BookmarkIcon size={30} weight="fill" className="text-white/85" /> : undefined}
          />
        )}
      </div>
    </div>
  );
}
