/**
 * JSON API client — default base https://api.facialfantasy.com/api (JWT Bearer).
 */
import { clearTokens, getAccessToken, getRefreshToken, setAccessToken, setTokens } from "@/lib/auth";
import { getSessionCartId } from "@/lib/sessionCart";

const DEFAULT_API_BASE = "https://api.facialfantasy.com/api";

const trimSlash = (s: string) => s.replace(/\/$/, "");

export function getApiBase(): string {
  const env = import.meta.env.VITE_API_BASE as string | undefined;
  if (env && env.trim()) return trimSlash(env.trim());
  return DEFAULT_API_BASE;
}

export function apiUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBase();
  const pathNoApi = p.startsWith("/api/") ? p.slice(4) : p.startsWith("api/") ? `/${p.slice(4)}` : p;
  const normalized = pathNoApi.startsWith("/") ? pathNoApi : `/${pathNoApi}`;
  return `${base}${normalized}`;
}

function authHeaders(): HeadersInit {
  const t = getAccessToken();
  if (!t) return {};
  return { Authorization: `Bearer ${t}` };
}

function cartGuestHeaders(path: string): HeadersInit {
  const lower = path.toLowerCase();
  const needsGuest = lower.includes("/cart") || lower.includes("/checkout");
  if (!needsGuest || getAccessToken()) return {};
  return { "X-Session-Id": getSessionCartId() };
}

function parseApiErrorMessage(payload: unknown): string {
  if (!payload) return "";
  if (typeof payload === "string") return payload;
  if (Array.isArray(payload)) {
    const messages = payload.map(parseApiErrorMessage).filter(Boolean);
    return messages.join("\n");
  }
  if (typeof payload !== "object") return "";
  const obj = payload as Record<string, unknown>;

  if (typeof obj.detail === "string" && obj.detail.trim()) {
    return obj.detail.trim();
  }

  const preferredKeys = ["message", "error", "non_field_errors"];
  for (const key of preferredKeys) {
    const msg = parseApiErrorMessage(obj[key]);
    if (msg) return msg;
  }

  const fieldMessages = Object.entries(obj)
    .filter(([k]) => !["detail", "message", "error"].includes(k))
    .map(([field, val]) => {
      const msg = parseApiErrorMessage(val);
      if (!msg) return "";
      const fieldLabel = field.replace(/[_-]+/g, " ").trim();
      return fieldLabel ? `${fieldLabel}: ${msg}` : msg;
    })
    .filter(Boolean);

  return fieldMessages.join("\n");
}

async function resolveApiErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return "";
    try {
      const parsed = JSON.parse(text) as unknown;
      return parseApiErrorMessage(parsed) || text;
    } catch {
      return text;
    }
  } catch {
    return "";
  }
}

async function tryRefresh(): Promise<boolean> {
  const r = getRefreshToken();
  if (!r) return false;
  try {
    const res = await fetch(apiUrl("/auth/token/refresh/"), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: r }),
    });
    if (!res.ok) {
      clearTokens();
      return false;
    }
    const data = (await res.json()) as { access: string };
    if (data.access) {
      setAccessToken(data.access);
      return true;
    }
    return false;
  } catch {
    clearTokens();
    return false;
  }
}

/** After a browser restart, refresh access when it is missing or near expiry. */
export async function bootstrapAuth(): Promise<void> {
  if (!getRefreshToken()) return;
  const access = getAccessToken();
  if (access) {
    try {
      const payload = JSON.parse(atob(access.split(".")[1])) as { exp?: number };
      if (payload.exp && Date.now() < (payload.exp - 60) * 1000) return;
    } catch {
      /* fall through */
    }
  }
  await tryRefresh();
}

export type ApiQueryValue = string | number | boolean | undefined | null;
export type ApiQueryParams = Record<string, ApiQueryValue>;

