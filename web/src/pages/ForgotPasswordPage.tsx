import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiForgotPassword, type ForgotPasswordResult } from "@/lib/api";

const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState<"email" | "phone" | "">("");
  const [channelOptions, setChannelOptions] = useState<Array<"email" | "phone">>([]);

  const mutation = useMutation({
    mutationFn: () => apiForgotPassword(identifier.trim(), channel || undefined),
    onSuccess: (data: ForgotPasswordResult) => {
      if (data.requireChannelSelection) {
        setChannelOptions(data.availableChannels || []);
        return;
      }
      if (!data.otpSession) return;
      navigate(`/verify-otp?session=${encodeURIComponent(data.otpSession)}&channel=${encodeURIComponent(data.channel || "")}&to=${encodeURIComponent(data.maskedDestination || "")}`);
    },
  });

  return (
    <WebsiteLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>Forgot password</h1>
        <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
          Enter your email or phone to receive a one-time verification code.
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
            <label className="text-xs font-medium block mb-1" style={{ color: colors.textPrimary }}>Email or phone</label>
            <input
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              required
            />
          </div>
          {channelOptions.length > 0 && (
            <div>
              <label className="text-xs font-medium block mb-2" style={{ color: colors.textPrimary }}>
                Choose OTP delivery channel
              </label>
              <div className="grid grid-cols-2 gap-2">
                {channelOptions.map(c => (
                  <button
                    key={c}
                    type="button"
                    className="h-10 rounded-xl text-sm font-medium capitalize"
                    style={{
                      border: `1px solid ${colors.border}`,
                      backgroundColor: channel === c ? colors.primary : colors.white,
                      color: channel === c ? colors.white : colors.textPrimary,
                    }}
                    onClick={() => setChannel(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="submit"
            disabled={mutation.isPending || (channelOptions.length > 0 && !channel)}
            className="w-full h-11 rounded-xl text-sm font-semibold"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            {mutation.isPending ? "Sending OTP..." : "Send OTP"}
          </button>
        </form>
      </div>
    </WebsiteLayout>
  );
};

export default ForgotPasswordPage;
