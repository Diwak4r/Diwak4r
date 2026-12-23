"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BatteryFull,
  Command,
  LinkedinLogo,
  MagnifyingGlass,
  Moon,
  SlidersHorizontal,
  Sun,
  WifiHigh,
  WifiSlash,
} from "@phosphor-icons/react";
import { APPS } from "@/lib/apps";
import { PRIVACY_URL, analyticsConfigured, requestConsentPanel } from "@/lib/consent";
import { useFiles } from "@/lib/files";
import { useFocusedWin, useWindows } from "@/lib/store";
import { openLink, openSettings, useSystem } from "@/lib/system";
import { socials } from "@/lib/content";
import { GithubMark, XMark } from "@/components/brand/BrandMarks";
import ControlCenter from "./ControlCenter";

function Clock() {
  const [now, setNow] = useState<string>("");

  useEffect(() => {
    const fmt = () => {
      const d = new Date();
      const day = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(d);
      const time = new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }).format(d);
      setNow(`${day}  ${time}`);
    };
    fmt();
    const t = setInterval(fmt, 1_000);
    return () => clearInterval(t);
  }, []);

  return (
    <span className="whitespace-pre text-[12.5px] tabular-nums opacity-85">
      {now}
    </span>
  );
}

const barIcons = {
  GitHub: GithubMark,
  LinkedIn: LinkedinLogo,
  X: XMark,
} as const;

interface DropdownItem {
  label: string;
  shortcut?: string;
  action: () => void;
  divider?: boolean;
  disabled?: boolean;
}

