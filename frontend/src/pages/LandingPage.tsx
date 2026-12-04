import {
  ArrowRight, ArrowUpRight, BarChart3, BookOpenCheck, CalendarCheck2, Check, ClipboardCheck, Lock, NotebookPen, Palette, Sparkles,
  Ban, Download, Eye, FileText, Target, Timer, TriangleAlert, UserCheck, UserPlus, X,
} from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { FeaturePath, type PathFeature } from "../components/landing/FeaturePath";
import { HowSteps, StepArt, type Step } from "../components/landing/HowSteps";
import { CurvedMarquee, DrawnLine, IntroCurtain, ScrollReveal, poster, useScrollProgress } from "../components/landing/motion";
import { Credit } from "../components/ui/Credit";
import { Logo } from "../components/ui/Logo";

const FEATURES: PathFeature[] = [
  { first: "AI", second: "Planner", icon: Sparkles, x: 640, loop: 1, text: "Paste your syllabus and get a day-by-day plan in seconds. You preview and approve it first." },
  { first: "Smart", second: "Planner", icon: CalendarCheck2, x: 300, text: "Daily and weekly views, 12-week roadmaps, and templates you can make and share." },
  { first: "Syllabus", second: "Tracker", icon: BookOpenCheck, x: 520, text: "Subjects, chapters and topics, with real completion progress." },
  { first: "Focus", second: "Timer", icon: Timer, x: 700, loop: 1, text: "Pomodoro or stopwatch that counts only the time you really studied." },
  { first: "Mistake", second: "Notebook", icon: TriangleAlert, x: 400, text: "Save wrong answers, recall the fix, and master each one with two right tries." },
  { first: "Notes &", second: "Journal", icon: NotebookPen, x: 600, text: "Notes, revision summaries and reflections, linked to what you're studying." },
  { first: "Study", second: "Analytics", icon: BarChart3, x: 330, text: "Study time, consistency, streaks and progress for every subject." },
  { first: "Custom", second: "Themes", icon: Palette, x: 560, text: "Six themes, including dark, plus your own accent colour." },
];

const STEPS: Step[] = [
  { title: "Make an account", text: "Sign up with your email. It takes about a minute.", icon: UserPlus, tone: "bg-sun", art: <StepArt i={0} /> },
  { title: "Add your subjects", text: "Paste your syllabus or start from a template, and set your exam date.", icon: Target, tone: "bg-rose", art: <StepArt i={1} /> },
  { title: "Get your plan", text: "Preview the timetable, tweak it, then approve. Nothing is saved until you do.", icon: ClipboardCheck, tone: "bg-sky", art: <StepArt i={2} /> },
  { title: "Study and track", text: "Tick off tasks, run the focus timer and review your week.", icon: Timer, tone: "bg-peach", art: <StepArt i={3} /> },
];

const FAQ: [string, string][] = [
  ["What is StudyMate?", "A study planner for students. You add what you need to learn and when your exam is, and it gives you a plan for each day. Then it helps you follow it with a focus timer, reminders, notes, a mistake notebook and weekly reviews."],
  ["Is it free?", "Yes. StudyMate is free while it's in beta."],
  ["Do I need the AI part?", "No. You can build a planner by hand, use a template, or generate a timetable without AI. AI only helps organise a syllabus you paste and answer your questions."],
  ["Will it change my existing schedule?", "Never without asking. A generated plan is shown to you first, and approving it creates a new planner. Your existing ones stay as they are."],
  ["Can the AI make up my syllabus?", "No. It only organises the text you give it, and anything it adds that isn't in your text is removed. It can still make mistakes when it explains things, so check important facts with your textbook or teacher."],
  ["Is my data private?", "Yes. Only you can see it. We don't show ads or sell your data, and you can download everything or delete your account at any time."],
  ["Can I use it on my phone?", "Yes. It works in your phone's browser, and you can add it to your home screen. Your plan and ticking off tasks work offline and sync when you're back online."],
  ["Who can use it?", "Students aged 13 and over. If you're under 18, it's a good idea to show the privacy page to a parent or guardian."],
];

const ABOUT =
  "StudyMate turns your syllabus and exam date into a plan for every single day. Then it keeps you on it with a focus timer, reminders, a mistake notebook and a weekly review. Nothing changes until you approve it.";

