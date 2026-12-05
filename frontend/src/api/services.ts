import { api } from "./client";
import { ENDPOINTS } from "./endpoints";
import type {
  Alert,
  AlertFilters,
  AlertNote,
  AlertStatus,
  Analysis,
  AutomatonDefinition,
  AutomatonPattern,
  DashboardData,
  DetectionRule,
  FileUploadResponse,
  LogEntry,
  LogFilters,
  Paged,
  PipelineResult,
  RuleMatchResult,
  SimulationResult,
  TokenResponse,
} from "../types";

/** Accepts either a bare array or { items | results | data: [...] }. */
function unwrapList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    for (const k of ["items", "results", "data"]) {
      if (Array.isArray(o[k])) return o[k] as T[];
    }
  }
  return [];
}

/** Remove empty filter values so they are not sent to the backend. */
function clean(params: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && v !== false) out[k] = v;
  }
  return out;
}

export const authApi = {
  async register(email: string, password: string) {
    await api.post(ENDPOINTS.authRegister, { email, password });
  },
  async login(email: string, password: string): Promise<TokenResponse> {
    const { data } = await api.post<TokenResponse>(ENDPOINTS.authLogin, { email, password });
    return data;
  },
};

export const healthApi = {
  async check(): Promise<"online" | "error" | "offline"> {
    try {
      await api.get(ENDPOINTS.health, { timeout: 6000 });
      return "online";
    } catch (e: any) {
      return e?.response ? "error" : "offline";
    }
  },
};

export const uploadsApi = {
  async upload(file: File, onProgress?: (pct: number) => void): Promise<FileUploadResponse> {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post<FileUploadResponse>(ENDPOINTS.uploads, form, {
      onUploadProgress: (e) => {
        if (e.total && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
    return data;
  },
};

export const analysesApi = {
  async start(fileId: number | string): Promise<Analysis> {
    const { data } = await api.post<Analysis>(ENDPOINTS.analyses, { file_id: fileId });
    return data;
  },
  async get(id: number | string): Promise<Analysis> {
    const { data } = await api.get<Analysis>(ENDPOINTS.analysis(id));
    return data;
  },
  async list(): Promise<Analysis[]> {
    const { data } = await api.get(ENDPOINTS.analyses);
    return unwrapList<Analysis>(data);
  },
  async downloadReport(id: number | string): Promise<{ blob: Blob; filename: string }> {
    const res = await api.get(ENDPOINTS.analysisReport(id), { responseType: "blob" });
    const type = String(res.headers["content-type"] ?? "");
    if (!type.includes("pdf")) throw new Error("The server did not return a PDF file.");
    const cd = String(res.headers["content-disposition"] ?? "");
    const m = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
    return {
      blob: res.data as Blob,
      filename: m ? decodeURIComponent(m[1]) : `cybertrace-report-${id}.pdf`,
    };
  },
};

export const dashboardApi = {
  async get(): Promise<DashboardData> {
    const { data } = await api.get<DashboardData>(ENDPOINTS.dashboard);
    return data;
  },
};

export const alertsApi = {
  async list(filters: AlertFilters): Promise<Alert[]> {
    const { data } = await api.get(ENDPOINTS.alerts, { params: clean({ ...filters }) });
    return unwrapList<Alert>(data);
  },
  async get(id: number | string): Promise<Alert> {
    const { data } = await api.get<Alert>(ENDPOINTS.alert(id));
    return data;
  },
  async setStatus(id: number | string, status: AlertStatus): Promise<Alert> {
    const { data } = await api.patch<Alert>(ENDPOINTS.alert(id), { status });
    return data;
  },
  async addNote(id: number | string, note: string): Promise<AlertNote> {
    const { data } = await api.post<AlertNote>(ENDPOINTS.alertNotes(id), { note });
    return data;
  },
};

export const logsApi = {
  async search(filters: LogFilters): Promise<Paged<LogEntry>> {
    const { data } = await api.get(ENDPOINTS.logs, { params: clean({ ...filters }) });
    const items = unwrapList<LogEntry>(data);
    const total =
      data && typeof data === "object" && typeof (data as any).total === "number"
        ? (data as any).total
        : undefined;
    return { items, total };
  },
};

export const rulesApi = {
  async list(): Promise<DetectionRule[]> {
    const { data } = await api.get(ENDPOINTS.rules);
    return unwrapList<DetectionRule>(data);
  },
  async test(text: string, ruleId?: string): Promise<RuleMatchResult[]> {
    const { data } = await api.post(ENDPOINTS.rulesTest, {
      text,
      ...(ruleId ? { rule_id: ruleId } : {}),
    });
    return unwrapList<RuleMatchResult>(data && (data as any).results ? (data as any).results : data);
  },
  async explain(text: string, ruleId?: string): Promise<PipelineResult> {
    const { data } = await api.post<PipelineResult>(ENDPOINTS.detectExplain, {
      text,
      ...(ruleId ? { rule_id: ruleId } : {}),
    });
    return data;
  },
};

export const automataApi = {
  async patterns(): Promise<AutomatonPattern[]> {
    const { data } = await api.get(ENDPOINTS.automataPatterns);
    return unwrapList<AutomatonPattern>(data);
  },
  async definition(id: string): Promise<AutomatonDefinition> {
    const { data } = await api.get<AutomatonDefinition>(ENDPOINTS.automatonDefinition(id));
    return data;
  },
  async simulate(patternId: string, input: string): Promise<SimulationResult> {
    const { data } = await api.post<SimulationResult>(ENDPOINTS.automataSimulate, {
      pattern_id: patternId,
      input,
    });
    return data;
  },
};
