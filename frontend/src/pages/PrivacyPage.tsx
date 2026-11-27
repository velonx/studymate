import { Link } from "react-router-dom";
import { Logo } from "../components/ui/Logo";
import { Credit } from "../components/ui/Credit";

const SECTIONS: [string, string[]][] = [
  ["What we store", [
    "Your account: name, email, and a securely hashed password (or your Google account ID if you sign in with Google).",
    "What you create: planners, subjects, topics, tasks, notes, mistakes and weekly reviews, the focus sessions you record with the timer (when you started, how long, and what you studied), plus the settings you choose (theme, study times).",
    "Beta feedback you choose to send us.",
  ]],
  ["Who can see it", [
    "Only you. Your study data is private by default; other students can't see or search it.",
    "We don't sell your data or show you ads.",
  ]],
  ["AI features", [
    "If you use “Extract topics” while AI is switched on, the syllabus text you pasted is sent to our AI provider to organise it into topics. Nothing else about you is sent. Without AI, topics are split on our own server.",
    "If you use the AI Study Assistant, your question and recent messages are sent to our AI provider together with a short summary of the planner you choose: your first name, level and course, subject and topic names, progress, today's and overdue tasks, and the first words of a few unmastered mistakes. Your email, notes and full mistake explanations are never sent. The chat is kept only in your browser tab and disappears when you close it or sign out. The assistant can only reply: it can't change your plan.",
    "AI can be wrong. Check important facts with your textbook or teacher.",
  ]],
  ["On your device", [
    "We use only the cookies needed to keep you signed in and protect your account. No tracking or advertising cookies.",
    "To work offline, the app keeps a copy of your plan on your device. It's removed when you sign out.",
  ]],
  ["Your choices", [
    "Download everything you've created at any time (Settings → Your data).",
    "Delete your account at any time (Settings → Security). This permanently removes your data from our database; backups roll over within 14 days.",
  ]],
  ["Students under 18", [
    "StudyMate is for students aged 13 and over. If you're under 13, a parent or guardian must agree for you. If you're under 18, we recommend showing this page to a parent or guardian.",
  ]],
  ["Terms of use", [
    "Use StudyMate for your own studies, keep your login private, and don't try to access anyone else's data.",
    "StudyMate is in beta: features may change, and you should keep your own copy of anything important (Settings → Download my data).",
  ]],
];

export function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-backdrop px-4 py-10">
      <article className="sm-card mx-auto max-w-2xl space-y-6 bg-surface p-6 sm:p-10">
        <Link to="/" aria-label="StudyMate home"><Logo /></Link>
        <div>
          <h1 className="font-display text-3xl font-bold">Privacy & terms</h1>
          <p className="mt-1 text-sm text-muted">The short, plain-language version. Beta · last updated November 2026.</p>
        </div>
        {SECTIONS.map(([title, items]) => (
          <section key={title}>
            <h2 className="font-display text-lg font-bold">{title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              {items.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </section>
        ))}
        <p className="text-sm text-muted">Questions? Signed-in students can reach us from <b>Support</b> in the app.</p>
        <Credit className="border-t border-hairline pt-4 text-xs text-muted" />
      </article>
    </div>
  );
}
