"use client";

import { useEffect, useRef, useState } from "react";
import {
  motion,
  useAnimate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { Trash, type IconWeight } from "@phosphor-icons/react";
import { APPS, type AppDef } from "@/lib/apps";
import { trashedItems, useFiles } from "@/lib/files";
import { useAppWinCount, useWindows } from "@/lib/store";
import { openLink, useSystem } from "@/lib/system";
import { GithubMark } from "./brand/BrandMarks";
import AppTile from "./AppTile";

interface QuickLink {
  id: string;
  label: string;
  url: string;
  icon: React.ComponentType<{ className?: string; weight?: IconWeight }>;
  tile: string;
}

/** Web shortcuts: the tools Diwakar actually works in, each in its own window. */
const QUICK_LINKS: QuickLink[] = [
  {
    id: "github",
    label: "GitHub",
    url: "https://github.com/Diwak4r",
    icon: GithubMark,
    tile: "linear-gradient(145deg, #3a3f47, #101215)",
  },
];

/** Pinned apps only; the rest live in Launchpad and Spotlight. */
const DOCK_APPS = APPS.filter((a) => a.dock).sort((a, b) => a.dock! - b.dock!);

const REACH = 150;

/** Dock size and magnification follow System Settings › Desktop & Dock. */
function useDockSizing() {
  const base = useSystem((s) => s.dockSize);
  const magnify = useSystem((s) => s.dockMagnify);
  return { base, peak: magnify ? Math.round(base * 1.8) : base };
}

/** macOS dock magnification: size follows the cursor with a smooth falloff. */
function useMagnify(mouseX: MotionValue<number>, ref: React.RefObject<HTMLElement | null>) {
  const { base, peak } = useDockSizing();
  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return Infinity;
    return val - bounds.x - bounds.width / 2;
  });
  const sizeRaw = useTransform(distance, [-REACH, 0, REACH], [base, peak, base]);
  return useSpring(sizeRaw, { mass: 0.1, stiffness: 220, damping: 16 });
}

/** Right-click menu on a dock icon: the app's windows, New Window, Close All. */
function DockAppMenu({ app, onClose }: { app: AppDef; onClose: () => void }) {
  const windows = useWindows((s) => s.wins);
  const newAppWindow = useWindows((s) => s.newAppWindow);
  const activate = useWindows((s) => s.activate);
  const closeAllOf = useWindows((s) => s.closeAllOf);
  const own = Object.values(windows).filter((w) => w.appId === app.id);

  useEffect(() => {
    const onDown = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // Defer so the opening right-click itself doesn't close it.
    const t = setTimeout(() => {
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("keydown", onKey);
    }, 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const item =
    "block w-full rounded-md px-2.5 py-1.5 text-left text-[13px] text-(--chrome-ink) transition-colors hover:bg-(--accent-btn) hover:text-(--accent-contrast)";

  return (
    <div
      className="bar-chrome absolute bottom-[calc(100%+14px)] left-1/2 z-50 w-52 -translate-x-1/2 rounded-lg border border-(--chrome-border) p-1 shadow-[0_18px_50px_rgba(0,0,0,0.42)]"
      role="menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {own.map((w, i) => (
        <button
          key={w.winId}
          role="menuitem"
          className={`${item} truncate`}
          onClick={() => {
            activate(w.winId);
            onClose();
          }}
        >
          {w.minimized ? "◇ " : ""}{w.title}
          {own.length > 1 ? ` — ${i + 1}` : ""}
        </button>
      ))}
      {own.length > 0 && <div className="mx-2 my-1 border-t border-(--chrome-divider)" aria-hidden />}
      <button
        role="menuitem"
        className={item}
        onClick={() => {
          newAppWindow(app.id);
          onClose();
        }}
      >
        New Window
      </button>
      {own.length > 0 && (
        <button
          role="menuitem"
          className={item}
          onClick={() => {
            closeAllOf(app.id);
            onClose();
          }}
        >
          Close All
        </button>
      )}
    </div>
  );
}

function DockItem({ app, mouseX }: { app: AppDef; mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const base = useSystem((s) => s.dockSize);
  const openApp = useWindows((s) => s.openApp);
  const windows = useWindows((s) => s.wins);
  const activate = useWindows((s) => s.activate);
  const ownWindows = Object.values(windows)
    .filter((w) => w.appId === app.id)
    .sort((a, b) => b.z - a.z);
  const topWindow = ownWindows[0];
  const isOpen = useAppWinCount(app.id) > 0;
  const size = useMagnify(mouseX, ref);
  const [scope, animate] = useAnimate();
  const [menuOpen, setMenuOpen] = useState(false);

  const launch = () => {
    // The classic launch bounce, only when the app isn't already running.
    if (!reduce && !isOpen && scope.current) {
      animate(scope.current, { y: [0, -26, 0, -12, 0] }, { duration: 0.65, ease: "easeOut" });
    }
    // Clicking a running app behaves like real macOS: restore/focus its most
    // recent window. This fixes minimized apps feeling "lost" in the Dock.
    if (topWindow) activate(topWindow.winId);
    else openApp(app.id);
  };

  return (
    <div className="relative">
      <motion.button
        ref={ref}
        onClick={launch}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen(true);
        }}
        style={reduce ? { width: base, height: base } : { width: size, height: size }}
        className="group relative aspect-square"
        aria-label={`${isOpen ? "Focus" : "Open"} ${app.name}`}
      >
        <span ref={scope} className="block h-full w-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]">
          <AppTile app={app} />
        </span>

        {/* Tooltip */}
        {!menuOpen && (
          <span className="dock-tip pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] text-(--chrome-ink) opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
            {app.name}
          </span>
        )}

        {/* Running indicator */}
        {isOpen && (
          <span
            className="absolute -bottom-[7px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-(--chrome-indicator)"
            aria-hidden
          />
        )}
      </motion.button>

      {menuOpen && <DockAppMenu app={app} onClose={() => setMenuOpen(false)} />}
    </div>
  );
}

