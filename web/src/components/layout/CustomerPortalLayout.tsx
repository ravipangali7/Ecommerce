import { useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { User, ShoppingBag, Heart, MapPin, CreditCard, Star, Users, LogOut, LayoutDashboard, RotateCcw, CalendarClock, CalendarDays, Gift, Eye } from 'lucide-react';
import WebsiteLayout from '@/components/layout/WebsiteLayout';
import colors from '@/constants/colors';
import { apiGet, apiLogout } from '@/lib/api';
import { featureIsActive, featureLabel, useFeatureSettings } from '@/lib/featureSettings';
import { useIsCosmeticTheme } from '@/hooks/useStorefrontTheme';

const baseMenuItems = [
  { section: 'My Account', items: [
    { to: '/account', icon: LayoutDashboard, label: 'Dashboard', exact: true },
    { to: '/account/profile', icon: User, label: 'Profile' },
    { to: '/account/addresses', icon: MapPin, label: 'Addresses' },
  ]},
  { section: 'Orders', items: [
    { to: '/account/orders', icon: ShoppingBag, label: 'My Orders' },
    { to: '/account/refunds', icon: RotateCcw, label: 'Refund Requests', featureKey: 'refund' },
  ]},
  { section: '', items: [
    { to: '/account/wishlist', icon: Heart, label: 'Wishlist' },
    { to: '/account/recently-viewed', icon: Eye, label: 'Recently Viewed' },
    { to: '/account/emi', icon: CreditCard, label: 'EMI Applications', featureKey: 'emiapplication' },
    { to: '/account/prebookings', icon: CalendarClock, label: 'Pre-bookings', featureKey: 'prebooking' },
    { to: '/account/bookings', icon: CalendarDays, label: 'My bookings', featureKey: 'booking' },
    { to: '/account/points', icon: Star, label: 'Points & Rewards', featureKey: 'pointstransaction' },
    { to: '/account/redeem', icon: Gift, label: 'Redeem', featureKey: 'redeem' },
    { to: '/account/referrals', icon: Users, label: 'Referrals', featureKey: 'referral' },
  ]},
];

type Me = {
  firstName: string;
  lastName: string;
  email: string;
  profilePhoto: string | null;
};

const CustomerPortalLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: me } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiGet<Me>('/auth/me/'),
  });
  const displayName = [me?.firstName, me?.lastName].filter(Boolean).join(' ') || me?.email || 'Account';
  const initial = (me?.firstName || me?.email || '?').charAt(0).toUpperCase();
  const { map: featureMap } = useFeatureSettings();
  const isCosmetic = useIsCosmeticTheme();
  const menuItems = useMemo(
    () =>
      baseMenuItems
        .map(group => ({
          ...group,
          items: group.items
            .filter(item => !('featureKey' in item) || !item.featureKey || featureIsActive(featureMap, item.featureKey))
            .map(item => ({
              ...item,
              label:
                'featureKey' in item && item.featureKey
                  ? featureLabel(featureMap, item.featureKey, item.label)
                  : item.label,
            })),
        }))
        .filter(group => group.items.length > 0),
    [featureMap],
  );

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6">
        <div className="flex gap-6">
          {/* Desktop sidebar */}
          <aside className="hidden md:block w-[240px] flex-shrink-0">
            <div className={`sticky top-20 p-4 ${isCosmetic ? "rounded-2xl shadow-premium" : "rounded-xl"}`} style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <div className="flex items-center gap-3 mb-4 pb-4" style={{ borderBottom: `1px solid ${colors.border}` }}>
                {me?.profilePhoto ? (
                  <img src={me.profilePhoto} alt="" className="w-12 h-12 rounded-full object-cover flex-shrink-0" loading="lazy" />
                ) : (
                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold flex-shrink-0" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>
                    {initial}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: colors.textPrimary }}>{displayName}</p>
                  <p className="text-xs truncate" style={{ color: colors.textMuted }}>{me?.email ?? '…'}</p>
                </div>
              </div>
              {menuItems.map((group, gi) => (
                <div key={gi} className="mb-2">
                  {group.section && <p className="text-[10px] uppercase font-semibold tracking-wider px-3 py-2" style={{ color: isCosmetic ? colors.primary : colors.textMuted }}>{group.section}</p>}
                  {group.items.map(item => {
                    const active = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to) && item.to !== '/account';
                    const isExactDashboard = item.to === '/account' && location.pathname === '/account';
                    const isActive = active || isExactDashboard;
                    return (
                      <Link key={item.to} to={item.to} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors" style={{ backgroundColor: isActive ? colors.primaryLight : 'transparent', color: isActive ? colors.primary : colors.textSecondary, fontWeight: isActive ? 600 : 400, borderLeft: isActive ? `3px solid ${colors.primary}` : '3px solid transparent' }}>
                        <item.icon size={16} /> {item.label}
                      </Link>
                    );
                  })}
                </div>
              ))}
              <button
                type="button"
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm w-full mt-2"
                style={{ color: colors.error }}
                onClick={() => {
                  apiLogout();
                  navigate('/login', { replace: true });
                }}
              >
                <LogOut size={16} /> Logout
              </button>
            </div>
          </aside>

          {/* Mobile nav */}
          <div className="md:hidden w-full">
            <div className="flex gap-2 overflow-x-auto scrollbar-hidden pb-3 mb-4">
              {menuItems.flatMap(g => g.items).map(item => {
                const isActive = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to) && item.to !== '/account';
                const isExactDashboard = item.to === '/account' && location.pathname === '/account';
                return (
                  <Link key={item.to} to={item.to} className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap" style={{ backgroundColor: (isActive || isExactDashboard) ? colors.primary : colors.white, color: (isActive || isExactDashboard) ? colors.white : colors.textSecondary, border: `1px solid ${(isActive || isExactDashboard) ? colors.primary : colors.border}` }}>
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Content - desktop */}
          <div className="hidden md:block flex-1 min-w-0">{children}</div>
        </div>
        {/* Content - mobile (below nav) */}
        <div className="md:hidden">{children}</div>
      </div>
    </WebsiteLayout>
  );
};

export default CustomerPortalLayout;
