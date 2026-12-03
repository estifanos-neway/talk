"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
    onTalkTurnstile?: () => void;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTalkTurnstile";

/**
 * Cloudflare's bot check (listed in the privacy policy). Usually invisible; sometimes it asks for a tap. Hands its
 * token to the form; `resetKey` changing gets a fresh token after each try, since a token works once.
 */
export function Turnstile({ siteKey, onToken, resetKey, onAsk, onError }: { siteKey: string; onToken: (token: string) => void; resetKey: number; onAsk?: (asking: boolean) => void; onError?: (code: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const tokenFn = useRef(onToken);
  const askFn = useRef(onAsk);
  const errorFn = useRef(onError);
  useEffect(() => {
    tokenFn.current = onToken;
    askFn.current = onAsk;
    errorFn.current = onError;
  });

  useEffect(() => {
    const render = () => {
      if (!box.current || !window.turnstile || widget.current) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: siteKey,
        theme: "light",
        size: "flexible",
        appearance: "interaction-only",
        callback: (t: string) => {
          askFn.current?.(false);
          tokenFn.current(t);
        },
        // Cloudflare wasn't sure and shows its checkbox: the page can say why.
        "before-interactive-callback": () => askFn.current?.(true),
        "after-interactive-callback": () => askFn.current?.(false),
        "expired-callback": () => tokenFn.current(""),
        // The check couldn't run (blocked, offline, an old browser): say so instead of waiting for ever.
        "error-callback": (code: string) => {
          errorFn.current?.(String(code ?? ""));
          return true;
        },
        "refresh-expired": "auto",
      });
    };
    if (window.turnstile) render();
    else {
      window.onTalkTurnstile = render;
      if (!document.querySelector(`script[src="${SCRIPT}"]`)) {
        const s = document.createElement("script");
        s.src = SCRIPT;
        s.async = true;
        document.head.appendChild(s);
      }
    }
    return () => {
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey && widget.current) {
      tokenFn.current("");
      window.turnstile?.reset(widget.current);
    }
  }, [resetKey]);

  return <div ref={box} />;
}
