import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi } from "../api/services";
import { tokenStore } from "../api/client";

interface AuthCtx {
  token: string | null;
  email: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => tokenStore.get());
  const [email, setEmail] = useState<string | null>(() => tokenStore.getEmail());

  const logout = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    setEmail(null);
  }, []);

  const login = useCallback(async (e: string, p: string) => {
    const res = await authApi.login(e, p);
    tokenStore.set(res.access_token);
    tokenStore.setEmail(e);
    setToken(res.access_token);
    setEmail(e);
  }, []);

  const register = useCallback(async (e: string, p: string) => {
    await authApi.register(e, p);
  }, []);

  // The API client fires this event when the backend says the token is invalid/expired.
  useEffect(() => {
    const handler = () => logout();
    window.addEventListener("cybertrace:unauthorized", handler);
    return () => window.removeEventListener("cybertrace:unauthorized", handler);
  }, [logout]);

  const value = useMemo(() => ({ token, email, login, register, logout }), [token, email, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
