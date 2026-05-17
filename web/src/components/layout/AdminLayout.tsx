import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  GitFork,
  ListTree,
  Tag,
  ShoppingCart,
  Store,
  CreditCard,
  RotateCcw,
  CalendarClock,
  CalendarDays,
  ListChecks,
  Zap,
  Ticket,
  Users,
  Star,
  Building2,
  FileText,
  PenSquare,
  Image,
  Mail,
  MessageSquare,
  CircleHelp,
  MapPin,
  Truck,
  Settings,
  Palette,
  Menu,
  X,
  Bell,
  Megaphone,
  ChevronDown,
  Loader2,
  LogOut,
  UserCog,
  KeyRound,
} from 'lucide-react';
import colors from '@/constants/colors';
import { apiGet, apiLogout } from '@/lib/api';
import { getAccessToken } from '@/lib/auth';
import type { AdminListResponse } from '@/lib/adminList';
import { unwrapAdminList } from '@/lib/adminList';
import { formatPrice, numPrice } from '@/lib/formatPrice';
import StatusBadge from '@/components/shared/StatusBadge';
import { featureIsActive, featureLabel, useFeatureSettings, type FeatureMap } from '@/lib/featureSettings';

type AdminNavLink = {
  to: string;
  icon: LucideIcon;
  label: string;
  featureKey: string;
  exact?: boolean;
};

type AdminNavDropdown = {
  label: string;
  icon: LucideIcon;
  featureKey: string;
  children: { to: string; label: string; featureKey: string }[];
};

type AdminNavItem = AdminNavLink | AdminNavDropdown;

function isNavDropdown(item: AdminNavItem): item is AdminNavDropdown {
  return 'children' in item && Array.isArray(item.children);
}

const menuGroups: { label: string; items: AdminNavItem[] }[] = [
  { label: '', items: [{ to: '/admin', icon: LayoutDashboard, label: 'Dashboard', featureKey: 'dashboard', exact: true }] },
  {
    label: 'CATALOG',
    items: [
      { to: '/admin/products', icon: Package, label: 'Products', featureKey: 'product' },
      { to: '/admin/categories', icon: FolderTree, label: 'Categories', featureKey: 'category' },
      { to: '/admin/subcategories', icon: ListTree, label: 'Sub categories', featureKey: 'subcategory' },
      { to: '/admin/child-categories', icon: GitFork, label: 'Child categories', featureKey: 'childcategory' },
      { to: '/admin/brands', icon: Tag, label: 'Brands', featureKey: 'brand' },
    ],
  },
  {
    label: 'ORDERS',
    items: [
      { to: '/admin/pos', icon: Store, label: 'POS', featureKey: 'pos' },
      { to: '/admin/orders', icon: ShoppingCart, label: 'All Orders', featureKey: 'order' },
      { to: '/admin/pickup-orders', icon: ShoppingCart, label: 'Pickup Orders', featureKey: 'pickuporder' },
      { to: '/admin/partial-payments', icon: CreditCard, label: 'Partial Payments', featureKey: 'partialpayment' },
      { to: '/admin/refunds', icon: RotateCcw, label: 'Refunds', featureKey: 'refund' },
      { to: '/admin/prebookings', icon: CalendarClock, label: 'Pre-bookings', featureKey: 'prebooking' },
      { to: '/admin/bookings', icon: CalendarDays, label: 'Bookings', featureKey: 'booking' },
    ],
  },
  {
    label: 'PROMOTIONS',
    items: [
      { to: '/admin/flash-deals', icon: Zap, label: 'Flash Deals', featureKey: 'flashdeal' },
      { to: '/admin/coupons', icon: Ticket, label: 'Coupons', featureKey: 'coupon' },
    ],
  },
  {
    label: 'CUSTOMERS',
    items: [
      { to: '/admin/customers', icon: Users, label: 'Customers', featureKey: 'user' },
      { to: '/admin/reviews', icon: Star, label: 'Reviews', featureKey: 'productreview' },
      { to: '/admin/product-inquiries', icon: CircleHelp, label: 'Product Q&A', featureKey: 'productinquiry' },
      { to: '/admin/emi', icon: Building2, label: 'EMI Applications', featureKey: 'emiapplication' },
    ],
  },
  {
    label: 'CONTENT',
    items: [
      { to: '/admin/pages', icon: FileText, label: 'Pages', featureKey: 'page' },
      {
        label: 'Blog',
        icon: PenSquare,
        featureKey: 'blogpost',
        children: [
          { to: '/admin/blog/categories', label: 'Category', featureKey: 'blogcategory' },
          { to: '/admin/blog/posts', label: 'Post', featureKey: 'blogpost' },
        ],
      },
      { to: '/admin/banners', icon: Image, label: 'Banners', featureKey: 'banner' },
      { to: '/admin/newsletter', icon: Mail, label: 'Newsletter', featureKey: 'newslettermessage' },
      { to: '/admin/push-notifications', icon: Megaphone, label: 'Push Notifications', featureKey: 'pushnotificationcampaign' },
      { to: '/admin/contact-messages', icon: MessageSquare, label: 'Messages', featureKey: 'contactmessage' },
      { to: '/admin/faqs', icon: CircleHelp, label: 'FAQs', featureKey: 'faqentry' },
    ],
  },
  {
    label: 'CONFIG',
    items: [
      { to: '/admin/booking-types', icon: ListChecks, label: 'Booking types', featureKey: 'bookingtype' },
      { to: '/admin/locations', icon: MapPin, label: 'Locations', featureKey: 'location' },
      { to: '/admin/shipping', icon: Truck, label: 'Shipping', featureKey: 'shippingplace' },
      { to: '/admin/settings', icon: Settings, label: 'Settings', featureKey: 'setting' },
      { to: '/admin/colors', icon: Palette, label: 'Theme colors', featureKey: 'setting' },
    ],
  },
];

