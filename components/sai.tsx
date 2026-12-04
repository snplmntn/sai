"use client";

import { Chat, useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
  type ChatOnToolCallCallback,
} from "ai";
import { ArrowUp, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { scrollToTarget } from "@/lib/scroll";
import { play } from "@/lib/sfx";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { LINKS, SECTIONS, type SectionId } from "@/lib/portfolio";
import { sectionLabel, TARGET_LABELS, type SaiMessage, type SaiMode } from "@/lib/sai-tools";

const PHONE = "(max-width: 639px)";
// A runaway model could otherwise keep calling tools and re-sending forever.
const MAX_TOOL_STEPS = 8;

// One-time nudges: the first time a visitor reaches these sections, a bubble above the pill offers
// the section's best question. At most one per section per visit.
const NUDGES: Partial<Record<SectionId, { label: string; ask: string }>> = {
  agents: { label: "Ask me what the MCP server can do", ask: "What can the MCP server do?" },
  projects: { label: "Ask me how Uxie won in 6 hours", ask: "How was Uxie built in 6 hours?" },
};
const NUDGE_DELAY_MS = 1200;
const NUDGE_SHOW_MS = 6000;

const SUGGESTIONS: Record<SectionId, string[]> = {
  top: ["What has Sean shipped?", "Get his résumé"],
  agents: ["What can the MCP server do?", "How does Autopilot check its posts?"],
  experience: ["What runs Kalinga Spa?", "What did he build at Nummeals?"],
  projects: ["How was Uxie built in 6 hours?", "Show me his hackathon wins"],
  recognition: ["What did Uxie win?", "What has Sean shipped?"],
  skills: ["Has he shipped Go in production?", "Get his résumé"],
  about: ["Where does he study?", "Get his résumé"],
  contact: ["Book a call with Sean", "Draft an email to Sean"],
};

// ---------- client tools ----------

type SaiToolCall = Parameters<ChatOnToolCallCallback<SaiMessage>>[0]["toolCall"];
type ToolOutcome = { ok: true; output: string } | { ok: false; error: string };

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;


// Flash once the scroll has landed, so the visitor sees the whole 1.6s.
function flash(el: Element, arrived: Promise<void>): void {
  // The theme's rosso, read now so the ring matches the theme the visitor is looking at.
  const rosso = getComputedStyle(document.documentElement).getPropertyValue("--color-rosso").trim();
  const ring = { outline: `2px solid ${rosso}`, outlineOffset: "6px" };
  const clear = { outline: `2px solid color-mix(in srgb, ${rosso} 0%, transparent)`, outlineOffset: "12px" };
  const reduced = prefersReducedMotion();
  void arrived.then(() => {
    play("ping");
    el.animate(
      reduced ? [ring, ring] : [clear, { ...ring, offset: 0.15 }, { ...ring, offset: 0.8 }, clear],
      { duration: 1600, easing: "ease-out" },
    );
  });
}

function runTool(call: Exclude<SaiToolCall, { dynamic: true }>): ToolOutcome {
  switch (call.toolName) {
    case "showSection": {
      const el = document.getElementById(call.input.section);
      if (!el) return { ok: false, error: `There is no "${call.input.section}" section on the page.` };
      void scrollToTarget(el);
      return { ok: true, output: `Scrolled to ${sectionLabel(call.input.section)}.` };
    }
    case "highlight": {
      const el = document.querySelector(`[data-sai-target="${CSS.escape(call.input.target)}"]`);
      if (!el) return { ok: false, error: `"${call.input.target}" is not on the page.` };
      flash(el, scrollToTarget(el, { block: "center" }));
      return { ok: true, output: `Highlighted ${TARGET_LABELS[call.input.target] ?? call.input.target}.` };
    }
    case "downloadResume": {
      const a = document.createElement("a");
      a.href = LINKS.resume;
      a.download = LINKS.resumeFileName;
      a.click();
      return { ok: true, output: "Started the résumé download." };
    }
    case "bookCall": {
      const tab = window.open(LINKS.calendly, "_blank");
      if (!tab) {
        return { ok: true, output: "The browser blocked the new tab. The visitor has a booking link in the chat." };
      }
      tab.opener = null;
      return { ok: true, output: "Opened Sean's booking page in a new tab." };
    }
    case "draftEmail":
      return { ok: true, output: "Showed the visitor the draft with an Open in your email app button. Nothing was sent." };
  }
}

const PAGE_TOOLS = new Set(["showSection", "highlight"]);

function turnMode(messages: SaiMessage[]): SaiMode {
  const lastUser = messages.findLast((m) => m.role === "user");
  return lastUser?.metadata?.mode ?? "chat";
}

// onPageAction runs before a tool moves the page; the phone sheet uses it to get out of the way.
function createSaiChat(onPageAction: () => void): Chat<SaiMessage> {
  const chat: Chat<SaiMessage> = new Chat<SaiMessage>({
    transport: new DefaultChatTransport<SaiMessage>({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ id, messages, trigger, messageId }) => ({
        body: { id, messages, trigger, messageId, mode: turnMode(messages) },
      }),
    }),
    sendAutomaticallyWhen: ({ messages }) => {
      const last = messages.at(-1);
      const steps = last?.parts.filter((p) => p.type === "step-start").length ?? 0;
      return steps < MAX_TOOL_STEPS && lastAssistantMessageIsCompleteWithToolCalls({ messages });
    },
    // a chime when SAI has finished answering, not between its tool steps
    onFinish: ({ message, isError, isAbort }) => {
      if (!isError && !isAbort && message.parts.at(-1)?.type === "text") play("chime");
    },
    onToolCall: ({ toolCall }) => {
      if (toolCall.dynamic) return;
      if (PAGE_TOOLS.has(toolCall.toolName)) onPageAction();
      const outcome = runTool(toolCall);
      const base = { tool: toolCall.toolName, toolCallId: toolCall.toolCallId };
      // Not awaited: onToolCall runs inside the chat's job queue, and awaiting would deadlock it.
      void chat.addToolOutput(
        outcome.ok ? { ...base, output: outcome.output } : { ...base, state: "output-error", errorText: outcome.error },
      );
    },
  });
  return chat;
}

