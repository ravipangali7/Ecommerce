import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiPost } from "@/lib/api";
import { setTokens } from "@/lib/auth";
import { registerWebPushToken } from "@/lib/firebaseMessaging";

async function postRegisterMerge(data: { access: string; refresh: string }) {
  setTokens(data.access, data.refresh);
  void registerWebPushToken();
  try {
    await apiPost("/cart/merge/", {});
  } catch {
    /* optional */
  }
}

const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [referralCode, setReferralCode] = useState("");

  useEffect(() => {
    const fromUrl = (searchParams.get("referralCode") || "").trim();
    if (fromUrl) setReferralCode(fromUrl);
  }, [searchParams]);

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<{ access: string; refresh: string }>("/auth/register/", {
        email: email.trim(),
        phone: phone.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        referralCode: referralCode.trim() || undefined,
      }),
    onSuccess: async data => {
      await postRegisterMerge(data);
      navigate("/account", { replace: true });
    },
  });

  return (
    <WebsiteLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div
          className="rounded-3xl p-6 mb-6"
          style={{ background: `linear-gradient(135deg, ${colors.primary} 0%, #111827 100%)` }}
        >
          <h1 className="text-2xl font-bold" style={{ color: colors.white }}>Create your account</h1>
          <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.85)" }}>
            Join Ecommerce for faster checkout, order tracking, and member rewards.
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>First name</label>
              <input className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={firstName} onChange={e => setFirstName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Last name</label>
              <input className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={lastName} onChange={e => setLastName(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Email</label>
            <input type="email" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Phone (optional)</label>
            <input className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={phone} onChange={e => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Password</label>
            <input type="password" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Confirm password</label>
            <input type="password" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={8} />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textSecondary }}>Referral code (optional)</label>
            <input className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={referralCode} onChange={e => setReferralCode(e.target.value)} />
          </div>
          <button
            type="submit"
            disabled={mutation.isPending || password !== confirmPassword}
            className="w-full h-11 rounded-xl text-sm font-semibold"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            {mutation.isPending ? "Creating…" : "Register"}
          </button>
          {confirmPassword && password !== confirmPassword && (
            <p className="text-xs" style={{ color: colors.error }}>Passwords do not match.</p>
          )}
        </form>
        <p className="text-sm mt-4 text-center" style={{ color: colors.textSecondary }}>
          Already have an account? <Link to="/login" style={{ color: colors.primary }}>Sign in</Link>
        </p>
      </div>
    </WebsiteLayout>
  );
};

export default RegisterPage;
