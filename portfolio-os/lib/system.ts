import { create } from "zustand";
import { useWindows } from "./store";

/* ---- Accent tones: the eight real macOS accent colors ---- */

export type ToneId =
  | "blue"
  | "purple"
  | "pink"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "graphite";

export const TONES: { id: ToneId; label: string; dot: string }[] = [
  { id: "blue", label: "Blue", dot: "#0a84ff" },
  { id: "purple", label: "Purple", dot: "#bf5af2" },
  { id: "pink", label: "Pink", dot: "#ff375f" },
  { id: "red", label: "Red", dot: "#ff453a" },
  { id: "orange", label: "Orange", dot: "#ff9f0a" },
  { id: "yellow", label: "Yellow", dot: "#ffd60a" },
  { id: "green", label: "Green", dot: "#32d74b" },
  { id: "graphite", label: "Graphite", dot: "#8e8e93" },
];

/* ---- Wallpapers: gradient scenes; "dynamic" follows the accent tone ---- */

export type WallpaperId =
  | "dynamic"
  | "sequoia"
  | "horizon"
  | "emerald"
  | "rose"
  | "graphite-sky"
  | "tahoe-beach-day"
  | "tahoe-light"
  | "sequoia-sunrise"
  | "sonoma-horizon"
  | "sonoma-light"
  | "ventura"
  | "monterey-light"
  | "monterey-classic"
  | "big-sur-day"
  | "big-sur-classic"
  | "catalina-day"
  | "mojave-day"
  | "sierra"
  | "yosemite-classic"
  | "tiger"
  | "aqua";

export interface WallpaperDef {
  id: WallpaperId;
  label: string;
  /** Rendered wallpaper artwork; when present it replaces the CSS scene */
  image?: string;
  /** Base layered gradient (bottom layer, also used for thumbnails) */
  base: string;
  /** Two parallax glow colors (CSS color values) */
  glowA: string;
  glowB: string;
  /** Settings pane section */
  group?: "scenes" | "macos";
}

