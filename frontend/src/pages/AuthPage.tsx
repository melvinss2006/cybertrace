import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { errorMessage, USE_MOCK } from "../api/client";
import { Button, InlineError, inputCls } from "../components/ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { token, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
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
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded bg-accent/15 font-mono text-lg font-semibold text-accent">
            CT
          </div>
          <h1 className="text-xl font-semibold text-slate-50">CyberTrace</h1>
          <p className="mt-1 text-sm text-slate-400">Cybersecurity log pattern detector</p>
          {USE_MOCK && (
            <p className="mt-3 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs text-amber-300">
              DEMO MODE: any email and password will sign you in. Sample data only.
            </p>
          )}
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          className="space-y-4 rounded-md border border-ink-600 bg-ink-800 p-6 shadow-lg"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {isRegister ? "Create your account" : "Sign in to your account"}
          </h2>

          {apiError && <InlineError message={apiError} />}

          <div>
            <label htmlFor="email" className="mb-1 block text-sm text-slate-300">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            {errors.email && <p className="mt-1 text-xs text-red-400">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm text-slate-300">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                className={inputCls + " pr-10"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-200"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className="mt-1 text-xs text-red-400">{errors.password}</p>}
          </div>

          {isRegister && (
            <div>
              <label htmlFor="confirm" className="mb-1 block text-sm text-slate-300">
                Confirm password
              </label>
              <input
                id="confirm"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                className={inputCls}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {errors.confirm && <p className="mt-1 text-xs text-red-400">{errors.confirm}</p>}
            </div>
          )}

          <Button type="submit" variant="primary" loading={loading} className="w-full">
            {isRegister ? "Create account" : "Sign in"}
          </Button>

          <p className="text-center text-sm text-slate-400">
            {isRegister ? (
              <>
                Already have an account?{" "}
                <Link to="/login" className="text-accent hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to CyberTrace?{" "}
                <Link to="/register" className="text-accent hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
}
