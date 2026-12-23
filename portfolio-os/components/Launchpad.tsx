"use client";

import { useEffect, useRef, useState } from "react";
import { APPS } from "@/lib/apps";
import AppTile from "./AppTile";
import { useWindows } from "@/lib/store";

export default function Launchpad() {
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const openApp = useWindows((s) => s.openApp);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const q = search.trim().toLowerCase();
  const filtered = APPS.filter(
    (a) => a.id !== "launchpad" && (q === "" || a.name.toLowerCase().includes(q)),
  );

  return (
    <div className="@container flex h-full flex-col bg-black/60 backdrop-blur-2xl">
      <div className="px-4 pt-6 sm:pt-10">
        <input
          ref={inputRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search apps"
          aria-label="Search apps"
          className="mx-auto block w-64 max-w-full rounded-xl bg-white/[0.12] px-4 py-2.5 text-center text-[15px] text-white/90 outline-none placeholder:text-white/35 backdrop-blur-md"
        />
      </div>
      <div className="os-scroll mt-6 flex-1 overflow-y-auto px-4 pb-8 sm:mt-8 sm:px-8">
        <div className="mx-auto grid max-w-[600px] grid-cols-3 gap-4 @md:grid-cols-4 @md:gap-6 @xl:grid-cols-5 @3xl:grid-cols-6">
          {filtered.map((app) => (
            <button
              key={app.id}
              onClick={() => openApp(app.id)}
              className="group flex flex-col items-center gap-2 rounded-xl p-2.5 transition-colors hover:bg-white/[0.08] sm:p-3"
            >
              <span className="block h-14 w-14 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)] sm:h-16 sm:w-16">
                <AppTile app={app} />
              </span>
              <span className="text-center text-[12px] font-medium text-white/85 group-hover:text-white">
                {app.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
