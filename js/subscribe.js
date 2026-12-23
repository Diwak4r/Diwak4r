/* Subscribe panel for diwakaryadav.com.np.
   Opens by itself once per visit after a read, or on demand from the footer link.
   Posts to the subscribe Worker (worker/). Turnstile guards the form. */
(function () {
    "use strict";

    var ENDPOINT = "https://subscribe.diwakaryadav.com.np/subscribe";
    var SITEKEY = "0x4AAAAAAFywZ_VCouN43PnL";
    var TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    var STORE_KEY = "sub.v1";
    var DISMISS_DAYS = 21;
    var AUTO_DELAY_MS = 25000;
    var AUTO_SCROLL_RATIO = 0.5;
    var NO_AUTO_PATHS = ["/thank-you/", "/contact/", "/privacy/", "/404.html"];

    var script = document.currentScript;
    var panel = null;
    var opener = null;
    var autoDone = false;
    var resetTimer = null;

    function loadStyles() {
        if (!script) return;
        var link = document.createElement("link");
        link.rel = "stylesheet";
        // Same ?v= as this script, so a new release also refreshes the stylesheet.
        var version = script.src.indexOf("?") > -1 ? script.src.slice(script.src.indexOf("?")) : "";
        link.href = new URL("../css/subscribe.css", script.src).href.split("?")[0] + version;
        document.head.appendChild(link);
    }

    // Sends an analytics event only if the visitor accepted analytics (see consent.js).
    function track(name, params) {
        if (window.diwakarTrack) window.diwakarTrack(name, params);
    }

    function readState() {
        try { return JSON.parse(localStorage.getItem(STORE_KEY)) || null; } catch (e) { return null; }
    }

    function writeState(state) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify({ state: state, at: Date.now() })); } catch (e) { /* private mode: ask again next visit */ }
    }

    function mayAutoOpen() {
        var path = location.pathname;
        if (NO_AUTO_PATHS.some(function (p) { return path.indexOf(p) === 0 || path.endsWith(p); })) return false;
        var saved = readState();
        if (!saved) return true;
        if (saved.state === "subscribed") return false;
        return Date.now() - saved.at > DISMISS_DAYS * 86400000;
    }

    function el(tag, attrs, children) {
        var node = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) {
            if (k === "text") node.textContent = attrs[k];
            else node.setAttribute(k, attrs[k]);
        });
        (children || []).forEach(function (c) { node.appendChild(c); });
        return node;
    }

    function field(label, input) {
        return el("label", { class: "sub-field" }, [el("span", { text: label }), input]);
    }

    function close(remember) {
        if (!panel) return;
        clearTimeout(resetTimer);
        resetTimer = null;
        panel.remove();
        panel = null;
        document.removeEventListener("keydown", onKey);
        if (remember) writeState("dismissed");
        if (opener) { opener.focus(); opener = null; }
    }

    document.addEventListener("diwakar:banner-open", function (event) {
        if (event.detail && event.detail.who !== "subscribe") close(false);
    });

    function onKey(event) {
        if (event.key === "Escape") close(true);
    }

    function setStatus(node, message, kind) {
        node.textContent = message;
        node.setAttribute("data-kind", kind || "info");
    }

    function open(fromUser) {
        if (panel) {
            if (fromUser) panel.querySelector("input[name=name]").focus();
            return;
        }
        document.dispatchEvent(new CustomEvent("diwakar:banner-open", { detail: { who: "subscribe" } }));
        autoDone = true;

        var nameInput = el("input", { type: "text", name: "name", required: "", maxlength: "100", autocomplete: "name" });
        var emailInput = el("input", { type: "email", name: "email", required: "", maxlength: "254", autocomplete: "email", spellcheck: "false" });
        var trap = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off" });
        var check = el("div", { class: "sub-check" });
        var submit = el("button", { type: "submit", class: "sub-submit", text: "Notify me" });
        var status = el("p", { class: "sub-status", role: "status", "aria-live": "polite" });
        var later = el("button", { type: "button", class: "sub-later", text: "Not now" });
        var row = el("div", { class: "sub-row" }, [field("Name", nameInput), field("Email", emailInput), submit]);
        var foot = el("div", { class: "sub-foot" }, [
            el("div", { class: "sub-msg" }, [
                status,
                el("p", { class: "sub-note", text: "I store your name and email only. Every email has an unsubscribe link." }),
            ]),
            later,
        ]);
        var form = el("form", { novalidate: "" }, [row, el("div", { class: "sub-trap", "aria-hidden": "true" }, [trap]), check, foot]);

        panel = el("section", { class: "sub-panel", role: "dialog", "aria-labelledby": "sub-title" }, [
            el("div", { class: "sub-copy" }, [
                el("h2", { class: "sub-title", id: "sub-title", text: "New posts by email" }),
                el("p", { class: "sub-text", text: "I write about testing new AI models by building with them. Leave your name and email and I will write to you when a new post is up." }),
            ]),
            form,
        ]);
        document.body.appendChild(panel);
        document.addEventListener("keydown", onKey);
        track("subscribe_open", { source: location.pathname, trigger: fromUser ? "footer" : "auto" });
        if (fromUser) { opener = document.activeElement; nameInput.focus(); }
        later.addEventListener("click", function () { close(true); });

        var token = "";
        var widgetId = null;
        submit.disabled = true;
        setStatus(status, "Loading the human check.", "info");

        var initialWait = setTimeout(function () {
            if (panel && !token) {
                submit.disabled = false;
                setStatus(status, "Complete the human check or click Notify me to retry.", "info");
            }
        }, 5000);

        function renderTurnstile() {
            return loadTurnstile().then(function () {
                if (!panel) return;
                widgetId = window.turnstile.render(check, {
                    sitekey: SITEKEY,
                    theme: "auto",
                    appearance: "interaction-only", // stays invisible unless Cloudflare needs a click
                    callback: function (t) {
                        clearTimeout(initialWait);
                        clearTimeout(resetTimer);
                        token = t;
                        submit.disabled = false;
                        if (status.getAttribute("data-kind") !== "error") {
                            setStatus(status, "", "info");
                        }
                    },
                    "expired-callback": function () {
                        token = "";
                        resetCheck();
                    },
                    "error-callback": function () {
                        clearTimeout(initialWait);
                        clearTimeout(resetTimer);
                        token = "";
                        submit.disabled = false;
                        setStatus(status, "The human check failed. Click Notify me to try again.", "error");
                    },
                });
            }).catch(function () {
                clearTimeout(initialWait);
                submit.disabled = false;
                setStatus(status, "The human check could not load. Click Notify me to retry.", "error");
            });
        }

        renderTurnstile();

        [nameInput, emailInput].forEach(function (inp) {
            inp.addEventListener("input", function () {
                if (status.getAttribute("data-kind") === "error") {
                    setStatus(status, "", "info");
                }
            });
        });

        form.addEventListener("submit", function (event) {
            event.preventDefault();
            var name = nameInput.value.trim();
            var email = emailInput.value.trim();
            if (name.length < 1) { setStatus(status, "Please write your name.", "error"); nameInput.focus(); return; }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setStatus(status, "That email does not look right.", "error"); emailInput.focus(); return; }
            if (!token) {
                setStatus(status, "Completing the human check. Please wait or try again.", "error");
                if (widgetId === null) renderTurnstile();
                else resetCheck();
                return;
            }

            submit.disabled = true;
            setStatus(status, "Sending.", "info");
            var controller = typeof AbortController === "function" ? new AbortController() : null;
            var reqTimer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
            fetch(ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: name, email: email, website: trap.value, source: location.pathname, turnstile: token }),
                signal: controller ? controller.signal : undefined,
            }).then(function (res) {
                if (reqTimer) clearTimeout(reqTimer);
                if (res.ok) return showThanks(name);
                var message = res.status === 429
                    ? "Too many tries from this network. Please try again in an hour."
                    : "That did not go through. Please try again.";
                setStatus(status, message, "error");
                resetCheck();
            }).catch(function (err) {
                if (reqTimer) clearTimeout(reqTimer);
                var msg = err && err.name === "AbortError"
                    ? "Request timed out. Please try again."
                    : "No connection. Please try again.";
                setStatus(status, msg, "error");
                resetCheck();
            });
        });

        function resetCheck() {
            token = "";
            clearTimeout(resetTimer);
            try {
                if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId);
            } catch (e) { /* widget may not be resettable */ }
            resetTimer = setTimeout(function () {
                if (panel) submit.disabled = false;
            }, 1500);
        }

        function showThanks(name) {
            writeState("subscribed");
            track("newsletter_signup", { source: location.pathname });
            var done = el("button", { type: "button", class: "sub-later", text: "Close" });
            done.addEventListener("click", function () { close(false); });
            panel.setAttribute("data-state", "done");
            panel.replaceChildren(
                el("div", { class: "sub-copy" }, [
                    el("h2", { class: "sub-title", id: "sub-title", text: "Thank you, " + name + "." }),
                    el("p", { class: "sub-text", text: "I will write to you when a new post is up." }),
                ]),
                done
            );
            done.focus();
        }
    }

    var turnstilePromise = null;
    function loadTurnstile() {
        if (window.turnstile) return Promise.resolve();
        if (!turnstilePromise) {
            turnstilePromise = new Promise(function (resolve, reject) {
                var s = document.createElement("script");
                s.src = TURNSTILE_SRC;
                s.async = true;
                s.onload = resolve;
                s.onerror = function () { turnstilePromise = null; reject(new Error("turnstile")); };
                document.head.appendChild(s);
            });
        }
        return turnstilePromise;
    }

    function addFooterLink() {
        var box = document.querySelector(".footer .footer-meta") || document.querySelector(".footer .container");
        if (!box) return;
        var button = el("button", { type: "button", class: "sub-footer-link", text: "Get new posts by email" });
        button.addEventListener("click", function () { open(true); });
        box.appendChild(el("p", { class: "sub-footer-line" }, [button]));
    }

    window.diwakarSubscribe = {
        open: function () { open(true); },
        close: close,
    };

    function scheduleAuto() {
        if (!mayAutoOpen()) return;
        function fire() {
            if (autoDone || panel) return;
            if (document.hidden) { document.addEventListener("visibilitychange", fire, { once: true }); return; }
            // One question at a time: wait until the analytics choice is made.
            if (window.diwakarConsent && window.diwakarConsent.pending()) { document.addEventListener("diwakar:consent", fire, { once: true }); return; }
            var active = document.activeElement;
            if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
            cleanup();
            open(false);
        }
        function onScroll() {
            var scrollable = document.documentElement.scrollHeight - window.innerHeight;
            if (scrollable > 600 && window.scrollY / scrollable >= AUTO_SCROLL_RATIO) fire();
        }
        var timer = setTimeout(fire, AUTO_DELAY_MS);
        function cleanup() { clearTimeout(timer); window.removeEventListener("scroll", onScroll); }
        window.addEventListener("scroll", onScroll, { passive: true });
    }

    loadStyles();
    addFooterLink();
    scheduleAuto();
})();