// ---------- scroll-aware suggestions ----------

function useSectionInView(): SectionId {
  const [current, setCurrent] = useState<SectionId>("top");
  useEffect(() => {
    const ids = new Set<string>(SECTIONS.map((s) => s.id));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && ids.has(entry.target.id)) setCurrent(entry.target.id as SectionId);
        }
      },
      // A thin band across the middle of the viewport: the section crossing it is "in view".
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);
  return current;
}

// ---------- transcript ----------

const markdown: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  h1: ({ children }) => <Label className="mb-2 mt-1 block">{children}</Label>,
  h2: ({ children }) => <Label className="mb-2 mt-1 block">{children}</Label>,
  h3: ({ children }) => <Label className="mb-2 mt-1 block">{children}</Label>,
  a: ({ href, children }) => (
    <a
      href={href}
      className="underline decoration-line underline-offset-2 hover:decoration-ink"
      {...(href?.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {children}
    </a>
  ),
};

function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-xs uppercase tracking-wider text-mute ${className}`}>{children}</span>;
}

function StatusLine({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <p className={`font-mono text-xs ${error ? "text-rosso" : "text-mute"}`}>
      {error ? "× " : "→ "}
      {children}
    </p>
  );
}

type Part = SaiMessage["parts"][number];

function ToolPart({ part }: { part: Part }) {
  switch (part.type) {
    case "tool-showSection":
    case "tool-highlight":
    case "tool-downloadResume":
    case "tool-bookCall": {
      if (part.state === "output-error") return <StatusLine error>{part.errorText}</StatusLine>;
      const done = part.state === "output-available";
      return <StatusLine>{toolStatus(part, done)}</StatusLine>;
    }
    case "tool-draftEmail": {
      if (part.state === "output-error") return <StatusLine error>{part.errorText}</StatusLine>;
      if (part.state === "input-streaming" || !part.input) return <StatusLine>Drafting an email…</StatusLine>;
      const { subject, body } = part.input;
      const href = `mailto:${LINKS.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      return (
        <div className="rounded-xl border border-line p-3">
          <Label>Draft email to {LINKS.email}</Label>
          <p className="mt-2 text-sm font-semibold">{subject}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{body}</p>
          <a
            href={href}
            className="mt-3 inline-flex h-11 items-center rounded-xl border border-ink bg-ink px-4 text-sm text-paper hover:opacity-90"
          >
            Open in your email app
          </a>
        </div>
      );
    }
    default:
      return null;
  }
}