function resolveMenuGroups(featureMap: FeatureMap | undefined): typeof menuGroups {
  return menuGroups
    .map(group => ({
      ...group,
      items: group.items.flatMap(item => {
        if (isNavDropdown(item)) {
          const children = item.children
            .filter(ch => featureIsActive(featureMap, ch.featureKey))
            .map(ch => ({
              ...ch,
              label: featureLabel(featureMap, ch.featureKey, ch.label),
            }));
          if (!children.length) return [];
          return [
            {
              ...item,
              label: featureLabel(featureMap, item.featureKey, item.label),
              children,
            },
          ];
        }
        if (!featureIsActive(featureMap, item.featureKey)) return [];
        return [{ ...item, label: featureLabel(featureMap, item.featureKey, item.label) }];
      }),
    }))
    .filter(group => group.items.length > 0);
}

function flattenMenuForMobile(groups: typeof menuGroups): { to: string; label: string; icon: LucideIcon }[] {
  return groups.flatMap(g =>
    g.items.flatMap(entry => {
      if (isNavDropdown(entry)) {
        return entry.children.map(ch => ({ to: ch.to, label: ch.label, icon: entry.icon }));
      }
      return [{ to: entry.to, label: entry.label, icon: entry.icon }];
    }),
  );
}

function navMatches(queryNorm: string, text: string) {
  if (!queryNorm) return true;
  return text.toLowerCase().includes(queryNorm);
}

type AdminOrderAlertRow = {
  id: number;
  orderNumber: string;
  customerName: string;
  total: string;
  orderStatus: string;
  paymentStatus: string;
  placedAt: string;
};

function isOrderAlert(row: AdminOrderAlertRow): boolean {
  if (row.orderStatus === 'cancelled') return false;
  if (row.orderStatus === 'pending') return true;
  if (row.orderStatus === 'processing' && row.paymentStatus === 'pending') return true;
  return false;
}

function orderAlertLabel(row: AdminOrderAlertRow): string {
  if (row.orderStatus === 'pending') return 'New order';
  return 'Payment pending';
}

async function fetchAdminOrderAlerts(): Promise<AdminOrderAlertRow[]> {
  const raw = await apiGet<AdminListResponse<AdminOrderAlertRow>>('/admin/orders/', {
    query: { limit: 48, page: 1, sortBy: 'placedAt', sortDir: 'desc' },
  });
  return unwrapAdminList(raw).filter(isOrderAlert).slice(0, 14);
}

