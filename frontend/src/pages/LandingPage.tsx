import {
  ArrowRight, BarChart3, BookOpenCheck, CalendarCheck2, Check, Lock, NotebookPen, Palette, Play, ShieldCheck, Sparkles, Target,
  Timer, TriangleAlert, UserPlus, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Arrow, Burst, Heart, MountainFlag, NoteArrow, PaperPlane, Plant, Sparkle, Squiggle } from "../components/landing/Doodles";
import { LaptopMock, NotesMock, PhoneMock, StickyNote, SyllabusMock, ThemesMock, WeeklyPlannerMock } from "../components/landing/Mockups";
import { Logo } from "../components/ui/Logo";
import { Credit } from "../components/ui/Credit";

const cta = "inline-flex h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-line px-6 font-semibold shadow-[0_3px_0_var(--line)] transition active:translate-y-px active:shadow-none";

const FEATURES: { icon: LucideIcon; title: string; text: string; tint: string }[] = [
  { icon: Sparkles, title: "AI Planner", text: "Paste your syllabus and get a day-by-day plan in seconds. You preview and approve it first.", tint: "bg-cream" },
  { icon: CalendarCheck2, title: "Smart Planner", text: "Daily and weekly views, 12-week roadmaps, and templates you can make and share.", tint: "bg-sky" },
  { icon: BookOpenCheck, title: "Syllabus Tracker", text: "Organise subjects, chapters and topics, and see real completion progress.", tint: "bg-sun" },
  { icon: NotebookPen, title: "Notes & Journal", text: "Notes, revision summaries and reflections, linked to what you're studying.", tint: "bg-rose" },
  { icon: TriangleAlert, title: "Mistake Notebook", text: "Save wrong answers, try to recall the fix, and master each one with two right tries.", tint: "bg-sky" },
  { icon: BarChart3, title: "Study Analytics", text: "Study time, consistency, streaks and progress for every subject.", tint: "bg-cream" },
  { icon: Timer, title: "Focus Timer", text: "Pomodoro or stopwatch that counts only the time you really spent studying.", tint: "bg-rose" },
  { icon: Palette, title: "Custom Themes", text: "Six themes, including dark, plus your own accent colour.", tint: "bg-sky" },
];

const ALSO = ["Reminders before each task", "Daily routine", "Weekly review", "AI study assistant", "Works offline", "Download your data"];

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: UserPlus, title: "Create your account", text: "Sign up with your email. It takes about a minute." },
  { icon: Target, title: "Add your subjects", text: "Paste your syllabus or start from a template, and set your exam date." },
  { icon: Sparkles, title: "Get your plan", text: "Preview the timetable, tweak it, then approve. Nothing is saved until you do." },
  { icon: BarChart3, title: "Study & track", text: "Tick off tasks, run the focus timer and review your week." },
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

