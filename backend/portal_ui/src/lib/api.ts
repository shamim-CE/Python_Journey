const API_BASE = "";
const TOKEN_KEY = "portal_auth_token";

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }

  return data as T;
}

function extractArray(data: any, keys: string[]): any[] {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return [];
}

export const portalApi = {
  getDentists: async () => {
    const data = await apiRequest<any>("/api/dentists").catch(() => []);
    return extractArray(data, ["dentists", "data", "items"]);
  },
  getAppointments: async (params = "") => {
    const data = await apiRequest<any>(`/api/appointments${params}`).catch(() => []);
    return extractArray(data, ["appointments", "data", "items"]);
  },
  createAppointment: (payload: Record<string, any>) =>
    apiRequest<any>("/api/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPatients: async () => {
    const data = await apiRequest<any>("/api/patients").catch(() => []);
    return extractArray(data, ["patients", "data", "items"]);
  },
  getPatientPortalData: (patientId: number | string) =>
    apiRequest<any>(`/api/portal/patient/${patientId}`),
  getInvoices: async (patientId?: number | string) => {
    const url = patientId ? `/api/invoices?patient_id=${patientId}` : "/api/invoices";
    const data = await apiRequest<any>(url).catch(() => []);
    return extractArray(data, ["invoices", "data", "items"]);
  },
};