import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  ShieldAlert,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { healthApi } from "../api/services";
import { API_BASE_URL, USE_MOCK } from "../api/client";
import { cx } from "../components/ui";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload & Analyse", icon: Upload },
  { to: "/alerts", label: "Security Alerts", icon: ShieldAlert },
  { to: "/logs", label: "Log Explorer", icon: ScrollText },
  { to: "/toc", alt: "/automata", label: "TOC Automata Lab", icon: FlaskConical },
  { to: "/reports", label: "Reports", icon: FileText },
];

function BackendStatus() {
  const [state, setState] = useState<"checking" | "online" | "error" | "offline">("checking");
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const s = await healthApi.check();
      if (alive) setState(s);
    };
    run();
    const t = setInterval(run, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const map = {
    checking: ["bg-fg-muted", "Checking backend…"],
    online: ["bg-emerald-500", "Backend connected"],
    error: ["bg-amber-500", "Backend reachable, health failed"],
    offline: ["bg-rose-500", "Backend unreachable"],
  } as const;
  const [dot, text] = map[state];
  return (
    <div className="flex items-center gap-2 text-xs text-fg-muted" title={API_BASE_URL || "VITE_API_BASE_URL not set"}>
      <span className={cx("h-2 w-2 shrink-0 rounded-full", dot)} />
      <span className="truncate">{text}</span>
    </div>
  );
}

export default function AppLayout() {
  const { email, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border px-5 py-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast font-display text-base font-bold shadow-sm">
          CT
        </div>
        <div className="min-w-0">
          <div className="font-display text-lg font-bold leading-tight text-fg">CyberTrace</div>
          <div className="text-[11px] font-medium tracking-wide text-fg-muted">Log Pattern Detector</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV.map(({ to, alt, label, icon: Icon }) => {
          const active = location.pathname === to || (alt !== undefined && location.pathname === alt);
          return (
            <NavLink
              key={to}
              to={to}
              className={cx(
                "relative flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                active ? "text-accent" : "text-fg-muted hover:bg-elevated/70 hover:text-fg"
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-accent/30 bg-accent-tint"
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0" />
              <span className="relative z-10">{label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-border px-4 py-4">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg border border-border bg-elevated/60 px-3 py-2 text-xs font-medium text-fg-secondary transition-colors hover:border-accent/50 hover:text-fg"
          aria-label="Toggle light or dark theme"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-3.5 w-3.5 text-accent-soft" /> : <Sun className="h-3.5 w-3.5 text-accent" />}
            {theme === "dark" ? "Dark Plum Mode" : "Light Alabaster Mode"}
          </span>
          <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-fg-muted border border-border">
            {theme === "dark" ? "Dark" : "Light"}
          </span>
        </button>

        <BackendStatus />
        <div className="truncate text-xs text-fg-muted" title={email ?? undefined}>
          {email ?? "Signed in"}
        </div>

        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-fg-secondary transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
        >
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-full bg-canvas text-fg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-surface md:block">
        {sidebar}
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-accent text-accent-contrast font-display text-xs font-bold">
            CT
          </div>
          <span className="font-display text-base font-bold text-fg">CyberTrace</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-lg border border-border bg-elevated p-1.5 text-fg-secondary"
          >
            {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="p-1 text-fg-secondary">
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="absolute inset-y-0 left-0 w-64 border-r border-border bg-surface shadow-xl"
            >
              <button
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 text-fg-muted hover:text-fg"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebar}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="md:pl-64">
        {USE_MOCK && (
          <div className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-xs font-medium text-amber-600 dark:text-amber-300">
            DEMO MODE — all data on screen is sample data for previewing the layout. It is NOT real analysis.
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
