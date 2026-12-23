"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";
import { useSystem, WALLPAPERS, type WallpaperId } from "@/lib/system";
import { playlist, projects } from "@/lib/content";

export default function PhotosApp() {
  const [album, setAlbum] = useState<string>("wallpapers");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const setWallpaper = useSystem((s) => s.setWallpaper);

  const wallpaperImages = WALLPAPERS.filter((w) => w.image).map((w) => ({
    src: w.image!,
    label: w.label,
    id: w.id,
  }));
  const projectImages = projects.filter((p) => p.image).map((p) => ({ src: p.image!, label: p.name }));
  const coverImages = playlist.map((t) => ({ src: t.cover, label: `${t.title} — ${t.artist}` }));

  const items =
    album === "wallpapers" ? wallpaperImages : album === "projects" ? projectImages : coverImages;
  const activeItem = lightboxIndex !== null ? items[lightboxIndex] ?? null : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setLightboxIndex(null);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setLightboxIndex((i) => (i === null ? null : (i + 1) % items.length));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setLightboxIndex((i) => (i === null ? null : (i - 1 + items.length) % items.length));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [lightboxIndex, items.length]);

  const switchAlbum = (next: string) => {
    setAlbum(next);
    setLightboxIndex(null);
  };

  return (
    <div className="flex h-full flex-col bg-[#1c1c1e] text-white">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3 text-[12.5px] text-white/65">
        <button
          onClick={() => switchAlbum("wallpapers")}
          className={`rounded px-2 py-0.5 ${album === "wallpapers" ? "bg-white/12 text-white" : "hover:bg-white/8"}`}
        >
          Wallpapers
        </button>
        <button
          onClick={() => switchAlbum("covers")}
          className={`rounded px-2 py-0.5 ${album === "covers" ? "bg-white/12 text-white" : "hover:bg-white/8"}`}
        >
          Covers
        </button>
        <button
          onClick={() => switchAlbum("projects")}
          className={`rounded px-2 py-0.5 ${album === "projects" ? "bg-white/12 text-white" : "hover:bg-white/8"}`}
        >
          Projects
        </button>
      </div>

      <div className="@container os-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {album === "covers" ? (
          <div className="grid grid-cols-3 gap-2 @xl:grid-cols-4 @3xl:grid-cols-5">
            {coverImages.map((img, i) => (
              <button
                key={img.src}
                onClick={() => setLightboxIndex(i)}
                className="overflow-hidden rounded-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
                aria-label={`View ${img.label}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt={img.label} className="block aspect-square w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 @xl:grid-cols-3 @3xl:grid-cols-4">
            {items.map((img, i) => (
              <button
                key={img.src}
                onClick={() => setLightboxIndex(i)}
                className="overflow-hidden rounded-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt={img.label} className="block aspect-[4/3] w-full object-cover" loading="lazy" />
                <span className="block px-2 py-1.5 text-[11.5px] text-white/65">{img.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox portaled to document.body so Window transforms never trap fixed positioning */}
      {activeItem &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeItem.label}
            data-os-modal="true"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4"
            onClick={() => setLightboxIndex(null)}
          >
            <button
              onClick={() => setLightboxIndex(null)}
              aria-label="Close preview"
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              <X size={20} />
            </button>
            {items.length > 1 && (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((i) => (i === null ? null : (i - 1 + items.length) % items.length));
                  }}
                  aria-label="Previous image"
                  className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white/80 transition hover:bg-white/20 hover:text-white"
                >
                  <CaretLeft size={20} weight="bold" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((i) => (i === null ? null : (i + 1) % items.length));
                  }}
                  aria-label="Next image"
                  className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white/80 transition hover:bg-white/20 hover:text-white"
                >
                  <CaretRight size={20} weight="bold" />
                </button>
              </>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeItem.src}
              alt={activeItem.label}
              className="max-h-[84vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
            <p className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[12px] text-white/80">
              {activeItem.label}
            </p>
            {album === "wallpapers" && "id" in activeItem && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setWallpaper(activeItem.id as WallpaperId);
                  setLightboxIndex(null);
                }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-xl bg-white/15 px-6 py-2.5 text-[13px] font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
              >
                Set as Wallpaper
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