function toolStatus(part: Extract<Part, { type: `tool-${"showSection" | "highlight" | "downloadResume" | "bookCall"}` }>, done: boolean): ReactNode {
  switch (part.type) {
    case "tool-showSection": {
      const label = sectionLabel(part.input?.section ?? "");
      return done ? `Scrolled to ${label}` : `Scrolling to ${label}…`;
    }
    case "tool-highlight": {
      const target = part.input?.target ?? "";
      const label = TARGET_LABELS[target] ?? target;
      return done ? `Highlighted ${label}` : `Finding ${label}…`;
    }
    case "tool-downloadResume":
      return done ? (
        <>
          Started the résumé download ·{" "}
          <a href={LINKS.resume} download={LINKS.resumeFileName} className="underline underline-offset-2">
            download again
          </a>
        </>
      ) : (
        "Starting the résumé download…"
      );
    case "tool-bookCall":
      return done ? (
        <>
          Opened Sean&apos;s booking page ·{" "}
          <a href={LINKS.calendly} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            open it again
          </a>
        </>
      ) : (
        "Opening Sean's booking page…"
      );
  }
}

function MessageView({ message }: { message: SaiMessage }) {
  if (message.role === "user") {
    const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    if (message.metadata?.mode === "recruiter") {
      return (
        <div className="ml-auto max-w-[85%] rounded-xl border border-line px-3 py-2">
          <Label>Job description</Label>
          <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm text-mute">{text}</p>
        </div>
      );
    }
    return <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-xl border border-line px-3 py-2 text-sm">{text}</p>;
  }
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {message.parts.map((part, i) =>
        part.type === "text" ? (
          part.text ? (
            <ReactMarkdown key={i} remarkPlugins={[remarkGfm]} components={markdown}>
              {part.text}
            </ReactMarkdown>
          ) : null
        ) : (
          <ToolPart key={i} part={part} />
        ),
      )}
    </div>
  );
}

// ---------- the agent ----------

