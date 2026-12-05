import axios from "axios";
import { mockAdapter } from "../dev/mockAdapter";

// The backend address comes from the environment (.env), never hardcoded.
export const API_BASE_URL: string =
  ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").replace(/\/$/, "");

const TOKEN_KEY = "cybertrace_token";
const EMAIL_KEY = "cybertrace_email";

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* ignore */
    }
  },
  getEmail(): string | null {
    try {
      return localStorage.getItem(EMAIL_KEY);
    } catch {
      return null;
    }
  },
  setEmail(email: string) {
    try {
      localStorage.setItem(EMAIL_KEY, email);
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(EMAIL_KEY);
    } catch {
      /* ignore */
    }
  },
};

// DEV ONLY: VITE_USE_MOCK=true makes the app use fake sample data (see src/dev/mockAdapter.ts).
export const USE_MOCK: boolean = (import.meta.env.VITE_USE_MOCK as string | undefined) === "true";

export const api = axios.create({ baseURL: API_BASE_URL, timeout: 60000 });
if (USE_MOCK) api.defaults.adapter = mockAdapter;

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url: string = err?.config?.url ?? "";
    if (err?.response?.status === 401 && !url.includes("/auth/")) {
      tokenStore.clear();
      window.dispatchEvent(new Event("cybertrace:unauthorized"));
    }
    return Promise.reject(err);
  }
);

/** Turn any error into a readable sentence for the user. */
export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return API_BASE_URL
        ? `Cannot reach the backend at ${API_BASE_URL}. Check that the server is running and that CORS allows this site.`
        : "VITE_API_BASE_URL is not set. Copy .env.example to .env, set the backend URL, then restart the dev server.";
    }
    const d = err.response.data as any;
    if (d && typeof d === "object" && !(d instanceof Blob)) {
      if (typeof d.detail === "string") return d.detail;
      if (Array.isArray(d.detail))
        return d.detail.map((x: any) => x?.msg ?? JSON.stringify(x)).join("; ");
      if (typeof d.message === "string") return d.message;
    }
    return `Request failed (${err.response.status} ${err.response.statusText || ""})`.trim();
  }
  return err instanceof Error ? err.message : "Unexpected error";
}

/** Error messages for blob (file download) requests come back as a Blob. */
export async function blobErrorMessage(err: unknown): Promise<string> {
  if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      const parsed = JSON.parse(await err.response.data.text());
      if (typeof parsed.detail === "string") return parsed.detail;
    } catch {
      /* fall through */
    }
  }
  return errorMessage(err);
}
