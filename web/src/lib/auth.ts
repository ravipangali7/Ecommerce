import { FCM_LAST_SENT_TOKEN_KEY } from "@/lib/firebaseWebConfig";

const ACCESS = "Ecommerce_access";
const REFRESH = "Ecommerce_refresh";

/** Prefer localStorage so the session survives browser restarts until explicit logout. */
function readToken(key: string): string | null {
  let v = localStorage.getItem(key);
  if (v) return v;
  const legacy = sessionStorage.getItem(key);
  if (legacy) {
    localStorage.setItem(key, legacy);
    sessionStorage.removeItem(key);
  }
  return legacy;
}

export function getAccessToken(): string | null {
  return readToken(ACCESS);
}

export function getRefreshToken(): string | null {
  return readToken(REFRESH);
}

export function setAccessToken(access: string): void {
  localStorage.setItem(ACCESS, access);
  sessionStorage.removeItem(ACCESS);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(ACCESS, access);
  localStorage.setItem(REFRESH, refresh);
  sessionStorage.removeItem(ACCESS);
  sessionStorage.removeItem(REFRESH);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
  sessionStorage.removeItem(ACCESS);
  sessionStorage.removeItem(REFRESH);
  localStorage.removeItem(FCM_LAST_SENT_TOKEN_KEY);
}

export function isAuthenticated(): boolean {
  return !!(getAccessToken() || getRefreshToken());
}

/** Decode JWT payload (SimpleJWT access token). */
export function parseAccessTokenPayload(): { role?: string; email?: string } | null {
  const token = getAccessToken();
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as { role?: string; email?: string };
  } catch {
    return null;
  }
}

/** Role claim on the current access token, if any. */
export function getSessionRole(): string | null {
  const r = parseAccessTokenPayload()?.role;
  return typeof r === "string" && r ? r : null;
}

/** Storefront customer APIs (wishlist, etc.) require role `customer`; admins get 403 otherwise. */
export function isCustomerSession(): boolean {
  return isAuthenticated() && getSessionRole() === "customer";
}
