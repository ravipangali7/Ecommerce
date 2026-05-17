import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGoogleLogin, apiLogin } from "@/lib/api";
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from "@/config/googleAuth";

type GoogleCredentialPayload = {
  sub: string;
  email: string;
  given_name?: string;
  family_name?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: {
              type?: string;
              theme?: string;
              size?: string;
              text?: string;
              shape?: string;
              width?: number;
            }
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

function decodeGoogleCredential(credential: string): GoogleCredentialPayload | null {
  try {
    const [, payload] = credential.split(".");
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(normalized)
        .split("")
        .map(c => `%${(`00${c.charCodeAt(0).toString(16)}`).slice(-2)}`)
        .join("")
    );
    return JSON.parse(json) as GoogleCredentialPayload;
  } catch {
    return null;
  }
}

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: { pathname: string } } };
  const from = location.state?.from?.pathname || "/account";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [googleReady, setGoogleReady] = useState(false);
  const googleConfigured = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleInitializedRef = useRef(false);

  const mutation = useMutation({
    mutationFn: () => apiLogin(email.trim(), password),
    onSuccess: () => navigate(from, { replace: true }),
  });
  const googleMutation = useMutation({
    mutationFn: (payload: { email: string; googleId: string; firstName?: string; lastName?: string }) =>
      apiGoogleLogin(payload),
    onSuccess: () => navigate(from, { replace: true }),
  });
  const { mutate: mutateGoogle, isPending: googlePending } = googleMutation;

  useEffect(() => {
    if (!googleConfigured) return;
    const scriptId = "google-identity-services";
    const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
    const initGoogle = () => {
      if (googleInitializedRef.current) return;
      if (!window.google?.accounts?.id) return;
      const mount = googleButtonRef.current;
      if (!mount) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: ({ credential }) => {
          if (!credential) return;
          const profile = decodeGoogleCredential(credential);
          if (!profile?.email || !profile?.sub) return;
          mutateGoogle({
            email: profile.email,
            googleId: profile.sub,
            firstName: profile.given_name || "",
            lastName: profile.family_name || "",
          });
        },
      });
      window.google.accounts.id.renderButton(mount, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: 320,
      });
      googleInitializedRef.current = true;
      setGoogleReady(true);
    };

    if (existing) {
      existing.addEventListener("load", initGoogle, { once: true });
      initGoogle();
      return () => {
        existing.removeEventListener("load", initGoogle);
      };
    }
    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
  }, [googleConfigured, mutateGoogle]);

  return (
    <WebsiteLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div
          className="rounded-3xl p-6 mb-6"
          style={{ background: `linear-gradient(135deg, ${colors.primary} 0%, #111827 100%)` }}
        >
          <h1 className="text-2xl font-bold" style={{ color: colors.white }}>Welcome back</h1>
          <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.85)" }}>
            Sign in to manage your account, orders and rewards.
          </p>
        </div>
        <form
          className="space-y-4 rounded-2xl p-6 shadow-premium"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          onSubmit={e => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          {mutation.isError && (
            <p className="text-sm" style={{ color: colors.error }}>{(mutation.error as Error).message}</p>
          )}
          {googleMutation.isError && (
            <p className="text-sm" style={{ color: colors.error }}>{(googleMutation.error as Error).message}</p>
          )}
          {googlePending && (
            <p className="text-sm" style={{ color: colors.textSecondary }}>Completing Google sign-in…</p>
          )}
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Email</label>
            <input
              type="email"
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Password</label>
            <input
              type="password"
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="text-right">
            <Link to="/forgot-password" className="text-xs font-semibold" style={{ color: colors.primary }}>
              Forgot password?
            </Link>
          </div>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full h-11 rounded-xl text-sm font-semibold"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            {mutation.isPending ? "Signing in…" : "Sign in"}
          </button>
          {googleConfigured && (
            <>
              {!googleReady && (
                <p className="text-xs text-center" style={{ color: colors.textSecondary }}>
                  Loading Google sign-in...
                </p>
              )}
              <div
                ref={googleButtonRef}
                className="w-full flex justify-center min-h-[44px] items-center"
                style={{ opacity: googleReady ? 1 : 0.6 }}
              />
            </>
          )}
        </form>
        <p className="text-sm mt-4 text-center" style={{ color: colors.textSecondary }}>
          New to Ecommerce? <Link to="/register" style={{ color: colors.primary }}>Create your account</Link>
        </p>
      </div>
    </WebsiteLayout>
  );
};

export default LoginPage;
