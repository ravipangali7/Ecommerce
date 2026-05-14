import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Gift, History, Sparkles } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";

type Tx = {
  id: number;
  points: number;
  type: string;
  description: string;
  balanceBefore: number;
  balanceAfter: number;
  createdAt: string;
  orderId: number | null;
};

type Me = {
  points?: number;
  earnCode?: string;
  referralCode?: string;
};

const typeLabel = (t: string) => {
  switch (t) {
    case "earned":
      return "Earned";
    case "used":
      return "Used";
    case "refunded":
      return "Refunded";
    case "expired":
      return "Expired";
    default:
      return t;
  }
};

const typeStyle = (t: string): { bg: string; fg: string } => {
  switch (t) {
    case "earned":
      return { bg: colors.successLight, fg: colors.success };
    case "used":
      return { bg: "#fee2e2", fg: colors.error };
    case "refunded":
      return { bg: colors.primaryLight, fg: colors.primary };
    default:
      return { bg: colors.gray50, fg: colors.textSecondary };
  }
};

const PointsPage = () => {
  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<Me>("/auth/me/"),
  });

  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
  });

  const { data: rows = [], isLoading, error, isFetching } = useQuery({
    queryKey: ["account", "points"],
    queryFn: () => apiGet<Tx[]>("/account/points/"),
  });

  const balance = me?.points ?? 0;

  return (
    <CustomerPortalLayout>
      <div className="grid gap-4 md:grid-cols-3 mb-8">
        <div
          className="md:col-span-2 rounded-2xl p-5 md:p-6 shadow-premium"
          style={{ background: `linear-gradient(135deg, ${colors.primaryLight} 0%, ${colors.white} 100%)`, border: `1px solid ${colors.border}` }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: colors.textMuted }}>
                Available balance
              </p>
              <p className="text-3xl md:text-4xl font-bold tabular-nums" style={{ color: colors.primary }}>
                {balance.toLocaleString()}
                <span className="text-lg font-semibold ml-1" style={{ color: colors.textSecondary }}>
                  pts
                </span>
              </p>
              {me?.earnCode && (
                <p className="text-xs mt-3 font-mono" style={{ color: colors.textSecondary }}>
                  Earn code: <span style={{ color: colors.textPrimary }}>{me.earnCode}</span> — share product links so orders can credit you (when delivered & paid).
                </p>
              )}
            </div>
            <Link
              to="/account/redeem"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shrink-0"
              style={{ backgroundColor: colors.primary, color: colors.white }}
            >
              <Gift size={18} />
              Redeem
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className="rounded-2xl p-5 shadow-premium text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="font-semibold mb-2 flex items-center gap-2" style={{ color: colors.textPrimary }}>
            <Sparkles size={16} style={{ color: colors.primary }} />
            How you earn
          </p>
          <ul className="space-y-2" style={{ color: colors.textSecondary }}>
            <li>
              <strong style={{ color: colors.textPrimary }}>Orders:</strong> after delivery + paid, you or the earn-code owner gets points (see store rules).
            </li>
            <li>
              <strong style={{ color: colors.textPrimary }}>Referrals:</strong> when someone registers with your referral code and qualifies, you get referral points.
            </li>
          </ul>
          {(settings?.perOrderPoint != null || settings?.perReferPoint != null) && (
            <p className="text-xs mt-3 pt-3" style={{ borderTop: `1px solid ${colors.border}`, color: colors.textMuted }}>
              Current store settings: {settings.perOrderPoint ?? 0} pts / qualifying self order · {settings.perReferPoint ?? 0} pts / referral ·{" "}
              {settings.perOrderCommission ?? "0"}% commission on others&apos; orders via your earn code.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2" style={{ color: colors.textPrimary }}>
          <History size={20} style={{ color: colors.primary }} />
          Points history
        </h2>
        {isFetching && !isLoading && (
          <span className="text-xs" style={{ color: colors.textMuted }}>
            Updating…
          </span>
        )}
      </div>

      {error && (
        <p className="text-sm mb-4 p-3 rounded-xl bg-red-50" style={{ color: colors.error }}>
          {(error as Error).message}
        </p>
      )}

      {isLoading && <p style={{ color: colors.textMuted }}>Loading your ledger…</p>}

      {!isLoading && rows.length === 0 && (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="font-medium mb-1" style={{ color: colors.textPrimary }}>
            No activity yet
          </p>
          <p className="text-sm mb-4" style={{ color: colors.textSecondary }}>
            Points from orders and referrals will show here once the store records them.
          </p>
          <Link to="/" className="text-sm font-semibold" style={{ color: colors.primary }}>
            Continue shopping
          </Link>
        </div>
      )}

      <div className="space-y-3">
        {rows.map(tx => {
          const st = typeStyle(tx.type);
          return (
            <div
              key={tx.id}
              className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md" style={{ backgroundColor: st.bg, color: st.fg }}>
                    {typeLabel(tx.type)}
                  </span>
                  {tx.orderId != null && (
                    <Link to={`/account/orders/${tx.orderId}`} className="text-xs font-semibold hover:underline" style={{ color: colors.primary }}>
                      Order #{tx.orderId}
                    </Link>
                  )}
                </div>
                <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                  {tx.description || typeLabel(tx.type)}
                </p>
                <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                  {new Date(tx.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right sm:pl-4 shrink-0">
                <p className={`text-lg font-bold tabular-nums ${tx.points >= 0 ? "" : ""}`} style={{ color: tx.points >= 0 ? colors.success : colors.error }}>
                  {tx.points >= 0 ? "+" : ""}
                  {tx.points}
                </p>
                <p className="text-xs" style={{ color: colors.textMuted }}>
                  Balance {tx.balanceBefore} → {tx.balanceAfter}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </CustomerPortalLayout>
  );
};

export default PointsPage;
