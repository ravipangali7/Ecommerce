import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiVerifyResetOtp } from "@/lib/api";

const OtpVerificationPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const otpSession = searchParams.get("session") || "";
  const channel = searchParams.get("channel") || "";
  const maskedTo = searchParams.get("to") || "";
  const [otp, setOtp] = useState("");

  const mutation = useMutation({
    mutationFn: () => apiVerifyResetOtp(otpSession, otp.trim()),
    onSuccess: data => navigate(`/reset-password?token=${encodeURIComponent(data.resetToken)}`, { replace: true }),
  });

  return (
    <WebsiteLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>OTP verification</h1>
        <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
          Enter the 6-digit code sent to your {channel || "selected method"} {maskedTo ? `(${maskedTo})` : ""}.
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
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>OTP code</label>
            <input
              className="w-full h-11 px-3 rounded-xl text-sm tracking-[0.35em]"
              style={{ border: `1px solid ${colors.border}` }}
              value={otp}
              maxLength={6}
              onChange={e => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
              required
            />
          </div>
          <button type="submit" disabled={mutation.isPending || otp.length !== 6} className="w-full h-11 rounded-xl text-sm font-semibold" style={{ backgroundColor: colors.primary, color: colors.white }}>
            {mutation.isPending ? "Verifying..." : "Verify OTP"}
          </button>
        </form>
      </div>
    </WebsiteLayout>
  );
};

export default OtpVerificationPage;