/** A dock shortcut to an external site, opened as an independent window. */
function LinkItem({ link, mouseX }: { link: QuickLink; mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const base = useSystem((s) => s.dockSize);
  const size = useMagnify(mouseX, ref);
  const [scope, animate] = useAnimate();

  const launch = () => {
    if (!reduce && scope.current) {
      animate(scope.current, { y: [0, -26, 0, -12, 0] }, { duration: 0.65, ease: "easeOut" });
    }
    openLink(link.url, link.label);
  };

  return (
    <motion.button
      ref={ref}
      onClick={launch}
      style={reduce ? { width: base, height: base } : { width: size, height: size }}
      className="group relative aspect-square"
      aria-label={`Open ${link.label}`}
    >
      <span
        ref={scope}
        className="flex h-full w-full items-center justify-center rounded-[26%] drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
        style={{ background: link.tile }}
      >
        <link.icon weight="fill" className="h-[52%] w-[52%] text-white/90" />
      </span>

      <span className="dock-tip pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] text-(--chrome-ink) opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
        {link.label}
      </span>
    </motion.button>
  );
}

/** The Trash can. Opens the Trash window; fills up when it has items. */
function TrashItem({ mouseX }: { mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const base = useSystem((s) => s.dockSize);
  const openApp = useWindows((s) => s.openApp);
  const hasItems = trashedItems(useFiles((s) => s.items)).length > 0;
  const size = useMagnify(mouseX, ref);
  const [scope, animate] = useAnimate();

  const launch = () => {
    if (!reduce && scope.current) {
      animate(scope.current, { y: [0, -18, 0, -8, 0] }, { duration: 0.5, ease: "easeOut" });
    }
    openApp("trash");
  };

  return (
    <motion.button
      ref={ref}
      onClick={launch}
      style={reduce ? { width: base, height: base } : { width: size, height: size }}
      aria-label={hasItems ? "Trash, has items" : "Trash, empty"}
      className="group relative flex aspect-square items-center justify-center rounded-[26%] bg-(--chrome-surface) shadow-[0_8px_20px_rgba(0,0,0,0.28)]"
    >
      <span ref={scope} className="flex h-[55%] w-[55%] items-center justify-center">
        <Trash
          className={`h-full w-full ${hasItems ? "text-(--chrome-ink)" : "text-(--chrome-ink-muted)"}`}
          weight={hasItems ? "fill" : "duotone"}
        />
      </span>
      <span className="dock-tip pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] text-(--chrome-ink) opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
        Trash
      </span>
    </motion.button>
  );
}

/** Shrinks the whole dock uniformly to fit the viewport, like real macOS —
 *  never clips or scrolls, no matter how many icons are added. */
function useFitScale(navRef: React.RefObject<HTMLElement | null>, items: number) {
  const [scale, setScale] = useState(1);
  const dockSize = useSystem((s) => s.dockSize);

  useEffect(() => {
    const recompute = () => {
      const el = navRef.current;
      if (!el) return;
      const natural = el.scrollWidth;
      const available = window.innerWidth - 32;
      setScale(natural > available ? Math.max(0.5, available / natural) : 1);
    };
    recompute();
    window.addEventListener("resize", recompute);
    return () => window.removeEventListener("resize", recompute);
  }, [navRef, dockSize, items]);

  return scale;
}

export default function Dock() {
  const mouseX = useMotionValue<number>(Infinity);
  const navRef = useRef<HTMLElement>(null);
  // Like macOS: an unpinned app shows in the dock while it has windows, so a
  // minimized window always has a way back.
  const wins = useWindows((s) => s.wins);
  const running = APPS.filter(
    (a) => !a.dock && a.id !== "trash" && Object.values(wins).some((w) => w.appId === a.id)
  );
  const scale = useFitScale(navRef, running.length);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (mouseX.get() === Infinity) return;
      const el = navRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        mouseX.set(Infinity);
      }
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [mouseX]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center">
      <motion.nav
        ref={navRef}
        onMouseMove={(e) => mouseX.set(e.pageX)}
        onMouseLeave={() => mouseX.set(Infinity)}
        style={{ scale, transformOrigin: "bottom center" }}
        className="dock-chrome pointer-events-auto flex items-end gap-2.5 rounded-[26px] border border-(--chrome-border) px-3 pb-2 pt-2 shadow-[0_20px_50px_rgba(0,0,0,0.42)]"
        aria-label="Dock"
      >
        {[...DOCK_APPS, ...running].map((app) => (
          <DockItem key={app.id} app={app} mouseX={mouseX} />
        ))}
        <span className="mx-0.5 h-11 w-px self-end bg-(--chrome-border)" aria-hidden />
        {QUICK_LINKS.map((link) => (
          <LinkItem key={link.id} link={link} mouseX={mouseX} />
        ))}
        <span className="mx-0.5 h-11 w-px self-end bg-(--chrome-border)" aria-hidden />
        <TrashItem mouseX={mouseX} />
      </motion.nav>
    </div>
  );
}
