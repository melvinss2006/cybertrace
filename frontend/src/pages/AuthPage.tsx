import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { errorMessage, USE_MOCK } from "../api/client";
import { Button, InlineError, cx, inputCls } from "../components/ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { token, login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (token) return <Navigate to={from} replace />;

  function validate() {
    const e: typeof errors = {};
    if (!EMAIL_RE.test(email.trim())) e.email = "Enter a valid email address.";
    if (password.length < (isRegister ? 8 : 1))
      e.password = isRegister ? "Password must be at least 8 characters." : "Enter your password.";
    if (isRegister && confirm !== password) e.confirm = "Passwords do not match.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setApiError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      const mail = email.trim();
      if (isRegister) await register(mail, password);
      await login(mail, password);
      navigate(from, { replace: true });
    } catch (err) {
      setApiError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="retro-backdrop relative flex min-h-full items-center justify-center overflow-hidden px-4 py-12">
      {/* Subtle animated geometric rings */}
      <motion.div
        aria-hidden
        animate={{ rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
        className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full border border-dashed border-accent/25"
      />
      <motion.div
        aria-hidden
        animate={{ rotate: -360 }}
        transition={{ duration: 80, repeat: Infinity, ease: "linear" }}
        className="pointer-events-none absolute -bottom-44 -left-40 h-[32rem] w-[32rem] rounded-full border border-accent/15"
      />

      {/* Top-right theme switch */}
      <motion.button
        type="button"
        onClick={toggleTheme}
        whileTap={{ scale: 0.94 }}
        aria-label="Toggle theme"
        className="absolute right-5 top-5 z-20 inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3.5 py-1.5 text-xs font-medium text-fg-secondary shadow-sm backdrop-blur transition-colors hover:border-accent/50 hover:text-fg"
      >
        {theme === "dark" ? (
          <Moon className="h-3.5 w-3.5 text-accent-soft" />
        ) : (
          <Sun className="h-3.5 w-3.5 text-accent" />
        )}
        {theme === "dark" ? "Dark Plum" : "Light Alabaster"}
      </motion.button>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 26 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-7 text-center">
          <motion.div
            whileHover={{ scale: 1.06, rotate: -2 }}
            whileTap={{ scale: 0.95 }}
            className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-contrast shadow-[0_8px_28px_rgba(139,92,246,0.35)] font-display text-2xl font-bold"
          >
            CT
          </motion.div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            CyberTrace
          </h1>
          <p className="mt-1.5 text-sm text-fg-muted">
            Deterministic Log Pattern &amp; Automata Analysis
          </p>
          {USE_MOCK && (
            <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-300">
              DEMO MODE: any email and password will sign you in. Sample data only.
            </p>
          )}
        </div>

        {/* Mode Pill Switcher */}
        <div className="mb-4 grid grid-cols-2 rounded-xl border border-border bg-surface/80 p-1 backdrop-blur">
          <Link
            to="/login"
            className={cx(
              "relative rounded-lg py-2 text-center text-xs font-semibold transition-colors",
              !isRegister ? "text-accent-contrast" : "text-fg-muted hover:text-fg"
            )}
          >
            {!isRegister && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-lg bg-accent shadow-sm"
              />
            )}
            <span className="relative z-10">Sign in</span>
          </Link>
          <Link
            to="/register"
            className={cx(
              "relative rounded-lg py-2 text-center text-xs font-semibold transition-colors",
              isRegister ? "text-accent-contrast" : "text-fg-muted hover:text-fg"
            )}
          >
            {isRegister && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-lg bg-accent shadow-sm"
              />
            )}
            <span className="relative z-10">Create account</span>
          </Link>
        </div>

        <motion.form
          onSubmit={onSubmit}
          noValidate
          layout
          className="space-y-4 rounded-2xl border border-border bg-surface/95 p-7 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center justify-between border-b border-border/70 pb-3.5">
            <div>
              <h2 className="font-display text-xl font-bold text-fg">
                {isRegister ? "Create analyst account" : "Welcome back"}
              </h2>
              <p className="mt-0.5 text-xs text-fg-muted">
                {isRegister
                  ? "Register to upload logs and inspect alerts"
                  : "Sign in to access your analyses and reports"}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-tint text-accent">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>

          <AnimatePresence>
            {apiError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                <InlineError message={apiError} />
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
            >
              Email address
            </label>
            <div className="relative">
              <Mail
                className={cx(
                  "pointer-events-none absolute left-3 top-2.5 h-4 w-4 transition-colors",
                  focusedField === "email" ? "text-accent" : "text-fg-muted"
                )}
              />
              <input
                id="email"
                type="email"
                autoComplete="email"
                onFocus={() => setFocusedField("email")}
                onBlur={() => setFocusedField(null)}
                className={inputCls + " pl-9"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="analyst@example.com"
              />
            </div>
            {errors.email && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-1.5 text-xs font-medium text-rose-500"
              >
                {errors.email}
              </motion.p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className={cx(
                  "pointer-events-none absolute left-3 top-2.5 h-4 w-4 transition-colors",
                  focusedField === "password" ? "text-accent" : "text-fg-muted"
                )}
              />
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                onFocus={() => setFocusedField("password")}
                onBlur={() => setFocusedField(null)}
                className={inputCls + " pl-9 pr-10"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 px-3 text-fg-muted transition-colors hover:text-fg"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-1.5 text-xs font-medium text-rose-500"
              >
                {errors.password}
              </motion.p>
            )}
          </div>

          <AnimatePresence>
            {isRegister && (
              <motion.div
                key="confirm-field"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <label
                  htmlFor="confirm"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className={cx(
                      "pointer-events-none absolute left-3 top-2.5 h-4 w-4 transition-colors",
                      focusedField === "confirm" ? "text-accent" : "text-fg-muted"
                    )}
                  />
                  <input
                    id="confirm"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    onFocus={() => setFocusedField("confirm")}
                    onBlur={() => setFocusedField(null)}
                    className={inputCls + " pl-9"}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
                {errors.confirm && (
                  <p className="mt-1.5 text-xs font-medium text-rose-500">{errors.confirm}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <Button type="submit" variant="primary" loading={loading} className="w-full py-2.5">
            {isRegister ? "Create account" : "Sign in"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </motion.form>
      </motion.div>
    </div>
  );
}