// Big hand-drawn loops beside the hero (viewBox 0 0 400 700).
const LOOP_LEFT = "M-30 120 C 120 100 230 210 200 330 C 170 450 40 470 30 380 C 20 290 160 270 230 360 C 300 450 260 600 120 690";
const LOOP_RIGHT = "M430 60 C 300 80 210 190 240 300 C 270 410 380 420 380 330 C 380 240 250 250 200 350 C 150 450 220 580 360 660";

function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[0.7rem] font-bold uppercase tracking-[0.2em] ${className}`}>{children}</p>;
}

function Tag({ children, className = "", delay }: { children: ReactNode; className?: string; delay: number }) {
  return (
    <span className={`absolute z-10 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 font-sans text-[clamp(0.62rem,1.2vw,0.85rem)] font-semibold normal-case tracking-normal text-surface shadow-[0_4px_0_rgb(0_0_0/0.15)] [font-stretch:100%] [animation:sm-pop_.5s_cubic-bezier(.3,1.4,.5,1)_both] ${className}`}
      style={{ animationDelay: `${delay}s` }}>
      {children}
    </span>
  );
}

function PillCta({ to, children, big = false }: { to: string; children: ReactNode; big?: boolean }) {
  return (
    <Link to={to} className={`group inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-ink font-semibold text-surface transition hover:opacity-90 ${big ? "py-2 pl-8 pr-2 text-lg" : "py-1.5 pl-5 pr-1.5 text-sm"}`}>
      {children}
      <span className={`grid place-items-center rounded-full bg-accent text-on-accent transition group-hover:rotate-45 ${big ? "h-12 w-12" : "h-8 w-8"}`}><ArrowRight size={big ? 20 : 15} aria-hidden /></span>
    </Link>
  );
}

/** The two "signs" in the hero: small pieces of the app, held up like placards. */
function TodaySign() {
  return (
    <div className="w-[min(17rem,44vw)] rotate-[-5deg] rounded-[1.4rem] border-[3px] border-ink bg-surface p-4 text-left shadow-[6px_6px_0_var(--ink)] [animation:sm-bob_5s_ease-in-out_infinite]">
      <p className={`${poster} text-2xl leading-none text-accent`}>Today</p>
      <ul className="mt-3 space-y-2 text-[clamp(0.7rem,1.3vw,0.85rem)] font-semibold">
        {([["Revise paging", true], ["Mock test: DBMS", true], ["Read: TCP/IP", false]] as const).map(([t, done]) => (
          <li key={t} className="flex items-center gap-2">
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 border-ink ${done ? "bg-accent text-on-accent" : ""}`}>{done && <Check size={12} strokeWidth={3.5} />}</span>
            <span className={done ? "line-through opacity-50" : ""}>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TimerSign({ delay }: { delay: number }) {
  return (
    <div className="grid w-[min(13rem,36vw)] rotate-[6deg] place-items-center rounded-[1.4rem] border-[3px] border-ink bg-sun p-4 shadow-[6px_6px_0_var(--ink)] [animation:sm-bob_5s_ease-in-out_-2.5s_infinite]">
      <svg viewBox="0 0 120 120" className="w-full max-w-[8.5rem]" aria-hidden>
        <circle cx="60" cy="60" r="48" fill="none" stroke="var(--ink)" strokeOpacity=".15" strokeWidth="12" />
        <circle cx="60" cy="60" r="48" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" pathLength={1}
          transform="rotate(-90 60 60)" style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: `sm-draw 2.2s cubic-bezier(.6,0,.2,1) ${delay}s forwards` }} />
        <text x="60" y="69" textAnchor="middle" className={poster} fontSize="28" fill="var(--ink)">25:00</text>
      </svg>
      <p className="mt-1 text-xs font-bold uppercase tracking-widest">Focus</p>
    </div>
  );
}

const FLOW = [
  { icon: FileText, text: "You paste your syllabus" },
  { icon: Sparkles, text: "AI organises it into topics" },
  { icon: Eye, text: "You preview the whole plan" },
  { icon: Check, text: "You approve it" },
];

const DOES = ["Organises the syllabus text you paste", "Explains topics, quizzes you, suggests what to revise", "Works only if you switch it on"];
const NEVER = ["Invent topics that aren't in your text", "Overwrite a planner you already have", "Change your plan without asking you"];