export const WALLPAPERS: WallpaperDef[] = [
  {
    id: "dynamic",
    label: "Dynamic",
    base:
      "linear-gradient(165deg, color-mix(in srgb, var(--color-accent-600) 50%, #0b0e1a) 0%, #0e1122 48%, #060810 100%)",
    glowA: "color-mix(in srgb, var(--color-accent-500) 55%, transparent)",
    glowB: "rgb(122 90 220 / 0.35)",
  },
  {
    id: "sequoia",
    image: "/images/wallpapers/sequoia.jpg",
    label: "Sequoia Night",
    base:
      "linear-gradient(160deg, #3a3f9e 0%, #1c2060 42%, #0a0c26 100%)",
    glowA: "rgb(64 156 255 / 0.55)",
    glowB: "rgb(191 90 242 / 0.4)",
  },
  {
    id: "horizon",
    image: "/images/wallpapers/horizon.jpg",
    label: "Sunset Horizon",
    base:
      "linear-gradient(180deg, #1a0f2e 0%, #58163c 55%, #b0451e 100%)",
    glowA: "rgb(255 145 60 / 0.5)",
    glowB: "rgb(255 70 120 / 0.35)",
  },
  {
    id: "emerald",
    image: "/images/wallpapers/emerald.jpg",
    label: "Emerald Hills",
    base:
      "linear-gradient(180deg, #07231e 0%, #0d4d3c 58%, #041512 100%)",
    glowA: "rgb(52 199 120 / 0.45)",
    glowB: "rgb(90 200 250 / 0.3)",
  },
  {
    id: "rose",
    image: "/images/wallpapers/rose.jpg",
    label: "Rose Dusk",
    base:
      "linear-gradient(175deg, #2a0f33 0%, #6e1b4e 55%, #1d0a1f 100%)",
    glowA: "rgb(255 80 140 / 0.45)",
    glowB: "rgb(175 100 255 / 0.35)",
  },
  {
    id: "graphite-sky",
    image: "/images/wallpapers/graphite-sky.jpg",
    label: "Graphite",
    base:
      "linear-gradient(180deg, #2e3038 0%, #1a1b20 55%, #0a0a0d 100%)",
    glowA: "rgb(255 255 255 / 0.12)",
    glowB: "rgb(160 165 180 / 0.16)",
  },

  /* ---- Original macOS wallpapers, straight from Apple ---- */
  {
    id: "tahoe-beach-day",
    image: "/images/wallpapers/og/tahoe-beach-day.jpg",
    label: "Tahoe Beach Day",
    base: "linear-gradient(180deg, #cfe8f5 0%, #4fa8c9 55%, #0d3a52 100%)",
    glowA: "rgb(120 200 230 / 0.4)",
    glowB: "rgb(255 220 150 / 0.3)",
  },
  {
    id: "tahoe-light",
    image: "/images/wallpapers/og/tahoe-light.jpg",
    label: "Tahoe Light",
    base: "linear-gradient(180deg, #f2e9d8 0%, #d8b98a 55%, #8a5a34 100%)",
    glowA: "rgb(255 230 190 / 0.4)",
    glowB: "rgb(200 150 100 / 0.3)",
  },
  {
    id: "sequoia-sunrise",
    image: "/images/wallpapers/og/sequoia-sunrise.jpg",
    label: "Sequoia Sunrise",
    base: "linear-gradient(180deg, #ffd8a8 0%, #ff8a5c 55%, #7a2f3a 100%)",
    glowA: "rgb(255 170 100 / 0.45)",
    glowB: "rgb(255 90 110 / 0.3)",
  },
  {
    id: "sonoma-horizon",
    image: "/images/wallpapers/og/sonoma-horizon.jpg",
    label: "Sonoma Horizon",
    base: "linear-gradient(180deg, #ffd9a0 0%, #ff7a90 55%, #3a1e4a 100%)",
    glowA: "rgb(255 150 130 / 0.4)",
    glowB: "rgb(140 90 200 / 0.3)",
  },
  {
    id: "monterey-light",
    image: "/images/wallpapers/og/monterey-light.jpg",
    label: "Monterey Light",
    base: "linear-gradient(180deg, #dfe9f0 0%, #d94fc0 55%, #3a1f8a 100%)",
    glowA: "rgb(230 100 200 / 0.4)",
    glowB: "rgb(100 70 220 / 0.35)",
  },
  {
    id: "monterey-classic",
    image: "/images/wallpapers/og/monterey-classic.jpg",
    label: "Monterey",
    base: "linear-gradient(180deg, #2a4d8f 0%, #16305e 55%, #060d1e 100%)",
    glowA: "rgb(60 130 230 / 0.45)",
    glowB: "rgb(120 90 220 / 0.3)",
  },
  {
    id: "big-sur-day",
    image: "/images/wallpapers/og/big-sur-day.jpg",
    label: "Big Sur Day",
    base: "linear-gradient(180deg, #ff9d5c 0%, #e8543c 55%, #6e1f3a 100%)",
    glowA: "rgb(255 160 90 / 0.4)",
    glowB: "rgb(220 70 90 / 0.3)",
  },
  {
    id: "big-sur-classic",
    image: "/images/wallpapers/og/big-sur-classic.jpg",
    label: "Big Sur",
    base: "linear-gradient(180deg, #4a7fc9 0%, #274a8f 55%, #0a1530 100%)",
    glowA: "rgb(90 150 230 / 0.4)",
    glowB: "rgb(60 90 180 / 0.3)",
  },
  {
    id: "yosemite-classic",
    image: "/images/wallpapers/og/yosemite-classic.jpg",
    label: "Yosemite",
    base: "linear-gradient(180deg, #6ea8d8 0%, #2c5f9e 55%, #0a2040 100%)",
    glowA: "rgb(120 180 230 / 0.4)",
    glowB: "rgb(255 200 130 / 0.25)",
  },
  {
    id: "ventura",
    image: "/images/wallpapers/og/ventura.jpg",
    label: "Ventura",
    base: "linear-gradient(180deg, #ffb340 0%, #f07830 55%, #5a2410 100%)",
    glowA: "rgb(255 170 60 / 0.45)",
    glowB: "rgb(240 100 50 / 0.3)",
  },
  {
    id: "sonoma-light",
    image: "/images/wallpapers/og/sonoma-light.jpg",
    label: "Sonoma",
    base: "linear-gradient(160deg, #ff7a5c 0%, #8fd14f 60%, #3a7a1e 100%)",
    glowA: "rgb(160 220 90 / 0.4)",
    glowB: "rgb(255 130 100 / 0.3)",
  },
  {
    id: "catalina-day",
    image: "/images/wallpapers/og/catalina-day.jpg",
    label: "Catalina Day",
    base: "linear-gradient(180deg, #b9a7c9 0%, #4a5a80 55%, #131a2e 100%)",
    glowA: "rgb(200 170 220 / 0.35)",
    glowB: "rgb(90 110 160 / 0.3)",
  },
  {
    id: "mojave-day",
    image: "/images/wallpapers/og/mojave-day.jpg",
    label: "Mojave Day",
    base: "linear-gradient(180deg, #7ab3d9 0%, #d9a05c 55%, #6e3f22 100%)",
    glowA: "rgb(240 190 120 / 0.4)",
    glowB: "rgb(120 170 210 / 0.3)",
  },
  {
    id: "sierra",
    image: "/images/wallpapers/og/sierra.jpg",
    label: "Sierra",
    base: "linear-gradient(180deg, #24344e 0%, #c96a3e 55%, #1a1214 100%)",
    glowA: "rgb(255 140 80 / 0.4)",
    glowB: "rgb(90 120 170 / 0.3)",
  },
  {
    id: "tiger",
    image: "/images/wallpapers/og/tiger.jpg",
    label: "Tiger",
    base: "linear-gradient(160deg, #4a86d8 0%, #2456a8 55%, #0e2a5e 100%)",
    glowA: "rgb(110 170 240 / 0.4)",
    glowB: "rgb(60 110 200 / 0.3)",
  },
  {
    id: "aqua",
    image: "/images/wallpapers/og/aqua.jpg",
    label: "Aqua",
    base: "linear-gradient(160deg, #5a8ad2 0%, #3a62ac 55%, #1c3a74 100%)",
    glowA: "rgb(130 180 240 / 0.4)",
    glowB: "rgb(80 120 200 / 0.3)",
  },
];

