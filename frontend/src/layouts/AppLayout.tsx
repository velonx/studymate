import clsx from "clsx";
import { LogOut, Menu, Moon, Search, Sun } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { InstallAppButton } from "../components/InstallAppButton";
import { OfflineBanner } from "../components/OfflineBanner";
import { FocusDock } from "../features/focus/FocusDock";
import { Credit } from "../components/ui/Credit";
import { SearchBox } from "../components/SearchBox";
import { Avatar } from "../components/ui/Avatar";
import { Dialog } from "../components/ui/Dialog";
import { Logo } from "../components/ui/Logo";
import { useLogout, useMe, useUpdateAccount } from "../features/auth/useAuth";
import { DARK_THEMES } from "../lib/theme";
import { ACCOUNT_NAV, LEARNING_NAV, type NavItem } from "./nav";

const TITLES: Record<string, string> = Object.fromEntries([...LEARNING_NAV, ...ACCOUNT_NAV].map((n) => [n.to, n.label]));

function SideLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        clsx(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
          isActive ? "bg-nav-active font-semibold text-ink" : "text-muted hover:bg-panel hover:text-ink",
        )
      }
    >
      <item.icon size={18} strokeWidth={2} />
      {item.label}
    </NavLink>
  );
}

export function AppLayout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const update = useUpdateAccount();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  if (!me) return null;

  const dark = DARK_THEMES.includes(me.preferences.theme);
  const toggleDark = () => update.mutate({ preferences: { theme: dark ? "sunny" : "dark_focus" } });
  const signOut = () => logout.mutate(undefined, { onSettled: () => navigate("/login") });

  return (
    <div className="min-h-dvh p-0 lg:p-3 2xl:p-4">
      <div className="mx-auto flex min-h-dvh max-w-[2400px] overflow-hidden bg-surface lg:min-h-[calc(100dvh-1.5rem)] lg:rounded-[28px] 2xl:min-h-[calc(100dvh-2rem)] lg:shadow-[0_20px_60px_-30px_rgba(0,0,0,.35)]">
        {/* Sidebar (desktop) */}
        <aside className="dashed-x order-first hidden w-64 shrink-0 flex-col border-l-0 px-5 py-7 lg:flex 2xl:w-72" style={{ borderRight: "2px dashed var(--line)" }}>
          <Logo className="px-2" />
          <div className="mt-8 flex flex-col items-center text-center">
            <Avatar name={me.profile.full_name} src={me.profile.avatar_url} size={64} />
            <p className="mt-3 font-display text-lg font-bold">{me.profile.full_name}</p>
            <p className="text-xs text-muted">{me.profile.course || "Student"}</p>
          </div>
          <hr className="my-6 border-hairline" />
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Learning</p>
          <nav className="space-y-0.5" aria-label="Learning">
            {LEARNING_NAV.map((item) => <SideLink key={item.to} item={item} />)}
          </nav>
          <hr className="my-5 border-hairline" />
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Account</p>
          <nav className="space-y-0.5" aria-label="Account">
            {ACCOUNT_NAV.map((item) => <SideLink key={item.to} item={item} />)}
          </nav>
          <div className="mt-auto space-y-0.5">
            <InstallAppButton className="w-full rounded-xl px-3 py-2.5 hover:bg-panel" />
            <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-panel">
              <LogOut size={18} /> Sign out
            </button>
            <Credit className="px-3 pt-3 text-[11px] leading-snug text-muted" />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 border-b border-hairline px-4 py-4 sm:px-7">
            <div className="lg:hidden"><Logo /></div>
            <h1 className="hidden font-display text-2xl font-bold lg:block">{TITLES[`/${pathname.split("/")[1]}`] ?? "StudyMate"}</h1>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <SearchBox className="hidden w-72 md:block" />
              <button type="button" onClick={() => setSearchOpen(true)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-panel md:hidden" aria-label="Search">
                <Search size={20} />
              </button>
              <button onClick={toggleDark} className="grid h-11 w-11 place-items-center rounded-full hover:bg-panel" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
                {dark ? <Sun size={20} /> : <Moon size={20} />}
              </button>
              <NavLink to="/settings" className="lg:hidden" aria-label="Profile">
                <Avatar name={me.profile.full_name} src={me.profile.avatar_url} size={36} />
              </NavLink>
            </div>
          </header>
          <OfflineBanner />
          <FocusDock />
          <main className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Bottom navigation (mobile / tablet) */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex justify-around rounded-2xl border-[1.5px] border-line bg-surface px-1 py-1.5 shadow-[0_3px_0_var(--line)] lg:hidden"
      >
        {LEARNING_NAV.filter((n) => n.mobile).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              clsx("flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium", isActive ? "bg-nav-active text-ink" : "text-muted")
            }
          >
            <item.icon size={20} />
            {item.short ?? item.label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-haspopup="dialog"
          className={clsx(
            "flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium",
            [...LEARNING_NAV, ...ACCOUNT_NAV].some((n) => !n.mobile && pathname.startsWith(n.to)) ? "bg-nav-active text-ink" : "text-muted",
          )}
        >
          <Menu size={20} />
          More
        </button>
      </nav>

      <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={me.profile.full_name} src={me.profile.avatar_url} size={44} />
          <div className="min-w-0">
            <p className="truncate font-display font-bold">{me.profile.full_name}</p>
            <p className="truncate text-xs text-muted">{me.email}</p>
          </div>
        </div>
        <nav aria-label="All pages" className="grid grid-cols-2 gap-2">
          {[...LEARNING_NAV, ...ACCOUNT_NAV].filter((n) => !n.mobile).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                clsx("flex min-h-12 items-center gap-2.5 rounded-xl border-[1.5px] px-3 py-2 text-sm font-medium", isActive ? "border-line bg-nav-active" : "border-hairline hover:border-line")
              }
            >
              <item.icon size={18} className="shrink-0" />
              <span className="leading-tight">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <InstallAppButton onDone={() => setMenuOpen(false)} className="mt-4 min-h-12 w-full justify-center rounded-xl border-[1.5px] border-line bg-sun" />
        <button type="button" onClick={() => { setMenuOpen(false); signOut(); }} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-line text-sm font-semibold hover:bg-panel">
          <LogOut size={18} /> Sign out
        </button>
        <Credit className="mt-4 text-center text-[11px] text-muted" />
      </Dialog>

      <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} title="Search">
        <div className="min-h-72">
          <SearchBox autoFocus onNavigate={() => setSearchOpen(false)} />
        </div>
      </Dialog>
    </div>
  );
}
