"use client";

import { useState, type FormEvent } from "react";
import { Lock, MailCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface SubscribeGateProps {
  isMobile: boolean;
  newsCount?: number;
  jobCount?: number;
}

type GateState = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; email: string } | { kind: "error"; message: string };

/** Placeholder rows behind the blur. Purely decorative: no real content reaches the page before subscribing. */
function BlurredPreview() {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none space-y-5 px-8 pt-8 blur-[6px] opacity-60">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="space-y-2">
          <div className="h-2.5 w-24 rounded bg-[#0A7CFF]/40" />
          <div className="h-4 rounded bg-muted-foreground/30" style={{ width: `${70 + ((index * 13) % 25)}%` }} />
          <div className="h-3 w-full rounded bg-muted-foreground/15" />
          <div className="h-3 rounded bg-muted-foreground/15" style={{ width: `${55 + ((index * 17) % 35)}%` }} />
        </div>
      ))}
    </div>
  );
}

export function SubscribeGate({ isMobile, newsCount, jobCount }: SubscribeGateProps) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<GateState>({ kind: "idle" });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.kind === "sending") return;
    setState({ kind: "sending" });
    try {
      const response = await fetch("/api/ai-daily/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setState({ kind: "error", message: data.error ?? "Something went wrong. Try again." });
        return;
      }
      setState({ kind: "sent", email: email.trim() });
    } catch {
      setState({ kind: "error", message: "Couldn't reach the server. Check your connection." });
    }
  };

  const counts =
    newsCount !== undefined && jobCount !== undefined
      ? `This edition: ${newsCount} ${newsCount === 1 ? "story" : "stories"} and ${jobCount} ${jobCount === 1 ? "job" : "jobs"}.`
      : null;

  return (
    <div className="relative h-full min-h-[460px] overflow-hidden">
      <BlurredPreview />
      <div className="absolute inset-0 flex items-start justify-center px-4 pt-12 sm:items-center sm:pt-0">
        <div
          className={cn(
            "w-full max-w-[400px] rounded-2xl border border-muted-foreground/20 bg-background/95 p-6 shadow-xl backdrop-blur",
            isMobile && "p-5"
          )}
        >
          {state.kind === "sent" ? (
            <div className="text-center">
              <MailCheck className="mx-auto mb-3 text-[#0A7CFF]" size={36} />
              <h2 className="mb-2 text-lg font-semibold">Check your inbox</h2>
              <p className="text-sm text-muted-foreground">
                We sent a link to <span className="font-medium text-foreground">{state.email}</span>. Open it in this
                browser to unlock AI Daily. It can take a minute, and may land in Promotions or Spam.
              </p>
              <button
                type="button"
                onClick={() => setState({ kind: "idle" })}
                className="mt-4 text-sm text-[#0A7CFF] can-hover:hover:underline"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A7CFF] text-white">
                <Lock size={18} />
              </div>
              <h2 className="mb-1 text-lg font-semibold">Subscribe to read AI Daily</h2>
              <p className="mb-4 text-sm text-muted-foreground">
                New AI models and tools, tech news and fresh IT job openings, with a new edition every 3 days. Free. {counts}
              </p>
              <form onSubmit={handleSubmit} className="flex flex-col gap-2">
                <label htmlFor="ai-daily-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="ai-daily-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-muted-foreground/20 bg-[#E8E8E7] px-3 py-2 text-base placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#0A7CFF] dark:bg-[#353533] desktop:text-sm"
                />
                <button
                  type="submit"
                  disabled={state.kind === "sending"}
                  className="rounded-lg bg-[#0A7CFF] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60 can-hover:hover:bg-[#0069E0]"
                >
                  {state.kind === "sending" ? "Sending…" : "Subscribe"}
                </button>
              </form>
              {state.kind === "error" && (
                <p role="alert" className="mt-2 text-sm text-red-500">
                  {state.message}
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                Already subscribed? Enter your email to unlock this device. No spam: we only email you to confirm.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