/* Everything with original Apple artwork sits in the macOS section;
   the CSS scenes and Dynamic stay together. */
for (const w of WALLPAPERS) {
  w.group = w.image?.includes("/og/") ? "macos" : "scenes";
}

/* ---- System store: appearance, connectivity, in-OS browser ---- */

export type SettingsPane = "appearance" | "wallpaper" | "desktop" | "wifi" | "sounds" | "nightshift" | "about";

const TONE_KEY = "dios-tone";
const APPEARANCE_KEY = "dios-appearance";
const WALLPAPER_KEY = "dios-wallpaper";
const BRIGHTNESS_KEY = "dios-brightness";
const DOCK_SIZE_KEY = "dios-dock-size";
const MAGNIFY_KEY = "dios-dock-magnify";
const TRANSPARENCY_KEY = "dios-transparency";
const GRAIN_KEY = "dios-grain";
const SOUNDS_KEY = "dios-sounds";
const NIGHTSHIFT_KEY = "dios-nightshift";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: keep working in memory.
  }
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

interface SystemStore {
  tone: ToneId;
  /** Light chrome over dark apps, or full dark — the macOS appearance switch */
  appearance: "dark" | "light";
  wallpaper: WallpaperId;
  wifiOn: boolean;
  /** 0 (darkest) to 1 (full brightness) */
  brightness: number;
  /** Dock icon base size in px */
  dockSize: number;
  dockMagnify: boolean;
  /** Frosted-glass chrome; off = solid surfaces (also a performance boost) */
  transparency: boolean;
  grain: boolean;
  sounds: boolean;
  nightShift: number;
  setTone: (t: ToneId) => void;
  setAppearance: (a: "dark" | "light") => void;
  setWallpaper: (w: WallpaperId) => void;
  setWifi: (on: boolean) => void;
  setBrightness: (b: number) => void;
  setDockSize: (px: number) => void;
  setDockMagnify: (on: boolean) => void;
  setTransparency: (on: boolean) => void;
  setGrain: (on: boolean) => void;
  setSounds: (on: boolean) => void;
  setNightShift: (n: number) => void;
  hydrate: () => void;
}

