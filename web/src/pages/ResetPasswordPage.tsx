import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiResetPassword } from "@/lib/api";

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const mutation = useMutation({
    mutationFn: () => apiResetPassword(token, password),
    onSuccess: () => navigate("/login", { replace: true }),
  });

  return (
    <WebsiteLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>Reset password</h1>
        <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
          Set a new secure password for your account.
        </p>
        <form
          className="space-y-4 rounded-2xl p-6 shadow-premium"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          onSubmit={e => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          {mutation.isError && <p className="text-sm" style={{ color: colors.error }}>{(mutation.error as Error).message}</p>}
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>New password</label>
            <input type="password" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={password} onChange={e => setPassword(e.target.value)} minLength={8} required />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Confirm password</label>
            <input type="password" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={8} required />
          </div>
          {confirmPassword && confirmPassword !== password && (
            <p className="text-xs" style={{ color: colors.error }}>Passwords do not match.</p>
          )}
          <button type="submit" disabled={mutation.isPending || !token || password !== confirmPassword} className="w-full h-11 rounded-xl text-sm font-semibold" style={{ backgroundColor: colors.primary, color: colors.white }}>
            {mutation.isPending ? "Updating..." : "Update password"}
          </button>
          <p className="text-sm text-center" style={{ color: colors.textSecondary }}>
            Back to <Link to="/login" style={{ color: colors.primary }}>Sign in</Link>
          </p>
        </form>
      </div>
    </WebsiteLayout>
  );
};

export default ResetPasswordPage;