function Kicker({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-1.5 font-note text-lg text-muted"><Sparkle className="h-4 w-4 text-accent" /> {children}</p>;
}

function Section({ id, title, kicker, children, tone = "" }: { id: string; title: string; kicker: string; children: ReactNode; tone?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`scroll-mt-16 ${tone}`}>
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <Kicker>{kicker}</Kicker>
        <h2 id={`${id}-h`} className="mt-1 max-w-2xl font-hand text-4xl font-bold leading-[1.1] md:text-5xl">{title}</h2>
        <div className="mt-9">{children}</div>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-surface text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>

      <div className="bg-gradient-to-b from-cream via-cream to-surface">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
          <Link to="/" aria-label="StudyMate home"><Logo /></Link>
          <nav aria-label="Page sections" className="hidden items-center gap-1 md:flex">
            {[["#features", "Features"], ["#how", "How it works"], ["#action", "In action"], ["#faq", "FAQ"]].map(([href, label]) => (
              <a key={href} href={href} className="rounded-full px-3.5 py-2 text-sm font-semibold text-muted hover:bg-surface/70 hover:text-ink">{label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold hover:bg-surface/70 sm:px-4">Log in</Link>
            <Link to="/register" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-line bg-accent px-3.5 py-2 text-sm font-semibold text-on-accent shadow-[0_2px_0_var(--line)] sm:px-4">
              <span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Get started</span> <ArrowRight size={15} aria-hidden className="hidden sm:block" />
            </Link>
          </div>
        </header>

        <main id="main">
          <section aria-labelledby="hero-h" className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-6 md:grid-cols-[1fr_1.05fr] md:pt-10 lg:gap-8">
            <div className="relative">
              <Kicker>Your personal study companion</Kicker>
              <h1 id="hero-h" className="mt-3 font-hand text-5xl font-bold leading-[1.08] sm:text-6xl lg:text-7xl">
                Plan smarter.<br />Learn better.<br />
                <span className="relative mt-1 inline-block -rotate-1 rounded-md bg-sun px-3 pb-1">Grow faster.</span>
              </h1>
              <p className="mt-6 max-w-lg text-base text-muted sm:text-lg">
                StudyMate is a study planner for school, college and exam students. Add your subjects and exam date, get a day-by-day plan, and follow it with a focus timer, reminders and weekly reviews.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/register" className={`${cta} bg-accent text-on-accent hover:bg-accent-strong`}>Start planning <ArrowRight size={18} /></Link>
                <a href="#how" className={`${cta} bg-surface hover:bg-panel`}><Play size={16} aria-hidden /> See how it works</a>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
                {["Free while in beta", "No ads", "Private by default"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check size={15} className="text-ink" aria-hidden /> {t}</li>)}
              </ul>
              <Sparkle className="absolute -left-4 top-24 hidden h-6 w-6 text-accent lg:block" />
            </div>

            <figure className="relative mx-auto w-full max-w-[34rem] pb-10 pr-4 sm:pr-10 md:pt-6">
              <PaperPlane className="absolute -top-2 left-4 hidden h-14 w-28 text-ink/80 sm:block" />
              <p className="absolute -top-6 left-40 hidden -rotate-6 font-note text-sm leading-tight text-muted lg:block" aria-hidden>Your goals,<br />your plan,<br />your StudyMate <Heart className="inline h-3.5 w-3.5 text-accent" /></p>
              <StickyNote className="absolute -top-3 right-0 z-10 sm:-right-2" />
              <Sparkle className="absolute right-24 top-0 hidden h-5 w-5 text-accent sm:block" />
              <LaptopMock view="home" className="mt-8" />
              <PhoneMock className="absolute -bottom-2 right-0 z-10 rotate-2" />
              <Burst className="absolute -right-2 bottom-28 hidden h-8 w-8 text-accent sm:block" />
              <figcaption className="mt-5 text-left text-xs text-muted sm:text-center">Illustration of the app</figcaption>
            </figure>
          </section>
        </main>
      </div>

      <Section id="features" kicker="Everything you need" title="Powerful features for your success">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <article key={f.title} className={`sm-card ${f.tint} p-5 transition hover:-translate-y-0.5`}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] border-line bg-surface"><f.icon size={24} aria-hidden /></span>
              <h3 className="mt-4 font-hand text-xl font-bold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted">{f.text}</p>
            </article>
          ))}
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <span className="font-note text-lg text-muted">And also:</span>
          {ALSO.map((a) => <span key={a} className="rounded-full border-[1.5px] border-line bg-surface px-3 py-1 text-sm font-medium">{a}</span>)}
        </div>
      </Section>

      <Section id="how" kicker="Simple steps, big results" title="How it works" tone="bg-cream">
        <div className="relative">
          <p className="absolute -top-20 right-2 hidden -rotate-3 text-right font-note text-base text-muted md:block" aria-hidden>Setup takes a few minutes! <NoteArrow className="ml-auto mt-1 h-10 w-10 rotate-[100deg] text-ink/70" /></p>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="sm-card relative bg-surface p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-line bg-accent font-hand text-lg font-bold text-on-accent" aria-hidden>{i + 1}</span>
                  <s.icon size={26} aria-hidden />
                </div>
                <h3 className="mt-4 font-hand text-xl font-bold"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
                <p className="mt-1 text-sm text-muted">{s.text}</p>
                {i < STEPS.length - 1 && <Arrow className="absolute -right-8 top-1/2 z-10 hidden h-6 w-10 -translate-y-1/2 text-ink/70 lg:block" />}
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section id="action" kicker="Your complete study workspace" title="See StudyMate in action">
        <div className="grid items-center gap-10 lg:grid-cols-[0.7fr_1.6fr]">
          <div>
            <p className="max-w-sm text-base text-muted">From a planner built around your exam date to progress you can see, everything you need to study consistently is in one place. It works on your phone too.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/register" className={`${cta} bg-accent text-on-accent hover:bg-accent-strong`}>Start for free <ArrowRight size={18} /></Link>
            </div>
            <p className="mt-6 hidden -rotate-2 font-note text-base text-muted lg:block" aria-hidden>Make it yours, step by step <NoteArrow className="ml-24 mt-1 h-10 w-10 text-ink/70" /></p>
          </div>
          <figure>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.7fr_1fr] lg:items-center">
              <div className="space-y-4 sm:order-2 lg:order-1"><WeeklyPlannerMock /><NotesMock /></div>
              <div className="sm:col-span-2 sm:order-1 lg:order-2 lg:col-span-1"><LaptopMock view="stats" /></div>
              <div className="space-y-4 sm:order-3"><SyllabusMock /><ThemesMock /></div>
            </div>
            <figcaption className="mt-4 text-center text-xs text-muted">Illustrations of the planner, dashboard, syllabus tracker, notes and themes. Your own plan will look different.</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="trust" kicker="You stay in control" title="AI that helps, and never takes over" tone="bg-cream">
        <div className="grid gap-5 lg:grid-cols-2">
          <article className="sm-card bg-surface p-6">
            <h3 className="flex items-center gap-2 font-hand text-2xl font-bold"><Sparkles size={22} aria-hidden /> About the AI</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {[
                "It only organises the syllabus text you paste. It never invents topics.",
                "You see the whole plan before anything is saved, and approving it never overwrites an existing planner.",
                "The study assistant can explain, quiz and suggest, but it can't change your plan.",
                "It can be wrong, so check important facts with your textbook or teacher.",
                "Optional. Everything else works without it.",
              ].map((t) => <li key={t} className="flex gap-2.5"><Check size={17} className="mt-0.5 shrink-0" aria-hidden /><span>{t}</span></li>)}
            </ul>
          </article>
          <article className="sm-card bg-surface p-6">
            <h3 className="flex items-center gap-2 font-hand text-2xl font-bold"><ShieldCheck size={22} aria-hidden /> About your data</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {[
                "Private by default. Only you can see your planners, notes and mistakes.",
                "No ads, and we don't sell your data.",
                "Download everything you've created, or delete your account, whenever you like.",
                "For students aged 13 and over.",
              ].map((t) => <li key={t} className="flex gap-2.5"><Lock size={16} className="mt-0.5 shrink-0" aria-hidden /><span>{t}</span></li>)}
            </ul>
            <Link to="/privacy" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4">Read the privacy page <ArrowRight size={15} aria-hidden /></Link>
          </article>
        </div>
      </Section>

      <Section id="faq" kicker="Quick answers" title="Frequently asked questions">
        <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_0.6fr]">
          <div className="divide-y divide-hairline rounded-[1.25rem] border-[1.5px] border-line bg-surface">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-[1.5px] border-line transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
          <aside className="relative hidden lg:block" aria-hidden>
            <Plant className="mx-auto h-28 w-24 text-ink/70" />
            <p className="mt-3 text-center font-note text-lg leading-snug text-muted">Still wondering?<br />Try it. Setup takes a few minutes.</p>
            <Squiggle className="mx-auto mt-3 h-4 w-24 text-accent" />
          </aside>
        </div>
      </Section>

      <section aria-labelledby="cta-h" className="bg-sun">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-5 py-14 text-center md:flex-row md:text-left">
          <MountainFlag className="h-28 w-44 shrink-0 text-ink" />
          <div className="flex-1">
            <h2 id="cta-h" className="font-hand text-4xl font-bold leading-tight md:text-5xl">Your next chapter starts here</h2>
            <p className="mt-2 text-sm md:text-base">Create a free account, add your first subject, and have a plan in a few minutes.</p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Link to="/register" className={`${cta} bg-accent text-on-accent hover:bg-accent-strong`}>Get started free <ArrowRight size={18} /></Link>
            <p className="font-note text-sm" aria-hidden>Small steps, big dreams <Heart className="inline h-3.5 w-3.5" /></p>
          </div>
        </div>
      </section>

      <footer className="bg-surface px-5 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 text-center md:flex-row md:justify-between md:text-left">
          <div><Logo /><p className="mt-1 font-note text-sm text-muted">Plan less. Learn better.</p></div>
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted">
            {[["#features", "Features"], ["#how", "How it works"], ["#faq", "FAQ"]].map(([h, l]) => <a key={h} href={h} className="hover:text-ink hover:underline">{l}</a>)}
            <Link to="/privacy" className="hover:text-ink hover:underline">Privacy & terms</Link>
            <Link to="/login" className="hover:text-ink hover:underline">Log in</Link>
          </nav>
          <Credit className="text-xs text-muted md:text-right" />
        </div>
      </footer>
    </div>
  );
}