export const useSystem = create<SystemStore>((set) => ({
  tone: "blue",
  appearance: "dark",
  wallpaper: "tahoe-beach-day",
  wifiOn: true,
  brightness: 1,
  dockSize: 48,
  dockMagnify: true,
  transparency: true,
  grain: true,
  sounds: false,
  nightShift: 0,

  setTone: (tone) => {
    writeStorage(TONE_KEY, tone);
    set({ tone });
  },
  setAppearance: (appearance) => {
    writeStorage(APPEARANCE_KEY, appearance);
    set({ appearance });
  },
  setWallpaper: (wallpaper) => {
    writeStorage(WALLPAPER_KEY, wallpaper);
    set({ wallpaper });
  },
  setWifi: (wifiOn) => set({ wifiOn }),
  setBrightness: (brightness) => {
    const clean = clampNum(brightness, 0.3, 1);
    writeStorage(BRIGHTNESS_KEY, String(clean));
    set({ brightness: clean });
  },
  setDockSize: (dockSize) => {
    const clean = clampNum(dockSize, 40, 64);
    writeStorage(DOCK_SIZE_KEY, String(clean));
    set({ dockSize: clean });
  },
  setDockMagnify: (dockMagnify) => {
    writeStorage(MAGNIFY_KEY, dockMagnify ? "1" : "0");
    set({ dockMagnify });
  },
  setTransparency: (transparency) => {
    writeStorage(TRANSPARENCY_KEY, transparency ? "1" : "0");
    set({ transparency });
  },
  setGrain: (grain) => {
    writeStorage(GRAIN_KEY, grain ? "1" : "0");
    set({ grain });
  },
  setSounds: (sounds) => {
    writeStorage(SOUNDS_KEY, sounds ? "1" : "0");
    set({ sounds });
  },
  setNightShift: (nightShift) => {
    const clean = clampNum(nightShift, 0, 1);
    writeStorage(NIGHTSHIFT_KEY, String(clean));
    set({ nightShift: clean });
  },
  /** Restore persisted appearance after mount (client only). */
  hydrate: () => {
    const tone = readStorage(TONE_KEY) as ToneId | null;
    const appearance = readStorage(APPEARANCE_KEY);
    const wallpaper = readStorage(WALLPAPER_KEY) as WallpaperId | null;
    const brightnessRaw = readStorage(BRIGHTNESS_KEY);
    const dockSizeRaw = readStorage(DOCK_SIZE_KEY);
    const magnify = readStorage(MAGNIFY_KEY);
    const transparency = readStorage(TRANSPARENCY_KEY);
    const grain = readStorage(GRAIN_KEY);
    const sounds = readStorage(SOUNDS_KEY);
    const nightShiftRaw = readStorage(NIGHTSHIFT_KEY);

    const brightness = brightnessRaw !== null ? Number(brightnessRaw) : NaN;
    const dockSize = dockSizeRaw !== null ? Number(dockSizeRaw) : NaN;
    const nightShift = nightShiftRaw !== null ? Number(nightShiftRaw) : NaN;

    set({
      ...(tone && TONES.some((t) => t.id === tone) ? { tone } : {}),
      ...(appearance === "light" || appearance === "dark" ? { appearance } : {}),
      ...(wallpaper && WALLPAPERS.some((w) => w.id === wallpaper) ? { wallpaper } : {}),
      ...(Number.isFinite(brightness) ? { brightness: clampNum(brightness, 0.3, 1) } : {}),
      ...(Number.isFinite(dockSize) ? { dockSize: clampNum(dockSize, 40, 64) } : {}),
      ...(magnify !== null ? { dockMagnify: magnify === "1" } : {}),
      ...(transparency !== null ? { transparency: transparency === "1" } : {}),
      ...(grain !== null ? { grain: grain === "1" } : {}),
      ...(sounds !== null ? { sounds: sounds === "1" } : {}),
      ...(Number.isFinite(nightShift) ? { nightShift: clampNum(nightShift, 0, 1) } : {}),
    });
  },
}));

/* ---- In-OS link routing ---- */

/** Domains that allow being embedded, verified against their response headers. */
const EMBEDDABLE_HOSTS = new Set([
  "www.diwakaryadav.com.np",
  "diwakaryadav.com.np",
  "project.diwakaryadav.com.np",
]);

export function isEmbeddable(url: string): boolean {
  try {
    return EMBEDDABLE_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Friendly window titles for the sites Diwakar links to. */
const HOST_TITLES: Record<string, string> = {
  "github.com": "GitHub",
  "www.linkedin.com": "LinkedIn",
  "x.com": "X",
  "www.instagram.com": "Instagram",
  "www.diwakaryadav.com.np": "Diwakar Yadav",
  "diwakaryadav.com.np": "Diwakar Yadav",
  "ai.diwakaryadav.com.np": "Nepal AI Gateway",
  "pryzmira.diwakaryadav.com.np": "Pryzmira",
  "project.diwakaryadav.com.np": "Police Exam Prep",
};

function linkTitle(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("diwakaryadav.com.np") && u.pathname.startsWith("/blog")) {
      return "Blog";
    }
    return HOST_TITLES[u.hostname] ?? u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Open any link inside the OS as its own independent desktop window. */
export function openLink(url: string, title?: string) {
  useWindows.getState().openLinkWin(url, title ?? linkTitle(url));
}

/** Open System Settings on a specific pane (per-window instance prop). */
export function openSettings(pane: SettingsPane) {
  useWindows.getState().openApp("settings", { pane });
}