const DATA_TILES = [
  { icon: Lock, title: "Private by default", text: "Only you can see your planners, notes and mistakes." },
  { icon: Ban, title: "No ads. No selling.", text: "We don't show ads or sell your data." },
  { icon: Download, title: "Yours to take", text: "Download everything or delete your account any time." },
  { icon: UserCheck, title: "Students 13+", text: "Under 18? Show the privacy page to a parent or guardian." },
];

function TrustPanel() {
  const [ref, progress] = useScrollProgress<HTMLDivElement>(0.9, 0.5);
  return (
    <div ref={ref} className="mt-14 overflow-hidden rounded-[2.5rem] bg-accent px-4 py-12 text-on-accent sm:px-10 sm:py-16">
      {/* 1. How a plan gets made */}
      <p className="text-center text-[0.7rem] font-bold uppercase tracking-[0.2em] opacity-80">How the AI fits in</p>
      <ol className="mx-auto mt-6 grid max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
        {FLOW.map((f, i) => {
          const on = progress >= i / (FLOW.length + 1);
          const last = i === FLOW.length - 1;
          return (
            <li key={f.text} className="relative lg:px-3">
              <div className={`flex h-full items-center gap-3 rounded-2xl border-[3px] border-ink px-4 py-4 text-ink shadow-[4px_4px_0_var(--ink)] transition duration-500 ${last ? "bg-sun" : "bg-cream"} ${on ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink ${last ? "bg-ink text-surface" : "bg-accent text-on-accent"}`}><f.icon size={20} strokeWidth={2.4} aria-hidden /></span>
                <span className="text-sm font-bold leading-tight"><span className="mr-1 opacity-50">{i + 1}.</span>{f.text}</span>
              </div>
              {i < FLOW.length - 1 && <ArrowRight aria-hidden size={22} strokeWidth={3} className="absolute -right-1.5 top-1/2 z-10 hidden -translate-y-1/2 text-ink lg:block" />}
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-center text-sm font-semibold">Nothing is saved until you approve it.</p>

      {/* 2. What it does, and never does */}
      <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-2">
        <section aria-labelledby="ai-does" className="rotate-[-1deg] rounded-[1.75rem] bg-cream p-6 text-ink shadow-[0_8px_0_rgb(0_0_0/0.14)] transition hover:rotate-0">
          <h3 id="ai-does" className={`${poster} flex items-center gap-2 text-[2rem] leading-none text-accent`}><Check size={28} strokeWidth={3.5} aria-hidden /> It does</h3>
          <ul className="mt-4 space-y-2.5 text-sm font-semibold">
            {DOES.map((t) => <li key={t} className="flex gap-2.5"><Check size={17} strokeWidth={3} className="mt-0.5 shrink-0 text-accent" aria-hidden />{t}</li>)}
          </ul>
        </section>
        <section aria-labelledby="ai-never" className="rotate-[1deg] rounded-[1.75rem] bg-ink p-6 text-surface shadow-[0_8px_0_rgb(0_0_0/0.25)] transition hover:rotate-0">
          <h3 id="ai-never" className={`${poster} flex items-center gap-2 text-[2rem] leading-none text-accent`}><X size={28} strokeWidth={3.5} aria-hidden /> It never</h3>
          <ul className="mt-4 space-y-2.5 text-sm font-semibold">
            {NEVER.map((t) => <li key={t} className="flex gap-2.5"><X size={17} strokeWidth={3} className="mt-0.5 shrink-0 text-accent" aria-hidden />{t}</li>)}
          </ul>
        </section>
      </div>
      <p className="mx-auto mt-4 max-w-3xl text-center text-sm font-medium">It can still be wrong when it explains things, so check important facts with your textbook or teacher.</p>

      {/* 3. Your data */}
      <p className="mt-14 text-center text-[0.7rem] font-bold uppercase tracking-[0.2em] opacity-80">And your data</p>
      <ul className="mx-auto mt-6 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DATA_TILES.map((t, i) => (
          <li key={t.title} className={`rounded-[1.5rem] border-[3px] border-ink bg-cream p-5 text-ink shadow-[5px_5px_0_var(--ink)] transition hover:rotate-0 ${["rotate-[-1.5deg]", "rotate-[1deg]", "rotate-[-1deg]", "rotate-[1.5deg]"][i]}`}>
            <span className="grid h-11 w-11 place-items-center rounded-xl border-2 border-ink bg-sun"><t.icon size={22} strokeWidth={2.4} aria-hidden /></span>
            <h3 className={`${poster} mt-4 text-[1.6rem] leading-[0.95]`}>{t.title}</h3>
            <p className="mt-2 text-sm font-medium">{t.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8 text-center">
        <Link to="/privacy" className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-bold text-surface transition hover:opacity-90">Read the privacy page <ArrowUpRight size={16} aria-hidden /></Link>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [ready, setReady] = useState(false);
  const onIntroDone = useCallback(() => setReady(true), []);
  // While the opening curtain plays, hero motion waits behind it.
  const d = (s: number) => (ready ? s : s + 1.9);

  return (
    <div className="min-h-dvh overflow-x-clip bg-cream text-ink">
      <IntroCurtain onDone={onIntroDone} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>

      <header className="sticky top-0 z-40">
        <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4 sm:px-8">
          <nav aria-label="Page sections" className="hidden items-center gap-2 md:flex">
            {[["#features", "Features"], ["#how", "How it works"], ["#faq", "FAQ"]].map(([href, label]) => (
              <a key={href} href={href} className="rounded-full bg-surface px-4 py-2 text-xs font-semibold shadow-sm transition hover:bg-ink hover:text-surface">{label}</a>
            ))}
          </nav>
          <Link to="/" aria-label="StudyMate home" className="col-start-1 justify-self-start rounded-full bg-surface px-3 py-1.5 shadow-sm md:col-start-2 md:justify-self-center"><Logo /></Link>
          <div className="col-start-3 flex items-center justify-end gap-2">
            <Link to="/login" className="whitespace-nowrap rounded-full bg-surface px-4 py-2 text-xs font-semibold shadow-sm transition hover:bg-ink hover:text-surface">Log in</Link>
            <span className="max-sm:hidden"><PillCta to="/register">Start free</PillCta></span>
            <Link to="/register" className="whitespace-nowrap rounded-full bg-ink px-4 py-2 text-xs font-semibold text-surface sm:hidden">Sign up</Link>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <section aria-labelledby="hero-h" className="relative">
          <DrawnLine d={LOOP_LEFT} viewBox="0 0 400 700" width={22} delay={d(0.5)} duration={1.8}
            className="pointer-events-none absolute -left-[6vw] -top-4 hidden w-[24vw] max-w-[22rem] text-accent md:block" />
          <DrawnLine d={LOOP_RIGHT} viewBox="0 0 400 700" width={22} delay={d(0.8)} duration={1.8}
            className="pointer-events-none absolute -right-[6vw] -top-16 hidden w-[24vw] max-w-[22rem] text-accent md:block" />

          <div className="relative mx-auto max-w-6xl px-4 pt-6 text-center sm:px-8 sm:pt-10">
            <h1 id="hero-h" className={`${poster} relative mx-auto text-[clamp(4.2rem,17vw,14.5rem)] leading-[0.8] text-accent`}>
              {["Study", "like you", "mean it"].map((line, i) => (
                <span key={line} className="block overflow-hidden pb-[0.04em]">
                  <span className="block [animation:sm-rise_.9s_cubic-bezier(.2,.8,.2,1)_both]" style={{ animationDelay: `${d(i * 0.12)}s` }}>{line}</span>
                </span>
              ))}
              <Tag className="left-[6%] -top-[9%] rotate-[-8deg] sm:left-[18%] sm:top-[12%]" delay={d(0.6)}>Study planner</Tag>
              <Tag className="left-[4%] top-[45%] rotate-[7deg] max-sm:hidden" delay={d(0.75)}>For exams &amp; new skills</Tag>
              <Tag className="right-[4%] top-[98%] rotate-[-6deg] sm:right-[8%] sm:top-[72%]" delay={d(0.9)}>Free in beta, no ads</Tag>
            </h1>

            <div className="mt-14 flex items-end justify-center gap-[4vw] sm:mt-10">
              <TodaySign />
              <TimerSign delay={d(1.2)} />
            </div>

            <p className="mx-auto mt-12 max-w-xl text-base font-medium sm:text-lg">
              Add your subjects and exam date, get a day-by-day plan, and follow it with a focus timer, reminders and weekly reviews.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <PillCta to="/register" big>Start planning</PillCta>
              <a href="#how" className="rounded-full border-2 border-ink px-6 py-3.5 text-sm font-semibold transition hover:bg-ink hover:text-surface">See how it works</a>
            </div>
          </div>

          <div className="mt-10 sm:mt-6">
            <CurvedMarquee items={["Plan your syllabus", "Track every topic", "Focus on what matters", "Review your week", "Learn from mistakes"]} />
          </div>
        </section>

        {/* What is it */}
        <section aria-labelledby="about-h" className="mx-auto max-w-6xl px-4 py-24 sm:px-8 sm:py-36">
          <h2 id="about-h" className="mb-8 text-center text-[0.7rem] font-bold uppercase tracking-[0.2em]">What is StudyMate</h2>
          <ScrollReveal text={ABOUT}
            className="mx-auto max-w-5xl text-center font-['Bricolage_Grotesque',Outfit,sans-serif] text-[clamp(1.9rem,5.4vw,4.4rem)] font-extrabold leading-[1.04] tracking-[-0.02em]" />
          <ul className="mt-12 flex flex-wrap items-center justify-center gap-3">
            {["Built for exams", "Private by default", "Works offline", "You approve every plan"].map((t) => (
              <li key={t} className="rounded-full border-2 border-ink px-5 py-2 text-sm font-semibold">{t}</li>
            ))}
          </ul>
        </section>

        {/* Features, along a winding line */}
        <section id="features" aria-labelledby="features-h" className="scroll-mt-20 pb-24 sm:pb-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <Label className="text-muted">What's inside</Label>
            <h2 id="features-h" className={`${poster} mt-2 text-[clamp(3rem,9vw,7.5rem)] leading-[0.85]`}>This is<br />our thing</h2>
            <div className="mt-12 md:-mt-16">
              <FeaturePath features={FEATURES} />
            </div>
            <p className="mt-10 max-w-2xl text-sm text-muted md:mt-0">
              And also: reminders before each task, a daily routine, a weekly review, an AI study assistant, offline use, and downloading all your data.
            </p>
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="how-h" className="scroll-mt-20 bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-8 sm:py-32">
            <Label className="text-muted">How it works</Label>
            <h2 id="how-h" className={`${poster} mt-2 text-[clamp(3rem,9vw,7.5rem)] leading-[0.85]`}>Four steps.<br /><span className="text-accent">That's it.</span></h2>
            <div className="mt-14"><HowSteps steps={STEPS} /></div>
          </div>
        </section>

        {/* Trust */}
        <section aria-labelledby="trust-h" className="mx-auto max-w-6xl px-4 py-24 sm:px-8 sm:py-32">
          <Label className="text-muted">You stay in control</Label>
          <h2 id="trust-h" className={`${poster} mt-2 max-w-4xl text-[clamp(3rem,9vw,7.5rem)] leading-[0.85]`}>AI that helps.<br /><span className="text-accent">Never takes over.</span></h2>
          <TrustPanel />
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-h" className="scroll-mt-20 bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-24 sm:px-8 sm:py-32 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <Label className="text-muted">Quick answers</Label>
              <h2 id="faq-h" className={`${poster} mt-2 text-[clamp(3rem,8vw,6.5rem)] leading-[0.85]`}>Got<br /><span className="text-accent">questions?</span></h2>
            </div>
            <div className="border-t-2 border-ink">
              {FAQ.map(([q, a], i) => (
                <details key={q} className="group border-b-2 border-ink">
                  <summary className="flex cursor-pointer list-none items-center gap-4 py-5 text-lg font-bold [&::-webkit-details-marker]:hidden">
                    <span className="w-8 shrink-0 text-sm tabular-nums text-accent">{String(i + 1).padStart(2, "0")}</span>
                    <span className="flex-1">{q}</span>
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-surface transition group-open:rotate-45 group-open:bg-accent group-open:text-on-accent">+</span>
                  </summary>
                  <p className="pb-6 pl-12 pr-12 text-sm text-muted sm:text-base">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-ink px-4 py-10 text-surface sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 text-center md:flex-row md:justify-between md:text-left">
          <div><Logo className="text-surface" /><p className="mt-1 text-sm opacity-60">Plan less. Learn better.</p></div>
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm opacity-80">
            {[["#features", "Features"], ["#how", "How it works"], ["#faq", "FAQ"]].map(([h, l]) => <a key={h} href={h} className="hover:underline">{l}</a>)}
            <Link to="/privacy" className="hover:underline">Privacy & terms</Link>
            <Link to="/login" className="hover:underline">Log in</Link>
          </nav>
          <Credit className="text-xs opacity-70 md:text-right" />
        </div>
      </footer>
    </div>
  );
}