function DropdownMenu({
  items,
  onClose,
  align = "left",
  width = "w-56",
}: {
  items: DropdownItem[];
  onClose: () => void;
  align?: "left" | "right";
  width?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`bar-chrome absolute ${align === "left" ? "left-0" : "right-0"} top-8 z-50 ${width} origin-top-left rounded-lg border border-(--chrome-border) p-1 shadow-[0_18px_50px_rgba(0,0,0,0.42)]`}
      role="menu"
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            if (item.disabled) return;
            item.action();
            onClose();
          }}
          className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-[13px] text-(--chrome-ink) transition-colors hover:bg-(--accent-btn) hover:text-(--accent-contrast) disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-(--chrome-ink) ${
            item.divider ? "mt-1 border-t border-(--chrome-divider) pt-2" : ""
          }`}
        >
          <span className="truncate">{item.label}</span>
          {item.shortcut && (
            <span className="shrink-0 text-[11px] opacity-60">{item.shortcut}</span>
          )}
        </button>
      ))}
    </motion.div>
  );
}

/** The system menu behind the "logo": real actions, mac-style presentation. */
function SystemMenu({ onClose }: { onClose: () => void }) {
  const openApp = useWindows((s) => s.openApp);

  const items: DropdownItem[] = [
    { label: "About This Portfolio", action: () => openApp("about") },
    { label: "System Settings", action: () => openSettings("appearance") },
    { label: "Open Terminal", action: () => openApp("terminal") },
    {
      label: "Classic Portfolio Site",
      action: () => openLink("https://www.diwakaryadav.com.np/"),
      divider: true,
    },
    { label: "View Source on GitHub", action: () => openLink("https://github.com/Diwak4r") },
    { label: "Email Diwakar", action: () => openApp("contact") },
  ];

  return <DropdownMenu items={items} onClose={onClose} />;
}

type AppMenuKey = "File" | "Edit" | "View" | "Window" | "Help";

export default function MenuBar({ onSpotlight }: { onSpotlight: () => void }) {
  const openApp = useWindows((s) => s.openApp);
  const wins = useWindows((s) => s.wins);
  const close = useWindows((s) => s.close);
  const minimize = useWindows((s) => s.minimize);
  const toggleMax = useWindows((s) => s.toggleMax);
  const activate = useWindows((s) => s.activate);
  const focused = useFocusedWin();

  const createFile = useFiles((s) => s.create);

  const wifiOn = useSystem((s) => s.wifiOn);
  const appearance = useSystem((s) => s.appearance);
  const setAppearance = useSystem((s) => s.setAppearance);
  const grain = useSystem((s) => s.grain);
  const setGrain = useSystem((s) => s.setGrain);
  const transparency = useSystem((s) => s.transparency);
  const setTransparency = useSystem((s) => s.setTransparency);

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeAppMenu, setActiveAppMenu] = useState<AppMenuKey | null>(null);
  const [ccOpen, setCcOpen] = useState(false);
  const [battOpen, setBattOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const appMenusRef = useRef<HTMLElement>(null);
  const ccRef = useRef<HTMLDivElement>(null);
  const battRef = useRef<HTMLDivElement>(null);
  const calRef = useRef<HTMLDivElement>(null);

  const focusedId = focused?.kind === "app" ? focused.appId ?? null : null;
  const focusedName =
    focused?.kind === "link"
      ? focused.title
      : APPS.find((a) => a.id === focusedId)?.name ?? "Desktop";

  const anyOpen = menuOpen || activeAppMenu !== null || ccOpen || battOpen || calOpen;

  // Close every popover on outside click or Escape.
  useEffect(() => {
    if (!anyOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuOpen && !menuRef.current?.contains(t)) setMenuOpen(false);
      if (activeAppMenu && !appMenusRef.current?.contains(t)) setActiveAppMenu(null);
      if (ccOpen && !ccRef.current?.contains(t)) setCcOpen(false);
      if (battOpen && !battRef.current?.contains(t)) setBattOpen(false);
      if (calOpen && !calRef.current?.contains(t)) setCalOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
        setActiveAppMenu(null);
        setCcOpen(false);
        setBattOpen(false);
        setCalOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [anyOpen, menuOpen, activeAppMenu, ccOpen, battOpen, calOpen]);

  const openWinList = Object.values(wins).sort((a, b) => b.z - a.z);

  const menuItemsFor = (key: AppMenuKey): DropdownItem[] => {
    switch (key) {
      case "File":
        return [
          {
            label: "New Folder",
            action: () => {
              const id = createFile("folder", null);
              openApp("finder", { path: id });
            },
          },
          {
            label: "New Text File",
            action: () => {
              const id = createFile("file", null);
              openApp("code", { fileId: id });
            },
          },
          { label: "Open Finder", action: () => openApp("finder"), divider: true },
          { label: "Open Code Editor", action: () => openApp("code") },
          {
            label: "Close Window",
            shortcut: "⌘W",
            disabled: !focused,
            divider: true,
            action: () => focused && close(focused.winId),
          },
          {
            label: "Close All Windows",
            shortcut: "⌘Q",
            disabled: openWinList.length === 0,
            action: () => {
              for (const w of Object.values(useWindows.getState().wins)) {
                close(w.winId);
              }
            },
          },
        ];
      case "Edit":
        return [
          { label: "Spotlight Search", shortcut: "⌘K", action: onSpotlight },
          { label: "Open Notes", action: () => openApp("notes"), divider: true },
          { label: "Open Terminal", action: () => openApp("terminal") },
          {
            label: "Copy Portfolio URL",
            divider: true,
            action: () => {
              navigator.clipboard?.writeText(window.location.href).catch(() => {});
            },
          },
        ];
      case "View":
        return [
          {
            label: appearance === "dark" ? "Switch to Light Appearance" : "Switch to Dark Appearance",
            action: () => setAppearance(appearance === "dark" ? "light" : "dark"),
          },
          {
            label: grain ? "Hide Film Grain" : "Show Film Grain",
            action: () => setGrain(!grain),
          },
          {
            label: transparency ? "Reduce Transparency" : "Enable Transparency",
            action: () => setTransparency(!transparency),
          },
          { label: "Change Wallpaper…", divider: true, action: () => openSettings("wallpaper") },
          { label: "Open Photos", action: () => openApp("photos") },
          { label: "Open 3D Worlds", action: () => openApp("worlds") },
        ];
      case "Window":
        return [
          {
            label: "Minimize",
            shortcut: "⌘M",
            disabled: !focused,
            action: () => focused && minimize(focused.winId),
          },
          {
            label: focused?.maximized ? "Restore Size" : "Zoom",
            disabled: !focused,
            action: () => focused && toggleMax(focused.winId),
          },
          {
            label: "Close Window",
            shortcut: "⌘W",
            disabled: !focused,
            action: () => focused && close(focused.winId),
          },
          ...(openWinList.length > 0
            ? openWinList.map((w, idx) => ({
                label: `${w.minimized ? "◇ " : "● "}${w.title}`,
                divider: idx === 0,
                action: () => activate(w.winId),
              }))
            : [{ label: "No Open Windows", disabled: true, divider: true, action: () => {} }]),
        ];
      case "Help":
        return [
          { label: "About DiwakarOS", action: () => openApp("about") },
          {
            label: "Classic Portfolio Site",
            divider: true,
            action: () => openLink("https://www.diwakaryadav.com.np/"),
          },
          { label: "Journal / Blog", action: () => openApp("journal") },
          { label: "Contact Diwakar", action: () => openApp("contact") },
          { label: "Privacy Note", divider: true, action: () => openLink(PRIVACY_URL, "Privacy") },
          ...(analyticsConfigured
            ? [{ label: "Cookie Settings", action: () => requestConsentPanel() }]
            : []),
        ];
    }
  };

  // Top-bar titles follow --menubar-ink (white over transparent wallpaper, dark on solid light);
  // dropdown popovers inside .bar-chrome follow --chrome-ink automatically.
  const barInk = { color: "var(--menubar-ink)" } as const;

  return (
    <header className="menubar-clear absolute inset-x-0 top-0 z-50 flex h-7 items-center gap-0.5 px-2">
      <div ref={menuRef} className="relative flex items-center">
        <button
          onClick={() => {
            setActiveAppMenu(null);
            setMenuOpen((v) => !v);
          }}
          aria-label="System menu"
          aria-expanded={menuOpen}
          className={`menubar-btn rounded px-2 py-0.5 transition-colors ${
            menuOpen ? "bg-white/15" : "hover:bg-white/10"
          }`}
          style={barInk}
        >
          <Command size={14} weight="bold" />
        </button>
        <AnimatePresence>
          {menuOpen && <SystemMenu onClose={() => setMenuOpen(false)} />}
        </AnimatePresence>
      </div>

      <span className="px-2 text-[13px] font-semibold tracking-tight" style={barInk}>
        {focusedName}
      </span>

      {/* Real macOS menu bar with working dropdowns */}
      <nav ref={appMenusRef} className="hidden items-center gap-0.5 md:flex" aria-label="Menus">
        {(["File", "Edit", "View", "Window", "Help"] as const).map((menu) => {
          const open = activeAppMenu === menu;
          return (
            <div key={menu} className="relative flex items-center">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setActiveAppMenu((cur) => (cur === menu ? null : menu));
                }}
                onMouseEnter={() => {
                  if (activeAppMenu && activeAppMenu !== menu) setActiveAppMenu(menu);
                }}
                aria-expanded={open}
                aria-haspopup="menu"
                className={`menubar-btn rounded px-2 py-0.5 text-[13px] transition-colors ${
                  open ? "bg-white/18" : "hover:bg-white/10"
                }`}
                style={barInk}
              >
                {menu}
              </button>
              <AnimatePresence>
                {open && (
                  <DropdownMenu
                    items={menuItemsFor(menu)}
                    onClose={() => setActiveAppMenu(null)}
                    width={menu === "Window" ? "w-60" : "w-56"}
                  />
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2.5">
        {socials
          .filter((s) => s.label in barIcons)
          .map((s) => {
            const Icon = barIcons[s.label as keyof typeof barIcons];
            return (
              <button
                key={s.label}
                onClick={() => openLink(s.href)}
                aria-label={s.label}
                className="menubar-btn opacity-80 transition-opacity hover:opacity-100"
                style={barInk}
              >
                <Icon className="h-[15px] w-[15px]" />
              </button>
            );
          })}
        <span className="mx-0.5 h-3.5 w-px bg-current opacity-20" style={barInk} aria-hidden />
        <button
          onClick={onSpotlight}
          aria-label="Spotlight search"
          className="menubar-btn opacity-85 transition-opacity hover:opacity-100"
          style={barInk}
        >
          <MagnifyingGlass size={15} weight="bold" />
        </button>
        {wifiOn ? (
          <span className="menubar-btn opacity-85" style={barInk} aria-hidden>
            <WifiHigh size={16} weight="bold" />
          </span>
        ) : (
          <span className="menubar-btn opacity-85" style={barInk} aria-hidden>
            <WifiSlash size={16} weight="bold" />
          </span>
        )}
        {/* Appearance toggle: light/dark, right after Wi-Fi like on macOS. */}
        <button
          onClick={() => setAppearance(appearance === "dark" ? "light" : "dark")}
          aria-label={appearance === "dark" ? "Switch to light appearance" : "Switch to dark appearance"}
          className="menubar-btn rounded px-1 py-0.5 opacity-85 transition hover:bg-white/10 hover:opacity-100"
          style={barInk}
        >
          {appearance === "dark" ? <Moon size={15} weight="fill" /> : <Sun size={15} weight="fill" />}
        </button>
        <div ref={ccRef} className="relative flex items-center">
          <button
            onClick={() => setCcOpen((v) => !v)}
            aria-label="Control Center"
            aria-expanded={ccOpen}
            className={`menubar-btn rounded px-1 py-0.5 opacity-85 transition hover:opacity-100 ${
              ccOpen ? "bg-white/15" : "hover:bg-white/10"
            }`}
            style={barInk}
          >
            <SlidersHorizontal size={15} weight="bold" />
          </button>
          <AnimatePresence>
            {ccOpen && <ControlCenter onClose={() => setCcOpen(false)} />}
          </AnimatePresence>
        </div>

        {/* Battery: click opens a live battery panel (real level + charging state). */}
        <div ref={battRef} className="relative flex items-center">
          <button
            onClick={() => setBattOpen((v) => !v)}
            aria-label="Battery status"
            aria-expanded={battOpen}
            className={`menubar-btn rounded px-1 py-0.5 opacity-85 transition hover:opacity-100 ${
              battOpen ? "bg-white/15" : "hover:bg-white/10"
            }`}
            style={barInk}
          >
            <BatteryFull size={20} aria-hidden />
          </button>
          <AnimatePresence>{battOpen && <BatteryPanel />}</AnimatePresence>
        </div>

        {/* Clock: click opens the macOS calendar popup. */}
        <div ref={calRef} className="relative flex items-center">
          <button
            onClick={() => setCalOpen((v) => !v)}
            aria-label="Date and time"
            aria-expanded={calOpen}
            className={`menubar-btn rounded px-1 py-0.5 transition-colors ${calOpen ? "bg-white/15" : "hover:bg-white/10"}`}
            style={barInk}
          >
            <Clock />
          </button>
          <AnimatePresence>{calOpen && <CalendarPopup />}</AnimatePresence>
        </div>
      </div>
    </header>
  );
}

/** Live battery panel: reads the Battery Status API, falls back gracefully. */
function BatteryPanel() {
  const [info, setInfo] = useState<{ level: number; charging: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener?: any; removeEventListener?: any }> };
    if (!nav.getBattery) { setInfo({ level: 0.86, charging: false }); return; }
    nav.getBattery().then((b) => {
      if (!alive) return;
      const update = () => setInfo({ level: b.level, charging: b.charging });
      update();
      b.addEventListener?.("levelchange", update);
      b.addEventListener?.("chargingchange", update);
    }).catch(() => setInfo({ level: 0.86, charging: false }));
    return () => { alive = false; };
  }, []);

  const pct = info ? Math.round(info.level * 100) : 86;
  const charging = info?.charging ?? false;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className="bar-chrome absolute right-0 top-8 z-50 w-56 origin-top-right rounded-lg border border-(--chrome-border) p-3 shadow-[0_18px_50px_rgba(0,0,0,0.42)]"
      role="menu"
    >
      <div className="flex items-center gap-3">
        <div className="relative h-4 w-8 rounded-[4px] border-2 border-(--chrome-ink-muted) p-[2px]">
          <div className={`h-full rounded-[2px] ${charging ? "bg-green-500" : pct < 25 ? "bg-red-500" : "bg-(--chrome-ink)"}`} style={{ width: `${pct}%` }} />
          <div className="absolute -right-[5px] top-1/2 h-2 w-[3px] -translate-y-1/2 rounded-r-sm bg-(--chrome-ink-muted)" />
        </div>
        <div className="text-[13px]">
          <p className="font-semibold text-(--chrome-ink)">{pct}%</p>
          <p className="text-[11px] text-(--chrome-ink-muted)">{charging ? "Charging" : "On battery"}</p>
        </div>
      </div>
      <div className="mt-2.5 border-t border-(--chrome-divider) pt-2.5 text-[11px] text-(--chrome-ink-subtle)">
        Power source: {charging ? "Adapter" : "Battery"}
      </div>
    </motion.div>
  );
}

/** macOS-style calendar popup on the clock. */
function CalendarPopup() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const year = now?.getFullYear() ?? 0;
  const month = now?.getMonth() ?? 0;
  const today = now?.getDate() ?? 0;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const WEEKDAYS = ["S","M","T","W","T","F","S"];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className="bar-chrome absolute right-0 top-8 z-50 w-64 origin-top-right rounded-lg border border-(--chrome-border) p-3 shadow-[0_18px_50px_rgba(0,0,0,0.42)]"
      role="menu"
    >
      <p className="mb-2 text-center text-[14px] font-semibold text-(--chrome-ink)">
        {now ? now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : ""}
      </p>
      <div className="mb-1 flex items-center justify-between text-[11px] text-(--chrome-ink-muted)">
        <span>{MONTHS[month]} {year}</span>
      </div>
      <div className="grid grid-cols-7 text-center text-[9px] font-semibold uppercase text-(--chrome-ink-subtle)">
        {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-[3px] text-center">
        {cells.map((d, i) => {
          const isToday = d === today;
          return (
            <span key={i} className="flex justify-center">
              <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] tabular-nums ${
                isToday ? "bg-(--accent-btn) font-semibold text-(--accent-contrast)" : d ? "text-(--chrome-ink)" : ""
              }`}>
                {d ?? ""}
              </span>
            </span>
          );
        })}
      </div>
    </motion.div>
  );
}
