"use client";

import {
  GlobeSimple,
  InstagramLogo,
  LinkedinLogo,
  LockSimple,
  ArrowSquareOut,
} from "@phosphor-icons/react";
import { GithubMark, XMark } from "./brand/BrandMarks";
import EmbedFrame, { prettyUrl } from "./EmbedFrame";

const HOST_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "github.com": GithubMark,
  "www.linkedin.com": LinkedinLogo,
  "www.instagram.com": InstagramLogo,
  "x.com": XMark,
};

/** The body of an independent site window: real in-frame browsing for sites
 *  that permit embedding, a snapshot / hand-off card for the ones that refuse. */
export default function LinkContent({ url, title }: { url: string; title: string }) {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {}
  const HostIcon = HOST_ICONS[host] ?? GlobeSimple;

  return (
    <div className="flex h-full flex-col">
      {/* Slim Safari-style location bar */}
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-white/[0.07] px-2.5">
        <div className="mx-1 flex h-6 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md bg-white/[0.07] px-3">
          <LockSimple size={10} weight="fill" className="shrink-0 text-white/45" />
          <span className="truncate text-[11.5px] text-white/60">{prettyUrl(url)}</span>
        </div>
        <button
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          aria-label="Open in new tab"
          className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10"
        >
          <ArrowSquareOut size={15} />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <EmbedFrame
          url={url}
          title={title}
          icon={<HostIcon className="h-[30px] w-[30px] text-white/85" />}
        />
      </div>
    </div>
  );
}