function withQuery(path: string, query?: ApiQueryParams): string {
  if (!query) return path;
  const entries = Object.entries(query).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  ) as [string, ApiQueryValue][];
  if (!entries.length) return path;
  const u = new URLSearchParams();
  for (const [k, v] of entries) u.set(k, String(v));
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}${u.toString()}`;
}

async function apiFetch<T>(
  path: string,
  init: RequestInit & { json?: unknown; query?: ApiQueryParams } = {},
  didRefresh = false,
): Promise<T> {
  const { json, query, headers: hdr, ...rest } = init;
  const pathWithQuery = query ? withQuery(path, query) : path;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(cartGuestHeaders(path) as Record<string, string>),
    ...(authHeaders() as Record<string, string>),
    ...(hdr as Record<string, string>),
  };
  const body = json !== undefined ? JSON.stringify(json) : rest.body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
  } else if (typeof FormData !== "undefined" && body instanceof FormData) {
    delete headers["Content-Type"];
  }
  const res = await fetch(apiUrl(pathWithQuery), {
    credentials: "omit",
    ...rest,
    headers,
    body,
  });
  if (res.status === 401 && !didRefresh && getRefreshToken()) {
    const ok = await tryRefresh();
    if (ok) return apiFetch<T>(path, init, true);
  }
  if (!res.ok) {
    const message = await resolveApiErrorMessage(res);
    throw new Error(message || res.statusText || "Something went wrong. Please try again.");
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string, init?: RequestInit & { query?: ApiQueryParams }): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "GET" });
}

export async function apiPost<T>(path: string, body: unknown, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "POST", json: body });
}

export async function apiPatch<T>(path: string, body: unknown, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "PATCH", json: body });
}

export async function apiPut<T>(path: string, body: unknown, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "PUT", json: body });
}

export async function apiDelete<T>(path: string, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "DELETE" });
}

/** multipart/form-data (do not set Content-Type manually). */
export async function apiPostForm<T>(path: string, form: FormData, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "POST", body: form });
}

export async function apiPatchForm<T>(path: string, form: FormData, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "PATCH", body: form });
}

export async function apiPutForm<T>(path: string, form: FormData, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: "PUT", body: form });
}

/** Login stores tokens from response. */
export async function apiLogin(email: string, password: string): Promise<void> {
  const data = await apiFetch<{ access: string; refresh: string }>("/auth/login/", {
    method: "POST",
    json: { email, password },
  });
  setTokens(data.access, data.refresh);
  void import("@/lib/firebaseMessaging").then(m => m.registerWebPushToken());
  try {
    await apiPost<{ merged?: number }>("/cart/merge/", {});
  } catch {
    /* guest cart merge optional */
  }
}

export async function apiGoogleLogin(payload: {
  email: string;
  googleId: string;
  firstName?: string;
  lastName?: string;
}): Promise<void> {
  const data = await apiFetch<{ access: string; refresh: string }>("/auth/google/", {
    method: "POST",
    json: payload,
  });
  setTokens(data.access, data.refresh);
  void import("@/lib/firebaseMessaging").then(m => m.registerWebPushToken());
  try {
    await apiPost<{ merged?: number }>("/cart/merge/", {});
  } catch {
    /* guest cart merge optional */
  }
}

export type ForgotPasswordResult = {
  detail: string;
  requireChannelSelection?: boolean;
  availableChannels?: Array<"email" | "phone">;
  channel?: "email" | "phone";
  maskedDestination?: string;
  otpSession?: string;
  /** Raw SMS gateway payload when channel is phone (success or failure). */
  sms_response?: { http_status: number | null; body: string; error?: string };
};

export async function apiForgotPassword(identifier: string, channel?: "email" | "phone"): Promise<ForgotPasswordResult> {
  return apiFetch<ForgotPasswordResult>("/auth/forgot-password/", {
    method: "POST",
    json: { identifier, channel },
  });
}

export async function apiVerifyResetOtp(otpSession: string, otp: string): Promise<{ detail: string; resetToken: string }> {
  return apiFetch<{ detail: string; resetToken: string }>("/auth/verify-reset-otp/", {
    method: "POST",
    json: { otpSession, otp },
  });
}

export async function apiResetPassword(resetToken: string, password: string): Promise<{ detail: string }> {
  return apiFetch<{ detail: string }>("/auth/reset-password/", {
    method: "POST",
    json: { resetToken, password },
  });
}

export function apiLogout(): void {
  clearTokens();
}