/** Filter sidebar nav by keyword; empty query returns full menu. */
function filterMenuGroups(groups: typeof menuGroups, rawQuery: string): typeof menuGroups {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return groups;

  const out: typeof menuGroups = [];

  for (const g of groups) {
    const groupHit = g.label && navMatches(q, g.label);
    if (groupHit) {
      out.push(g);
      continue;
    }

    const nextItems: AdminNavItem[] = [];
    for (const item of g.items) {
      if (isNavDropdown(item)) {
        if (navMatches(q, item.label)) {
          nextItems.push(item);
        } else {
          const children = item.children.filter(ch => navMatches(q, ch.label));
          if (children.length) nextItems.push({ ...item, children });
        }
      } else if (navMatches(q, item.label)) {
        nextItems.push(item);
      }
    }
    if (nextItems.length) out.push({ label: g.label, items: nextItems });
  }

  return out;
}

function scrollAdminNavActiveIntoView(scrollRoot: HTMLElement | null) {
  if (!scrollRoot) return;
  scrollRoot.querySelector<HTMLElement>('[data-admin-nav-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

type AdminSidebarProps = {
  pathname: string;
  groups: typeof menuGroups;
  mobile?: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  dropdownOpen: Record<string, boolean>;
  setDropdownOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  onNavigate: () => void;
  menuSearchQuery: string;
};

function AdminSidebar({
  pathname,
  groups,
  mobile = false,
  scrollRef,
  dropdownOpen,
  setDropdownOpen,
  onNavigate,
  menuSearchQuery,
}: AdminSidebarProps) {
  return (
    <div
      ref={scrollRef}
      className={`${mobile ? 'w-full' : 'w-[260px]'} h-full overflow-y-auto scrollbar-hidden`}
      style={{ backgroundColor: colors.bgAdminSidebar }}
    >
      <div className="h-16 flex items-center px-5 gap-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
        <img src="/logo.webp" alt="Ecommerce" className="h-8 brightness-0 invert" loading="lazy" />
        {mobile && (
          <button type="button" className="ml-auto" onClick={onNavigate}>
            <X size={20} color={colors.white} />
          </button>
        )}
      </div>
      <nav className="p-2">
        {groups.length === 0 && (
          <p className="px-4 py-6 text-sm text-center" style={{ color: 'rgba(255,255,255,0.5)' }}>
            No menu items match &quot;{menuSearchQuery.trim()}&quot;.
          </p>
        )}
        {groups.map((g, gi) => (
          <div key={gi} className="mb-1">
            {g.label && <p className="text-[10px] uppercase tracking-widest px-4 py-2 mt-2" style={{ color: 'rgba(255,255,255,0.4)' }}>{g.label}</p>}
            {g.items.map(item => {
              if (isNavDropdown(item)) {
                const anyChildActive = item.children.some(
                  ch => pathname === ch.to || pathname.startsWith(`${ch.to}/`),
                );
                const menuOpen = dropdownOpen[item.label] ?? false;
                return (
                  <div key={item.label} className="mx-1 mb-0.5">
                    <button
                      type="button"
                      onClick={() => setDropdownOpen(p => ({ ...p, [item.label]: !menuOpen }))}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-left text-sm transition-all duration-200"
                      style={{
                        backgroundColor: anyChildActive ? 'rgba(255,255,255,0.12)' : 'transparent',
                        color: anyChildActive ? colors.white : 'rgba(255,255,255,0.75)',
                      }}
                    >
                      <span className="flex items-center gap-2.5">
                        <item.icon size={18} /> {item.label}
                      </span>
                      <ChevronDown size={16} className={`shrink-0 transition-transform duration-200 ${menuOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {menuOpen && (
                      <div className="mt-1 space-y-0.5 border-l border-white/15 ml-4 pl-3">
                        {item.children.map(ch => {
                          const active = pathname === ch.to || pathname.startsWith(`${ch.to}/`);
                          return (
                            <Link
                              key={ch.to}
                              to={ch.to}
                              data-admin-nav-active={active || undefined}
                              className="flex h-9 items-center rounded-lg px-3 text-sm transition-all duration-200"
                              style={{
                                backgroundColor: active ? colors.primary : 'transparent',
                                color: active ? colors.white : 'rgba(255,255,255,0.75)',
                              }}
                              onClick={onNavigate}
                            >
                              {ch.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  data-admin-nav-active={active || undefined}
                  className="mx-1 mb-0.5 flex h-10 items-center gap-2.5 rounded-xl px-4 text-sm transition-all duration-200"
                  style={{
                    backgroundColor: active ? colors.primary : 'transparent',
                    color: active ? colors.white : 'rgba(255,255,255,0.75)',
                  }}
                  onClick={onNavigate}
                >
                  <item.icon size={18} /> {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );
}

function adminHeaderAvatarInitial(): string {
  try {
    const token = getAccessToken();
    if (!token) return 'A';
    const payload = JSON.parse(atob(token.split('.')[1])) as { email?: string };
    return (payload.email || 'A').charAt(0).toUpperCase();
  } catch {
    return 'A';
  }
}

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [navMenuSearch, setNavMenuSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState<Record<string, boolean>>(() =>
    location.pathname.startsWith('/admin/blog') ? { Blog: true } : {},
  );
  const desktopSidebarScrollRef = useRef<HTMLDivElement>(null);
  const mobileSidebarScrollRef = useRef<HTMLDivElement>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const orderAlertsQuery = useQuery({
    queryKey: ['admin', 'order-alerts'],
    queryFn: fetchAdminOrderAlerts,
    staleTime: 45_000,
    refetchInterval: notifOpen ? 30_000 : 90_000,
    refetchOnWindowFocus: true,
  });
  const orderAlerts = orderAlertsQuery.data ?? [];
  const alertCount = orderAlerts.length;

  const { map: featureMap } = useFeatureSettings();
  const resolvedMenuGroups = useMemo(() => resolveMenuGroups(featureMap), [featureMap]);
  const filteredMenuGroups = useMemo(
    () => filterMenuGroups(resolvedMenuGroups, navMenuSearch),
    [resolvedMenuGroups, navMenuSearch],
  );
  const mobileMenuFlat = useMemo(() => flattenMenuForMobile(resolvedMenuGroups), [resolvedMenuGroups]);

  useEffect(() => {
    if (!navMenuSearch.trim()) return;
    setDropdownOpen(prev => {
      const next = { ...prev };
      for (const g of filteredMenuGroups) {
        for (const it of g.items) {
          if (isNavDropdown(it)) next[it.label] = true;
        }
      }
      return next;
    });
  }, [navMenuSearch, filteredMenuGroups]);

  useEffect(() => {
    if (location.pathname.startsWith('/admin/blog')) {
      setDropdownOpen(prev => (prev.Blog ? prev : { ...prev, Blog: true }));
    }
  }, [location.pathname]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      scrollAdminNavActiveIntoView(desktopSidebarScrollRef.current);
      scrollAdminNavActiveIntoView(mobileSidebarScrollRef.current);
    }, 0);
    return () => window.clearTimeout(id);
  }, [location.pathname, dropdownOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const id = window.setTimeout(() => {
      scrollAdminNavActiveIntoView(mobileSidebarScrollRef.current);
    }, 0);
    return () => window.clearTimeout(id);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const root = profileMenuRef.current;
      if (root && !root.contains(e.target as Node)) setProfileMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const el = notifWrapRef.current;
      if (el && !el.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [notifOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notifOpen]);

  useEffect(() => {
    setNotifOpen(false);
  }, [location.pathname]);

  const mobileAdminTabs = [
    { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', exact: true },
    { to: '/admin/orders', icon: ShoppingCart, label: 'Orders' },
    { to: '/admin/products', icon: Package, label: 'Products' },
    { to: '/admin/customers', icon: Users, label: 'Customers' },
  ];

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: colors.bgAdminPage }}>
      <aside className="hidden md:block flex-shrink-0 sticky top-0 h-screen">
        <AdminSidebar
          pathname={location.pathname}
          groups={filteredMenuGroups}
          scrollRef={desktopSidebarScrollRef}
          dropdownOpen={dropdownOpen}
          setDropdownOpen={setDropdownOpen}
          onNavigate={() => {}}
          menuSearchQuery={navMenuSearch}
        />
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0" style={{ backgroundColor: colors.overlay }} onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-[85%] max-w-[300px] animate-slide-in-right">
            <AdminSidebar
              mobile
              pathname={location.pathname}
              groups={filteredMenuGroups}
              scrollRef={mobileSidebarScrollRef}
              dropdownOpen={dropdownOpen}
              setDropdownOpen={setDropdownOpen}
              onNavigate={() => setSidebarOpen(false)}
              menuSearchQuery={navMenuSearch}
            />
          </div>
        </div>
      )}

      {mobileMoreOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0" style={{ backgroundColor: colors.overlay }} onClick={() => setMobileMoreOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 max-h-[90vh] rounded-t-2xl overflow-y-auto animate-slide-in-up" style={{ backgroundColor: colors.white }}>
            <div className="p-4 text-center" style={{ borderBottom: `1px solid ${colors.border}` }}>
              <div className="w-10 h-1 rounded-full mx-auto mb-3" style={{ backgroundColor: colors.gray300 }} />
              <h3 className="font-semibold" style={{ color: colors.textPrimary }}>All Sections</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 p-4">
              {mobileMenuFlat.map(entry => (
                <Link
                  key={entry.to}
                  to={entry.to}
                  className="flex flex-col items-center gap-1 p-3 rounded-xl text-center"
                  style={{ backgroundColor: colors.gray50 }}
                  onClick={() => setMobileMoreOpen(false)}
                >
                  <entry.icon size={20} style={{ color: colors.primary }} />
                  <span className="text-[10px]" style={{ color: colors.textPrimary }}>{entry.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center px-4 gap-4 sticky top-0 z-40" style={{ backgroundColor: colors.bgAdminHeader, borderBottom: `1px solid ${colors.border}` }}>
          <button type="button" className="md:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="flex flex-1 max-w-[400px] min-w-0">
            <label htmlFor="admin-header-menu-search" className="sr-only">
              Search admin menu
            </label>
            <input
              id="admin-header-menu-search"
              type="search"
              placeholder="Search menu…"
              value={navMenuSearch}
              onChange={e => setNavMenuSearch(e.target.value)}
              autoComplete="off"
              className="w-full h-9 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
            />
          </div>
          <div className="relative shrink-0" ref={notifWrapRef}>
            <button
              type="button"
              className="relative p-2 rounded-lg transition-colors hover:bg-pink-100"
              aria-expanded={notifOpen}
              aria-haspopup="dialog"
              aria-label={alertCount ? `${alertCount} order alerts` : 'Order alerts'}
              onClick={() => {
                setProfileMenuOpen(false);
                setNotifOpen(v => !v);
              }}
            >
              <Bell size={20} style={{ color: colors.textSecondary }} />
              {alertCount > 0 ? (
                <span
                  className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center leading-none"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                >
                  {alertCount > 9 ? '9+' : alertCount}
                </span>
              ) : null}
            </button>
            {notifOpen ? (
              <div
                className="absolute right-0 top-[calc(100%+10px)] w-[min(22rem,calc(100vw-1.25rem))] max-h-[min(26rem,72vh)] flex flex-col rounded-2xl border shadow-2xl z-[60] overflow-hidden backdrop-blur-xl"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.78)',
                  borderColor: 'rgba(255,255,255,0.65)',
                  boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(255,255,255,0.5) inset',
                }}
                role="dialog"
                aria-label="Order alerts"
              >
                <div
                  className="px-4 py-3 shrink-0 flex items-center justify-between gap-2"
                  style={{ borderBottom: `1px solid ${colors.border}`, backgroundColor: 'rgba(248,250,252,0.65)' }}
                >
                  <div>
                    <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                      Order alerts
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                      New and unpaid orders
                    </p>
                  </div>
                  {orderAlertsQuery.isFetching && !orderAlertsQuery.isLoading ? (
                    <Loader2 size={16} className="animate-spin shrink-0" style={{ color: colors.primary }} aria-hidden />
                  ) : null}
                </div>
                <div className="flex-1 overflow-y-auto min-h-0 p-2">
                  {orderAlertsQuery.isLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-2">
                      <Loader2 size={28} className="animate-spin" style={{ color: colors.primary }} />
                      <span className="text-xs" style={{ color: colors.textMuted }}>
                        Loading alerts…
                      </span>
                    </div>
                  ) : orderAlertsQuery.isError ? (
                    <p className="text-sm px-3 py-8 text-center" style={{ color: colors.error }}>
                      Could not load orders. Check your connection and try again.
                    </p>
                  ) : orderAlerts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 px-4 text-center gap-2">
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: colors.primaryLight }}
                      >
                        <ShoppingCart size={22} style={{ color: colors.primary }} />
                      </div>
                      <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                        You&apos;re all caught up
                      </p>
                      <p className="text-xs" style={{ color: colors.textMuted }}>
                        No pending orders need attention right now.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {orderAlerts.map(row => (
                        <li key={row.id}>
                          <Link
                            to={`/admin/orders/${row.id}`}
                            className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-white/90"
                            onClick={() => setNotifOpen(false)}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.primary }}>
                                  {orderAlertLabel(row)}
                                </p>
                                <p className="text-sm font-semibold truncate mt-0.5" style={{ color: colors.textPrimary }}>
                                  {row.orderNumber}
                                </p>
                                <p className="text-xs truncate mt-0.5" style={{ color: colors.textSecondary }}>
                                  {row.customerName}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-sm font-bold" style={{ color: colors.textPrimary }}>
                                  {formatPrice(numPrice(row.total))}
                                </p>
                                <div className="mt-1 flex justify-end scale-90 origin-top-right">
                                  <StatusBadge status={row.orderStatus} />
                                </div>
                              </div>
                            </div>
                            <p className="text-[11px] mt-1.5" style={{ color: colors.textMuted }}>
                              {new Date(row.placedAt).toLocaleString(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div
                  className="shrink-0 px-3 py-2.5"
                  style={{ borderTop: `1px solid ${colors.border}`, backgroundColor: 'rgba(248,250,252,0.55)' }}
                >
                  <Link
                    to="/admin/orders"
                    className="block w-full text-center text-sm font-semibold py-2 rounded-xl transition-colors"
                    style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
                    onClick={() => setNotifOpen(false)}
                  >
                    View all orders
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
          <div className="relative shrink-0" ref={profileMenuRef}>
            <button
              type="button"
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold cursor-pointer"
              style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              aria-label="Account menu"
              onClick={() => {
                setNotifOpen(false);
                setProfileMenuOpen(o => !o);
              }}
            >
              {adminHeaderAvatarInitial()}
            </button>
            {profileMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 min-w-[140px] py-1 rounded-lg z-50 shadow-lg"
                style={{
                  backgroundColor: colors.white,
                  border: `1px solid ${colors.border}`,
                  boxShadow: '0 10px 40px rgba(15, 23, 42, 0.12)',
                }}
              >
                <Link
                  to="/admin/profile"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-pink-50"
                  style={{ color: colors.textPrimary }}
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <UserCog size={16} /> Edit Profile
                </Link>
                <Link
                  to="/admin/change-password"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-pink-50"
                  style={{ color: colors.textPrimary }}
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <KeyRound size={16} /> Change Password
                </Link>
                <div style={{ borderTop: `1px solid ${colors.border}` }} className="my-1" />
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left"
                  style={{ color: colors.error }}
                  onClick={() => {
                    apiLogout();
                    setProfileMenuOpen(false);
                    navigate('/login', { replace: true });
                  }}
                >
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 pb-20 md:pb-6">{children}</main>

        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe" style={{ backgroundColor: colors.white, borderTop: `1px solid ${colors.border}` }}>
          <div className="flex h-14">
            {mobileAdminTabs.map(tab => {
              const active = tab.exact ? location.pathname === tab.to : location.pathname.startsWith(tab.to);
              return (
                <Link key={tab.to} to={tab.to} className="flex-1 flex flex-col items-center justify-center gap-0.5">
                  <tab.icon size={20} color={active ? colors.primary : colors.mobileNavInactive} />
                  <span className="text-[10px]" style={{ color: active ? colors.primary : colors.mobileNavInactive }}>{tab.label}</span>
                </Link>
              );
            })}
            <button type="button" className="flex-1 flex flex-col items-center justify-center gap-0.5" onClick={() => setMobileMoreOpen(true)}>
              <Menu size={20} color={colors.mobileNavInactive} />
              <span className="text-[10px]" style={{ color: colors.mobileNavInactive }}>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
};

export default AdminLayout;
