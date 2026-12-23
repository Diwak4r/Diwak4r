"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/consent";
import {
  EMAIL_RE,
  TURNSTILE_SITEKEY,
  loadTurnstile,
  markSaved,
  postSubscribe,
} from "@/lib/subscribe";

const fieldRow = "flex items-center gap-3 py-2.5";
const fieldLabel = "w-16 shrink-0 text-[13px] text-white/55";
const fieldInput =
  "min-w-0 flex-1 bg-transparent text-[13.5px] text-white/90 outline-none placeholder:text-white/30";
const NOTE = "I store your name and email only. Every email has an unsubscribe link.";

/** Mail-compose style window, built on the same rows as the Contact app.
 *  Posts to the subscribe Worker; Turnstile runs before the button unlocks. */
export default function NewsletterApp() {
  const checkRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [checkState, setCheckState] = useState<"loading" | "ready" | "error" | "expired">("loading");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "Loading the human check.", error: false });
  const [doneName, setDoneName] = useState<string | null>(null);

  const mountWidget = (aliveRef: { current: boolean }) => {
    setCheckState("loading");
    setToken("");
    setStatus({ text: "Loading the human check.", error: false });
    loadTurnstile()
      .then(() => {
        if (!aliveRef.current || !checkRef.current || !window.turnstile) return;
        if (widgetId.current) {
          try {
            window.turnstile.remove(widgetId.current);
          } catch {}
          widgetId.current = null;
        }
        widgetId.current = window.turnstile.render(checkRef.current, {
          sitekey: TURNSTILE_SITEKEY,
          theme: "dark",
          callback: (t) => {
            setToken(t);
            setCheckState("ready");
            setStatus((prev) => (prev.error ? prev : { text: "", error: false }));
          },
          "expired-callback": () => {
            setToken("");
            setCheckState("expired");
            setStatus({ text: "The human check expired. Click Retry check.", error: true });
          },
          "error-callback": () => {
            setToken("");
            setCheckState("error");
            setStatus({ text: "The human check failed. Click Retry check to try again.", error: true });
          },
        });
      })
      .catch(() => {
        if (aliveRef.current) {
          setCheckState("error");
          setStatus({ text: "The human check could not load. Click Retry check.", error: true });
        }
      });
  };

  useEffect(() => {
    track("subscribe_open", { source: "os" });
    const alive = { current: true };
    mountWidget(alive);
    return () => {
      alive.current = false;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
    };
  }, []);

  // Avoid trapping the user in "loading" if Turnstile stalls silently.
  useEffect(() => {
    if (checkState !== "loading" || token) return;
    const t = window.setTimeout(() => {
      setCheckState("error");
      setStatus({ text: "The human check timed out. Click Retry check.", error: true });
    }, 12_000);
    return () => window.clearTimeout(t);
  }, [checkState, token]);

  const retryCheck = () => {
    setToken("");
    setCheckState("loading");
    setStatus({ text: "Refreshing the human check.", error: false });
    if (widgetId.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetId.current);
        return;
      } catch {
        // Fall through to full remount.
      }
    }
    mountWidget({ current: true });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      return setStatus({ text: "Please write your name (at least 2 characters).", error: true });
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      return setStatus({ text: "That email does not look right.", error: true });
    }
    if (!token) {
      retryCheck();
      return;
    }

    setBusy(true);
    setStatus({ text: "Sending.", error: false });
    const result = await postSubscribe({
      name: cleanName,
      email: cleanEmail,
      website: trap,
      source: "os",
      turnstile: token,
    });

    if (result === "ok") {
      markSaved("subscribed");
      track("newsletter_signup", { source: "os" });
      setDoneName(cleanName);
      return;
    }
    setStatus({
      text:
        result === "rate_limited"
          ? "Too many tries from this network. Please try again in an hour."
          : "That did not go through. Please try again.",
      error: true,
    });
    setToken("");
    setCheckState("loading");
    if (widgetId.current) {
      try {
        window.turnstile?.reset(widgetId.current);
      } catch {
        setCheckState("error");
      }
    } else {
      setCheckState("error");
    }
    setBusy(false);
  };

  if (doneName) {
    return (
      <div role="status" className="flex min-h-full flex-col justify-center px-8 py-10">
        <p className="text-[17px] font-semibold text-white/90">Thank you, {doneName}.</p>
        <p className="mt-2 text-[13px] leading-5 text-white/55">I will write to you when a new post is up.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-full flex-col">
      <div className="px-5 pb-3 pt-4">
        <h2 className="text-[15px] font-semibold text-white/90">New posts by email</h2>
        <p className="mt-1.5 text-[13px] leading-5 text-white/55">
          I write about testing new AI models by building with them. Leave your name and email and I will write
          to you when a new post is up.
        </p>
      </div>

      <div className="divide-y divide-white/[0.07] border-y border-white/[0.07] px-5">
        <div className={fieldRow}>
          <label htmlFor="newsletter-name" className={fieldLabel}>
            Name
          </label>
          <input
            id="newsletter-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (status.error) setStatus({ text: "", error: false });
            }}
            minLength={2}
            maxLength={100}
            autoComplete="name"
            className={fieldInput}
          />
        </div>
        <div className={fieldRow}>
          <label htmlFor="newsletter-email" className={fieldLabel}>
            Email
          </label>
          <input
            id="newsletter-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status.error) setStatus({ text: "", error: false });
            }}
            maxLength={254}
            autoComplete="email"
            spellCheck={false}
            className={fieldInput}
          />
        </div>
      </div>

      <input
        type="text"
        value={trap}
        onChange={(e) => setTrap(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      />

      <div ref={checkRef} className="px-5 pt-4" />

      <div className="mt-auto flex items-center gap-3 border-t border-white/[0.07] px-5 py-3">
        <p
          role="status"
          aria-live="polite"
          className={`min-w-0 flex-1 text-[12px] leading-4 ${status.error ? "text-red-300" : "text-white/55"}`}
        >
          {status.text || NOTE}
        </p>
        {(checkState === "error" || checkState === "expired") && (
          <button
            type="button"
            onClick={retryCheck}
            className="shrink-0 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] font-medium text-white/85 transition hover:bg-white/[0.12]"
          >
            Retry check
          </button>
        )}
        <button
          type="submit"
          disabled={busy || (checkState === "loading" && !token)}
          className="shrink-0 rounded-lg bg-(--accent-btn) px-4 py-2 text-[13px] font-semibold text-(--accent-contrast) transition hover:brightness-110 disabled:opacity-50"
        >
          Subscribe
        </button>
      </div>
    </form>
  );
}
