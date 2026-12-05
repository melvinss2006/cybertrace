import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { healthApi } from "../api/services";
import { API_BASE_URL, USE_MOCK } from "../api/client";
import { cx } from "../components/ui";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload & Analyse", icon: Upload },
  { to: "/alerts", label: "Security Alerts", icon: ShieldAlert },
  { to: "/logs", label: "Log Explorer", icon: ScrollText },
  { to: "/toc", label: "TOC Automata Lab", icon: FlaskConical },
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
    checking: ["bg-slate-500", "Checking backend…"],
    online: ["bg-emerald-400", "Backend connected"],
    error: ["bg-amber-400", "Backend reachable, health check failed"],
    offline: ["bg-red-400", "Backend unreachable"],
  } as const;
  const [dot, text] = map[state];
  return (
    <div className="flex items-start gap-2 text-xs text-slate-400" title={API_BASE_URL || "VITE_API_BASE_URL not set"}>
      <span className={cx("mt-1 h-2 w-2 shrink-0 rounded-full", dot)} />
      <span>{text}</span>
    </div>
  );
}

export default function AppLayout() {
  const { email, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-ink-600 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded bg-accent/15 font-mono text-sm font-semibold text-accent">
          CT
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-50">CyberTrace</div>
          <div className="text-[11px] text-slate-500">Log Pattern Detector</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cx(
                "flex items-center gap-3 rounded px-3 py-2 text-sm transition-colors",
                isActive
                  ? "bg-accent/10 text-accent"
                  : "text-slate-400 hover:bg-ink-700 hover:text-slate-100"
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t border-ink-600 px-5 py-4">
        <BackendStatus />
        <div className="truncate text-xs text-slate-500">{email ?? "Signed in"}</div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-2 rounded border border-ink-600 px-3 py-2 text-sm text-slate-300 hover:border-red-400/50 hover:text-red-300"
        >
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-full">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-ink-600 bg-ink-900 md:block">
        {sidebar}
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-ink-600 bg-ink-900 px-4 py-3 md:hidden">
        <span className="text-sm font-semibold text-slate-50">CyberTrace</span>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="text-slate-300">
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 border-r border-ink-600 bg-ink-900">
            <button
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3 text-slate-400"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <main className="md:pl-60">
        {USE_MOCK && (
          <div className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-xs font-medium text-amber-300">
            DEMO MODE — all data on screen is sample data for previewing the layout. It is NOT real analysis.
          </div>
        )}
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
