// Cross-platform Chromium discovery and Playwright launch helper.
// Works on Linux CI (bundled Playwright Chromium), macOS, and Windows without
// hardcoding user-specific paths or requiring system Chrome.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function playwrightCacheDirs() {
  const dirs = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== "0") {
    dirs.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  }
  const home = os.homedir();
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    dirs.push(path.join(localAppData, "ms-playwright"));
  } else if (process.platform === "darwin") {
    dirs.push(path.join(home, "Library", "Caches", "ms-playwright"));
  } else {
    dirs.push(path.join(home, ".cache", "ms-playwright"));
  }
  return dirs;
}

function findInPlaywrightCache() {
  for (const cacheDir of playwrightCacheDirs()) {
    if (!fs.existsSync(cacheDir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    } catch {
      continue;
    }
    for (const dir of entries) {
      const base = path.join(cacheDir, dir);
      const candidates =
        process.platform === "win32"
          ? [path.join(base, "chrome-win64", "chrome.exe"), path.join(base, "chrome-win", "chrome.exe")]
          : process.platform === "darwin"
            ? [
                path.join(base, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
                path.join(base, "chrome-mac", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
                path.join(base, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
              ]
            : [path.join(base, "chrome-linux64", "chrome"), path.join(base, "chrome-linux", "chrome")];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return null;
}

function systemChromeCandidates() {
  if (process.platform === "win32") {
    const pf = process.env.ProgramFiles || "C:\\Program Files";
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return [
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
    ];
  }
  if (process.platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ];
  }
  return [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ];
}

export async function findChromiumExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  try {
    const { chromium } = await import("playwright");
    const pwPath = chromium.executablePath();
    if (pwPath && fs.existsSync(pwPath)) return pwPath;
  } catch {}

  const cached = findInPlaywrightCache();
  if (cached) return cached;

  for (const sys of systemChromeCandidates()) {
    if (fs.existsSync(sys)) return sys;
  }
  return null;
}

export async function launchChromium(chromium, options = {}) {
  const base = { headless: true, ...options };
  const requested = process.env.PW_CHANNEL;

  const attempts = [];
  if (requested) {
    if (requested === "chromium") {
      attempts.push({ ...base });
    } else {
      attempts.push({ ...base, channel: requested });
      attempts.push({ ...base });
    }
  } else {
    attempts.push({ ...base });
    attempts.push({ ...base, channel: "chrome" });
    if (process.platform === "win32") {
      attempts.push({ ...base, channel: "msedge" });
    }
  }

  let lastErr;
  for (const opts of attempts) {
    try {
      return await chromium.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }

  const exe = await findChromiumExecutable();
  if (exe) {
    return chromium.launch({ ...base, executablePath: exe });
  }

  throw lastErr || new Error("No Chromium/Chrome executable found. Run `npx playwright install chromium`.");
}
