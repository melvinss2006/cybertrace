// ALL backend paths live here. These are PROPOSED paths based on the project plan.
// Person 1 must confirm them. If a path differs, change ONLY this file.

export const ENDPOINTS = {
  health: "/health",

  authRegister: "/api/v1/auth/register",
  authLogin: "/api/v1/auth/login",

  uploads: "/api/v1/uploads",
  analyses: "/api/v1/analyses",
  analysis: (id: string | number) => `/api/v1/analyses/${id}`,
  analysisReport: (id: string | number) => `/api/v1/analyses/${id}/report`,

  dashboard: "/api/v1/dashboard",

  alerts: "/api/v1/alerts",
  alert: (id: string | number) => `/api/v1/alerts/${id}`,
  alertNotes: (id: string | number) => `/api/v1/alerts/${id}/notes`,

  logs: "/api/v1/logs",

  rules: "/api/v1/rules",
  rulesTest: "/api/v1/rules/test",
  detectExplain: "/api/v1/detect/explain",

  automataPatterns: "/api/v1/automata/patterns",
  automatonDefinition: (id: string) => `/api/v1/automata/${id}`,
  automataSimulate: "/api/v1/automata/simulate",
};
