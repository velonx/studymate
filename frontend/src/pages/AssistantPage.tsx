import { useMutation, useQuery } from "@tanstack/react-query";
import { RotateCcw, SendHorizontal, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../components/ui/Button";
import { ChatMarkdown } from "../components/ui/ChatMarkdown";
import { CopyButton } from "../components/ui/CopyButton";
import { inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { useMe } from "../features/auth/useAuth";
import { usePlanners } from "../features/planner/hooks";
import { api } from "../lib/api";

type Msg = { role: "user" | "assistant"; content: string };

// `send` prompts go straight away; the others fill the box with "my next topic" selected, so the student can type their own topic.
const TOPIC = "my next topic";
const PROMPTS: { label: string; text: string; send?: boolean }[] = [
  { label: "Today's plan", text: "What should I study today?", send: true },
  { label: "Flashcards", text: `Generate 10 flashcards on ${TOPIC}. Put them in a table with columns Front and Back, so I can copy it into Anki or Quizlet.` },
  { label: "Practice questions", text: `Generate 8 practice questions on ${TOPIC}, from easy to hard, as a table with columns No., Question and Answer.` },
  { label: "Quiz me", text: `Quiz me on ${TOPIC}. Ask one question at a time and wait for my answer before the next one.` },
  { label: "Summarise", text: `Summarise ${TOPIC} in 6 bullet points with the key terms in bold.` },
  { label: "Explain simply", text: `Explain ${TOPIC} in simple words with one real-life example.` },
  { label: "10-min revision", text: `Make a 10-minute revision sheet for ${TOPIC}: key points, formulas and common mistakes.` },
  { label: "Memory trick", text: `Give me a mnemonic or memory trick for the hardest part of ${TOPIC}.` },
  { label: "Catch up", text: "I'm behind. Help me catch up without burning out.", send: true },
];
const MAX_SENT = 20; // the server accepts at most 20 messages per request
const CHAT_KEY_PREFIX = "sm-assistant:";

function load(key: string): Msg[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string") : [];
  } catch {
    return [];
  }
}

function PromptChip({ onClick, children, className }: { onClick: () => void; children: string; className?: string }) {
  return (
    <button type="button" onClick={onClick}
      className={"min-h-9 rounded-full border-[1.5px] border-line bg-surface px-3.5 text-xs font-semibold hover:bg-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent " + (className ?? "")}>
      {children}
    </button>
  );
}

export function AssistantPage() {
  const { data: me } = useMe();
  const status = useQuery({ queryKey: ["assistant-status"], queryFn: () => api<{ enabled: boolean }>("/assistant/status"), staleTime: 5 * 60_000 });
  const planners = usePlanners();
  const storeKey = `${CHAT_KEY_PREFIX}${me?.id ?? "anon"}`;
  const [messages, setMessages] = useState<Msg[]>(() => load(storeKey));
  const [draft, setDraft] = useState("");
  const [plannerId, setPlannerId] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const chat = useMutation({
    mutationFn: (history: Msg[]) => api<{ reply: string }>("/assistant/chat", { method: "POST", body: { messages: history.slice(-MAX_SENT), planner_id: plannerId || null } }),
    onSuccess: ({ reply }) => setMessages((m) => [...m, { role: "assistant", content: reply }]),
  });

  useEffect(() => {
    const el = box.current;  // grow with the text (up to the CSS max height)
    if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }
  }, [draft]);

  useEffect(() => {
    try { sessionStorage.setItem(storeKey, JSON.stringify(messages.slice(-40))); } catch { /* chat still works without saving */ }
    bottom.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, chat.isPending, storeKey]);

  const send = (text: string) => {
    const content = text.trim();
    if (!content || chat.isPending) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setDraft("");
    chat.mutate(next);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); send(draft); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); }
  };
  const reset = () => { setMessages([]); chat.reset(); setDraft(""); };
  const pickPrompt = (p: (typeof PROMPTS)[number]) => {
    if (p.send) return send(p.text);
    setDraft(p.text);
    requestAnimationFrame(() => {
      const el = box.current;
      if (!el) return;
      el.focus();
      const at = p.text.indexOf(TOPIC);
      el.setSelectionRange(at, at + TOPIC.length); // typing now replaces "my next topic"
    });
  };
  const retry = () => { chat.reset(); chat.mutate(messages); };

  const off = status.data && !status.data.enabled;
  const first = me?.profile.full_name.split(" ")[0] ?? "there";

  return (
    <div className="mx-auto flex h-[calc(100dvh-9rem)] min-h-[28rem] max-w-3xl flex-col gap-3 px-4 py-4 sm:px-7 md:h-[calc(100dvh-7rem)]">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles size={20} aria-hidden className="shrink-0" />
            <h2 className="truncate font-display text-xl font-bold">AI Study Assistant</h2>
          </div>
          <Button type="button" size="sm" variant="outline" className="shrink-0 whitespace-nowrap" disabled={messages.length === 0 && !chat.isPending} onClick={reset}>
            <RotateCcw size={14} aria-hidden /> New chat
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="scope" className="shrink-0 text-xs font-semibold text-muted">Using</label>
          <select id="scope" className={inputClass + " h-9 text-xs sm:max-w-xs"} value={plannerId} onChange={(e) => setPlannerId(e.target.value)}>
            <option value="">All my active planners</option>
            {planners.data?.filter((p) => p.status === "active").map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
      </div>

      <div className="sm-card flex min-h-0 flex-1 flex-col bg-surface">
        <div className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-live="polite" aria-label="Conversation">
          {messages.length === 0 && (
            <div className="grid place-items-center gap-3 py-6 text-center">
              <Mascot size={64} />
              <p className="font-display text-lg font-bold">Hi {first}! What are we studying?</p>
              <p className="max-w-md text-sm text-muted">I can explain topics, quiz you, and help you decide what to do next. I use a summary of your plan, but I can't change it.</p>
              {off ? (
                <p role="status" className="rounded-xl border-[1.5px] border-line bg-cream px-3 py-2 text-sm">The assistant isn't switched on for this server yet. Whoever runs StudyMate needs to set <code>AI_API_KEY</code> (see README).</p>
              ) : (
                <div className="hidden flex-wrap justify-center gap-2 sm:flex">
                  {PROMPTS.map((p) => <PromptChip key={p.label} onClick={() => pickPrompt(p)}>{p.label}</PromptChip>)}
                </div>
              )}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={m.role === "user" ? "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border-[1.5px] border-line bg-sun px-3.5 py-2 text-sm" : "min-w-0 max-w-[92%] break-words rounded-2xl rounded-bl-md border-[1.5px] border-hairline bg-cream px-3.5 py-2.5"}>
                {m.role === "user" ? m.content : (
                  <>
                    <ChatMarkdown text={m.content} />
                    <div className="-mb-1 mt-1.5 flex justify-end"><CopyButton label="Copy reply" getText={() => m.content} /></div>
                  </>
                )}
              </div>
            </div>
          ))}
          {chat.isPending && <p className="text-sm text-muted" role="status">Thinking… this can take up to a minute.</p>}
          {chat.error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border-[1.5px] border-line bg-rose px-3 py-2 text-sm">
              <span>{chat.error.message}</span>
              <Button type="button" size="sm" variant="outline" onClick={retry}>Try again</Button>
            </div>
          )}
          <div ref={bottom} />
        </div>

        {!off && (
          // With an empty chat on a roomy screen the prompts are shown in the intro instead.
          <div className={"gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-t-[1.5px] border-hairline px-3 py-2 " + (messages.length > 0 ? "flex" : "flex sm:hidden")} role="group" aria-label="Quick prompts">
            {PROMPTS.map((p) => <PromptChip key={p.label} onClick={() => pickPrompt(p)} className="shrink-0 whitespace-nowrap">{p.label}</PromptChip>)}
          </div>
        )}
        <form onSubmit={submit} className="flex items-end gap-2 border-t-[1.5px] border-hairline p-3">
          <label htmlFor="ask" className="sr-only">Ask the assistant</label>
          <textarea id="ask" ref={box} rows={1} maxLength={4000} value={draft} disabled={!!off} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey}
            placeholder={off ? "Assistant is off" : "Ask anything about your studies…"}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border-[1.5px] border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent" />
          <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || chat.isPending || !!off}><SendHorizontal size={16} /></Button>
        </form>
      </div>
      <p className="text-center text-xs text-muted">AI can make mistakes. Check important facts with your textbook or teacher. Your questions and a summary of your plan are sent to our AI provider (see Privacy).</p>
    </div>
  );
}
