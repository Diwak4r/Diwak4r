import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

function findCachedChromiumExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.platform === "win32" && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "ms-playwright")
      : null,
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const entries = fs.readdirSync(dir).sort().reverse();
    for (const name of entries) {
      if (name.startsWith("chromium_headless_shell-")) {
        const exe =
          process.platform === "win32"
            ? path.join(dir, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe")
            : process.platform === "darwin"
              ? path.join(dir, name, "chrome-headless-shell-mac-arm64", "chrome-headless-shell")
              : path.join(dir, name, "chrome-headless-shell-linux", "chrome-headless-shell");
        if (fs.existsSync(exe)) return exe;
      }
      if (name.startsWith("chromium-")) {
        const exe =
          process.platform === "win32"
            ? path.join(dir, name, "chrome-win64", "chrome.exe")
            : path.join(dir, name, "chrome-linux", "chrome");
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

export async function launchChromium() {
  try {
    return await chromium.launch({ headless: true });
  } catch (err) {
    const cached = findCachedChromiumExecutable();
    if (cached) {
      return await chromium.launch({ headless: true, executablePath: cached });
    }
    for (const channel of ["chrome", "msedge"]) {
      try {
        return await chromium.launch({ headless: true, channel });
      } catch {
        // Try next channel.
      }
    }
    throw err;
  }
}
