import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Gift, Share2, Users } from "lucide-react";
import { toast } from "sonner";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

type Ref = {
  id: number;
  referredUserName: string;
  pointsAwarded: number;
  status: string;
  createdAt: string;
};

type Me = {
  referralCode?: string;
  earnCode?: string;
  firstName?: string;
  email?: string;
};

type PublicSettings = {
  applyShareLink?: string;
  perReferPoint?: number;
};

const ReferralsPage = () => {
  const [copied, setCopied] = useState<"ref" | "link" | "earn" | null>(null);

  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<Me>("/auth/me/"),
  });

  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<PublicSettings>("/settings/public/"),
    staleTime: 120_000,
  });

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["account", "referrals"],
    queryFn: () => apiGet<Ref[]>("/account/referrals/"),
  });

  const registerUrl = useMemo(() => {
    const base = `${window.location.origin}/register`;
    const code = (me?.referralCode || "").trim();
    if (!code) return base;
    return `${base}?referralCode=${encodeURIComponent(code)}`;
  }, [me?.referralCode]);

  const copyText = async (label: "ref" | "link" | "earn", text: string) => {
    if (!text) {
      toast.error("Nothing to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
      toast.success("Copied to clipboard.");
    } catch {
      toast.error("Could not copy. Select the text manually.");
    }
  };

  const pending = rows.filter(r => r.status === "pending").length;
  const awarded = rows.filter(r => r.status === "awarded").length;
  const pts = settings?.perReferPoint ?? 0;

  return (
    <CustomerPortalLayout>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2" style={{ color: colors.textPrimary }}>
            <Users size={22} style={{ color: colors.primary }} />
            Referrals
          </h2>
          <p className="text-sm mt-1 max-w-xl" style={{ color: colors.textSecondary }}>
            Share your referral link so friends create an account here. When they meet the store rules (for example their first paid order), you earn referral points.
          </p>
        </div>
        <Link
          to="/account/points"
          className="text-sm font-semibold inline-flex items-center gap-1 shrink-0"
          style={{ color: colors.primary }}
        >
          Points history
        </Link>
      </div>

      {error && (
        <p className="text-sm mb-4 p-3 rounded-xl bg-red-50" style={{ color: colors.error }}>
          {(error as Error).message}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 mb-8">
        <div className="rounded-2xl p-5 shadow-premium" style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}>
          <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: colors.textMuted }}>
            Referral signup link
          </p>
          <p className="text-sm font-mono break-all mb-3 p-3 rounded-lg bg-white/80" style={{ color: colors.textPrimary, border: `1px solid ${colors.border}` }}>
            {registerUrl}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
              style={{ backgroundColor: colors.primary, color: colors.white }}
              onClick={() => void copyText("link", registerUrl)}
            >
              {copied === "link" ? <Check size={16} /> : <Copy size={16} />}
              Copy link
            </button>
            {me?.referralCode && (
              <button
                type="button"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
                style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
                onClick={() => void copyText("ref", me.referralCode!)}
              >
                {copied === "ref" ? <Check size={16} /> : <Share2 size={16} />}
                Copy code only
              </button>
            )}
          </div>
          {me?.referralCode && (
            <p className="text-sm mt-3 font-semibold" style={{ color: colors.primary }}>
              Code: <span className="font-mono tracking-wide">{me.referralCode}</span>
            </p>
          )}
        </div>

        <div className="rounded-2xl p-5 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-2" style={{ color: colors.textMuted }}>
            <Gift size={14} />
            Earn code (order attribution)
          </p>
          <p className="text-sm mb-3" style={{ color: colors.textSecondary }}>
            Different from referral signup: your earn code can be attached to orders so you receive commission points when someone else buys using your link (store rules apply).
          </p>
          {me?.earnCode ? (
            <>
              <p className="text-lg font-mono font-bold mb-2" style={{ color: colors.textPrimary }}>
                {me.earnCode}
              </p>
              <button
                type="button"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
                style={{ border: `1px solid ${colors.border}`, color: colors.primary }}
                onClick={() => void copyText("earn", me.earnCode!)}
              >
                {copied === "earn" ? <Check size={16} /> : <Copy size={16} />}
                Copy earn code
              </button>
            </>
          ) : (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No earn code on your profile yet.
            </p>
          )}
          {(settings?.applyShareLink || "").trim() && (
            <p className="text-xs mt-3" style={{ color: colors.textMuted }}>
              Store share base URL (from settings):{" "}
              <span className="break-all" style={{ color: colors.textSecondary }}>
                {settings.applyShareLink}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <span style={{ color: colors.textMuted }}>Pending</span>{" "}
          <span className="font-bold ml-1" style={{ color: colors.textPrimary }}>
            {pending}
          </span>
        </div>
        <div className="rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <span style={{ color: colors.textMuted }}>Awarded</span>{" "}
          <span className="font-bold ml-1" style={{ color: colors.success }}>
            {awarded}
          </span>
        </div>
        <div className="rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <span style={{ color: colors.textMuted }}>Referral reward</span>{" "}
          <span className="font-bold ml-1" style={{ color: colors.primary }}>
            {pts} pts
          </span>{" "}
          <span className="text-xs" style={{ color: colors.textMuted }}>
            (when configured)
          </span>
        </div>
      </div>

      {isLoading && <p style={{ color: colors.textMuted }}>Loading referrals…</p>}

      {!isLoading && rows.length === 0 && (
        <div className="rounded-xl p-8 text-center mb-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="font-medium mb-1" style={{ color: colors.textPrimary }}>
            No referrals yet
          </p>
          <p className="text-sm" style={{ color: colors.textSecondary }}>
            Copy your link above and invite friends. Their signups will appear here with status pending or awarded.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {rows.map(r => {
          const isAwarded = r.status === "awarded";
          return (
            <div
              key={r.id}
              className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
            >
              <div>
                <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                  {r.referredUserName || "Referred user"}
                </p>
                <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                  Joined {new Date(r.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className="text-xs font-bold uppercase px-2 py-1 rounded-md"
                  style={{
                    backgroundColor: isAwarded ? colors.successLight : colors.gray50,
                    color: isAwarded ? colors.success : colors.textSecondary,
                  }}
                >
                  {r.status}
                </span>
                <span className="text-sm font-semibold tabular-nums" style={{ color: colors.primary }}>
                  {r.pointsAwarded} pts
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </CustomerPortalLayout>
  );
};

export default ReferralsPage;