export function Sai() {
  const [open, setOpen] = useState(false);
  // The phone sheet closed itself to show the page; the pill points back to the reply.
  const [replyWaiting, setReplyWaiting] = useState(false);
  const [chat] = useState(() =>
    createSaiChat(() => {
      if (window.matchMedia(PHONE).matches) {
        setOpen(false);
        setReplyWaiting(true);
      }
    }),
  );
  const { messages, sendMessage, status, error, regenerate } = useChat({ chat });
  const [input, setInput] = useState("");
  const [recruiter, setRecruiter] = useState(false);
  const section = useSectionInView();

  const pillRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const busy = status === "submitted" || status === "streaming";
  const [nudge, setNudge] = useState<SectionId | null>(null);

  // Show a section's nudge once per visit, a beat after the visitor arrives there.
  useEffect(() => {
    if (open || !NUDGES[section]) return;
    const key = `sai-nudge-${section}`;
    if (sessionStorage.getItem(key)) return;
    const show = window.setTimeout(() => {
      sessionStorage.setItem(key, "1");
      setNudge(section);
    }, NUDGE_DELAY_MS);
    return () => window.clearTimeout(show);
  }, [section, open]);

  useEffect(() => {
    if (!nudge) return;
    const hide = window.setTimeout(() => setNudge(null), NUDGE_SHOW_MS);
    return () => window.clearTimeout(hide);
  }, [nudge]);

  // "/" opens SAI from anywhere, unless the visitor is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      play("key");
      setReplyWaiting(false);
      setNudge(null);
      setOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else if (wasOpen.current) pillRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  function openPanel() {
    setReplyWaiting(false);
    setNudge(null);
    setOpen(true);
  }

  function send(text: string, mode: SaiMode = recruiter ? "recruiter" : "chat") {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    void sendMessage({ text: trimmed, metadata: { mode } });
    setInput("");
    setRecruiter(false);
  }

  const pillLabel = busy && !open ? "SAI is working…" : replyWaiting ? "SAI replied. Tap to read" : "Ask SAI";

  return (
    <>
      {!open && (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 md:left-auto md:right-6 md:translate-x-0 md:items-end">
          {nudge && NUDGES[nudge] && (
            <div className="flex w-max max-w-[calc(100vw-32px)] items-center rounded-2xl border border-line bg-paper text-ink shadow-[0_8px_24px_rgba(0,0,0,0.10)] dark:border-[#2e2e33] dark:bg-[#18181b] motion-safe:animate-[sai-nudge_.35s_ease-out]">
              <button
                type="button"
                onClick={() => {
                  const ask = NUDGES[nudge]!.ask;
                  openPanel();
                  send(ask, "chat");
                }}
                className="min-h-11 py-2 pl-4 pr-1 text-left text-sm font-medium"
              >
                {NUDGES[nudge]!.label} <span aria-hidden>→</span>
              </button>
              <button
                type="button"
                onClick={() => setNudge(null)}
                aria-label="Dismiss suggestion"
                className="flex size-11 shrink-0 items-center justify-center text-mute hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          )}
          <button
            ref={pillRef}
            type="button"
            onClick={openPanel}
            aria-haspopup="dialog"
            aria-keyshortcuts="/"
            title="Press / to ask SAI"
            className="flex h-13 items-center gap-3 whitespace-nowrap rounded-full bg-ink pl-5 ring-1 ring-paper/20 pr-4 font-sans text-[15px] font-semibold text-paper shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink"
          >
            <span className="relative flex size-2.5 items-center justify-center" aria-hidden>
              {/* a halftone ring that ripples off the live dot every few seconds */}
              <span className="sai-ring pointer-events-none absolute size-2.5 text-rosso" />
              <span className="relative size-2.5 rounded-full bg-rosso" />
            </span>
            {pillLabel}
            <kbd className="sai-key ml-1 hidden h-6 min-w-6 items-center justify-center rounded-md border border-b-2 border-paper/30 px-1.5 font-mono text-xs font-normal text-paper/70 md:inline-flex">
              /
            </kbd>
          </button>
        </div>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="SAI, Sean's agent"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex h-dvh flex-col bg-paper font-sans text-ink sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:h-auto sm:w-[420px] sm:rounded-xl sm:border sm:border-line sm:shadow-[0_12px_40px_rgba(0,0,0,0.10)] dark:sm:bg-[#111113] dark:sm:border-[#2e2e33]"
        >
          <header className="flex items-center justify-between border-b border-line py-1 pl-4 pr-1">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-rosso" />
              <Label className="text-ink">SAI · Sean&apos;s agent</Label>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close SAI"
              className="flex size-11 items-center justify-center rounded-xl text-mute hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
            >
              <X className="size-5" />
            </button>
          </header>

          <div ref={transcriptRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            <p className="text-sm leading-relaxed">
              I&apos;m SAI, the agent on Sean&apos;s site. Ask about his work and I&apos;ll answer from his record, then
              show you the proof on this page.
            </p>
            {messages.map((m) => (
              <MessageView key={m.id} message={m} />
            ))}
            {status === "submitted" && <Label className="block">Thinking…</Label>}
            {error && (
              <div className="rounded-xl border border-line p-3 text-sm">
                SAI couldn&apos;t answer just now.{" "}
                <button type="button" onClick={() => void regenerate()} className="underline underline-offset-2">
                  Try again
                </button>{" "}
                or email{" "}
                <a href={`mailto:${LINKS.email}`} className="underline underline-offset-2">
                  {LINKS.email}
                </a>
                .
              </div>
            )}
          </div>

          <div className="border-t border-line px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={recruiter}
                onClick={() => {
                  setRecruiter((on) => !on);
                  inputRef.current?.focus();
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                  recruiter ? "border-ink bg-ink text-paper" : "border-line text-ink hover:border-ink"
                }`}
              >
                Paste a job description
              </button>
              {!recruiter &&
                SUGGESTIONS[section].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={busy}
                    onClick={() => send(q, "chat")}
                    className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs text-ink transition-colors hover:border-ink disabled:opacity-40"
                  >
                    {q}
                  </button>
                ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex items-end gap-2 rounded-xl border border-line p-1.5 focus-within:border-ink"
            >
              <label htmlFor="sai-input" className="sr-only">
                {recruiter ? "Job description" : "Message SAI"}
              </label>
              <textarea
                id="sai-input"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={recruiter ? 6 : 1}
                placeholder={recruiter ? "Paste the job description, then send" : "Ask about Sean's work"}
                className="max-h-48 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-ink outline-none [field-sizing:content] placeholder:text-mute"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ink text-paper transition-opacity disabled:opacity-30"
              >
                <ArrowUp className="size-5" />
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
