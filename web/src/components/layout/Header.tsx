import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Heart, ShoppingBag, User, Menu, X, Phone, Mail } from "lucide-react";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { isAuthenticated, isCustomerSession } from "@/lib/auth";
import { StoreSocialLinks } from "@/components/shared/StoreSocialLinks";
import {
  FALLBACK_CONTACT_EMAIL,
  FALLBACK_CONTACT_PHONE,
  FALLBACK_LOGO_PATH,
  FALLBACK_SITE_NAME,
  type StorefrontPublicSettings,
} from "@/lib/storefrontSettings";
import { StorefrontHeaderNav } from "@/components/layout/StorefrontHeaderNav";
import { useIsCosmeticTheme } from "@/hooks/useStorefrontTheme";
type ProductSuggestRow = { id: number; name: string; slug: string };

const SUGGEST_DEBOUNCE_MS = 280;
const SUGGEST_MIN_CHARS = 2;

function ProductSearchSuggestions({
  listId,
  open,
  loading,
  products,
  onNavigate,
}: {
  listId: string;
  open: boolean;
  loading: boolean;
  products: ProductSuggestRow[];
  onNavigate: () => void;
}) {
  if (!open) return null;

  return (
    <ul
      id={listId}
      role="listbox"
      className="absolute left-0 right-0 top-full z-[70] mt-1 max-h-[min(320px,50vh)] overflow-y-auto rounded-xl py-1 shadow-lg"
      style={{ backgroundColor: colors.white, border: `1px solid ${colors.border}` }}
    >
      {loading && (
        <li className="px-3 py-2.5 text-sm" style={{ color: colors.textMuted }}>
          Searching…
        </li>
      )}
      {!loading && products.length === 0 && (
        <li className="px-3 py-2.5 text-sm" style={{ color: colors.textMuted }}>
          No matching products
        </li>
      )}
      {products.map(p => (
        <li key={p.id} role="option">
          <Link
            to={`/product/${p.slug}`}
            className="block px-3 py-2.5 text-sm transition-colors storefront-hover-surface-subtle truncate"
            style={{ color: colors.textPrimary }}
            onMouseDown={e => e.preventDefault()}
            onClick={onNavigate}
          >
            {p.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const Topbar = () => {
  const isCosmetic = useIsCosmeticTheme();
  const { data: s } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });
  const phone = (s?.whatsappShareNumber || "").trim() || FALLBACK_CONTACT_PHONE;
  const email = (s?.contactEmail || "").trim() || FALLBACK_CONTACT_EMAIL;
  const showSocial =
    !!(s?.facebookUrl?.trim() || s?.instagramUrl?.trim() || s?.youtubeUrl?.trim() || s?.tiktokUrl?.trim());

  return (
    <div
      className="hidden md:block h-8 text-xs"
      style={{
        backgroundColor: isCosmetic ? colors.primaryLight : colors.secondary,
        color: isCosmetic ? colors.primary : colors.white,
        borderBottom: isCosmetic ? `1px solid ${colors.border}` : undefined,
      }}
    >
      <div className="max-w-[1280px] mx-auto px-6 h-full flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <Phone size={12} /> {phone}
          </span>
          <span className="flex items-center gap-1">
            <Mail size={12} /> {email}
          </span>
        </div>
        {showSocial ? (
          <div className="flex items-center gap-3">
            <span className={isCosmetic ? "font-medium" : ""}>Follow us</span>
            <StoreSocialLinks settings={s ?? {}} size="sm" variant={isCosmetic ? "default" : "onDark"} />
          </div>
        ) : null}
      </div>
    </div>
  );
};

const Header = () => {
  const isCosmetic = useIsCosmeticTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [desktopSuggestContext, setDesktopSuggestContext] = useState(false);
  const blurClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), SUGGEST_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q]);

  const suggestTerm = debouncedQ.trim();
  const suggestEnabled = suggestTerm.length >= SUGGEST_MIN_CHARS && (desktopSuggestContext || searchOpen);

  const { data: suggestions = [], isLoading: suggestionsLoading } = useQuery({
    queryKey: ["product-suggestions", suggestTerm],
    queryFn: () =>
      apiGet<ProductSuggestRow[]>(
        `/products/?search=${encodeURIComponent(suggestTerm)}&limit=10&ordering=name`
      ),
    enabled: suggestEnabled,
    staleTime: 60_000,
    retry: false,
  });

  const suggestionsBusy = suggestEnabled && suggestionsLoading;

  const showSuggestPanel = suggestTerm.length >= SUGGEST_MIN_CHARS && (desktopSuggestContext || searchOpen);

  const clearBlurTimer = () => {
    if (blurClearTimerRef.current != null) {
      clearTimeout(blurClearTimerRef.current);
      blurClearTimerRef.current = null;
    }
  };

  const scheduleDesktopSuggestClose = () => {
    clearBlurTimer();
    blurClearTimerRef.current = setTimeout(() => setDesktopSuggestContext(false), 200);
  };

  const { data: pubSettings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const { data: cartCountData } = useQuery({
    queryKey: ["cart", "count"],
    queryFn: () => apiGet<{ count: number }>("/cart/count/"),
    staleTime: 30_000,
    retry: false,
  });

  const { data: wishCountData } = useQuery({
    queryKey: ["wishlist", "count"],
    queryFn: () => apiGet<{ count: number }>("/account/wishlist/count/"),
    enabled: isCustomerSession(),
    staleTime: 30_000,
    retry: false,
  });

  const siteLabel = pubSettings?.siteName?.trim() || FALLBACK_SITE_NAME;
  const logoSrc = (pubSettings?.siteLogo || "").trim() || FALLBACK_LOGO_PATH;
  const navTree = pubSettings?.navTree ?? [];

  const cartCount = cartCountData?.count ?? 0;
  const wishCount = isCustomerSession() ? (wishCountData?.count ?? 0) : 0;

  const submitSearch = () => {
    const term = q.trim();
    if (term) navigate(`/search?q=${encodeURIComponent(term)}`);
    setSearchOpen(false);
    setDesktopSuggestContext(false);
  };

  const dismissSuggestions = () => {
    clearBlurTimer();
    setDesktopSuggestContext(false);
  };

  return (
    <>
      <header
        className={`sticky top-0 z-50 shadow-premium ${isCosmetic ? "h-[72px]" : "h-16"}`}
        style={{ backgroundColor: colors.white, borderBottom: `1px solid ${colors.border}` }}
      >
        <div className={`max-w-[1280px] mx-auto px-4 h-full flex items-center gap-4 ${isCosmetic ? "justify-center md:grid md:grid-cols-[auto_1fr_auto] md:justify-items-center" : "justify-between"}`}>
          <button type="button" className="md:hidden p-2 rounded-xl transition-colors storefront-hover-surface md:justify-self-start" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X size={22} strokeWidth={1.5} /> : <Menu size={22} strokeWidth={1.5} />}
          </button>

          <Link to="/" className="flex-shrink-0">
            <img src={logoSrc} alt={siteLabel} className="h-10 object-contain" loading="lazy" />
          </Link>

          <form
            className={`hidden md:flex relative z-[1] ${isCosmetic ? "w-full max-w-[560px] justify-self-center" : "flex-1 max-w-[500px]"}`}
            onSubmit={e => {
              e.preventDefault();
              submitSearch();
            }}
          >
            <input
              id="header-search-desktop"
              type="search"
              placeholder="Search products..."
              value={q}
              onChange={e => setQ(e.target.value)}
              autoComplete="off"
              aria-autocomplete="list"
              aria-controls="header-search-suggestions-desktop"
              aria-expanded={showSuggestPanel}
              onKeyDown={e => {
                if (e.key === "Escape") dismissSuggestions();
              }}
              className={`w-full h-10 pl-4 pr-24 text-sm transition-all duration-200 focus:shadow-md ${isCosmetic ? "rounded-full bg-[var(--color-gray-50)]" : "rounded-xl"}`}
              style={{ border: `1px solid ${colors.border}` }}
              onFocus={e => {
                clearBlurTimer();
                setDesktopSuggestContext(true);
                e.target.style.borderColor = colors.primary;
              }}
              onBlur={e => {
                e.target.style.borderColor = colors.border;
                scheduleDesktopSuggestClose();
              }}
            />
            {q.length > 0 && (
              <button
                type="button"
                className="absolute right-11 top-0 z-[2] h-10 w-9 flex items-center justify-center rounded-lg transition-colors storefront-hover-surface"
                style={{ color: colors.textSecondary }}
                aria-label="Clear search"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  setQ("");
                  clearBlurTimer();
                  setDesktopSuggestContext(true);
                }}
              >
                <X size={16} strokeWidth={2} />
              </button>
            )}
            <button
              type="submit"
              className={`absolute right-0 top-0 h-10 w-10 flex items-center justify-center transition-transform duration-200 hover:scale-105 ${isCosmetic ? "rounded-full" : "rounded-xl"}`}
              style={{ backgroundColor: colors.primary }}
              aria-label="Search"
            >
              <Search size={16} color={colors.white} strokeWidth={1.5} />
            </button>
            <ProductSearchSuggestions
              listId="header-search-suggestions-desktop"
              open={showSuggestPanel}
              loading={suggestionsBusy}
              products={suggestions}
              onNavigate={dismissSuggestions}
            />
          </form>

          <div className="flex items-center gap-1 md:gap-2">
            <button type="button" className="md:hidden p-2.5 rounded-xl transition-colors storefront-hover-surface" onClick={() => setSearchOpen(!searchOpen)}>
              <Search size={20} strokeWidth={1.5} style={{ color: colors.textPrimary }} />
            </button>
            <Link
              to="/account/wishlist"
              className="hidden md:flex relative p-2.5 rounded-xl transition-all duration-200 storefront-hover-surface hover:scale-105"
              aria-label="Wishlist"
            >
              <Heart size={20} strokeWidth={1.5} style={{ color: colors.textPrimary }} />
              {wishCount > 0 && (
                <span
                  className="absolute top-1 right-1 min-w-[16px] h-4 px-0.5 rounded-full text-[10px] flex items-center justify-center font-medium"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                >
                  {wishCount > 9 ? "9+" : wishCount}
                </span>
              )}
            </Link>
            <Link to="/cart" className="relative p-2.5 rounded-xl transition-all duration-200 storefront-hover-surface hover:scale-105 md:justify-self-end" aria-label="Cart">
              <ShoppingBag size={20} strokeWidth={1.5} style={{ color: colors.textPrimary }} />
              {cartCount > 0 && (
                <span
                  className="absolute top-1 right-1 min-w-[16px] h-4 px-0.5 rounded-full text-[10px] flex items-center justify-center font-medium"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                >
                  {cartCount > 9 ? "9+" : cartCount}
                </span>
              )}
            </Link>
            <Link to="/account" className="hidden md:flex p-2.5 rounded-xl transition-all duration-200 storefront-hover-surface hover:scale-105" aria-label="Account">
              <User size={20} strokeWidth={1.5} style={{ color: colors.textPrimary }} />
            </Link>
          </div>
        </div>
      </header>

      {searchOpen && (
        <div className="fixed inset-0 z-[60] p-4 pt-20 animate-fade-in-up" style={{ backgroundColor: colors.white }}>
          <button type="button" className="absolute top-4 right-4 p-2 rounded-xl storefront-hover-surface" onClick={() => setSearchOpen(false)}>
            <X size={22} strokeWidth={1.5} />
          </button>
          <div className="relative">
            <form
              onSubmit={e => {
                e.preventDefault();
                submitSearch();
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <input
                  id="header-search-mobile"
                  type="search"
                  placeholder="Search products..."
                  className="w-full h-12 pl-4 pr-11 rounded-xl text-base"
                  style={{ border: `2px solid ${colors.primary}` }}
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  autoComplete="off"
                  aria-autocomplete="list"
                  aria-controls="header-search-suggestions-mobile"
                  aria-expanded={showSuggestPanel}
                  onKeyDown={e => {
                    if (e.key === "Escape") setSearchOpen(false);
                  }}
                  autoFocus
                />
                {q.length > 0 && (
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors storefront-hover-surface"
                    style={{ color: colors.textSecondary }}
                    aria-label="Clear search"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => setQ("")}
                  >
                    <X size={18} strokeWidth={2} />
                  </button>
                )}
              </div>
              <button type="submit" className="h-12 px-4 rounded-xl text-sm font-semibold flex-shrink-0" style={{ backgroundColor: colors.primary, color: colors.white }}>
                Go
              </button>
            </form>
            <ProductSearchSuggestions
              listId="header-search-suggestions-mobile"
              open={showSuggestPanel}
              loading={suggestionsBusy}
              products={suggestions}
              onNavigate={() => setSearchOpen(false)}
            />
          </div>
        </div>
      )}

      <nav
        className="hidden md:block h-11 sticky top-16 z-40"
        style={{
          backgroundColor: isCosmetic ? colors.white : colors.secondary,
          borderBottom: isCosmetic ? `1px solid ${colors.border}` : undefined,
        }}
      >
        <div className="max-w-[1280px] mx-auto px-6 h-full flex items-center gap-6 overflow-x-auto scrollbar-hidden">
          <StorefrontHeaderNav items={navTree} isCosmetic={isCosmetic} variant="desktop" />
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[55]">
          <div className="absolute inset-0" style={{ backgroundColor: colors.overlay }} onClick={() => setMobileMenuOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-[85%] max-w-[320px] animate-slide-in-right" style={{ backgroundColor: colors.white }}>
            <div className="p-5 flex items-center justify-between" style={{ borderBottom: `1px solid ${colors.border}` }}>
              <img src={logoSrc} alt={siteLabel} className="h-8 object-contain object-left" loading="lazy" />
              <button type="button" className="p-2 rounded-xl storefront-hover-surface" onClick={() => setMobileMenuOpen(false)}>
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            <div className="p-4 space-y-1 max-h-[calc(100vh-80px)] overflow-y-auto">
              <Link
                to="/account"
                className="flex items-center gap-3 p-3.5 rounded-xl mb-3 transition-colors storefront-hover-surface"
                style={{ backgroundColor: colors.primaryLight }}
                onClick={() => setMobileMenuOpen(false)}
              >
                <User size={20} strokeWidth={1.5} style={{ color: colors.primary }} />
                <span className="text-sm font-medium" style={{ color: colors.primary }}>
                  My Account
                </span>
              </Link>
              <StorefrontHeaderNav
                items={navTree}
                isCosmetic={isCosmetic}
                variant="mobile"
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export { Topbar, Header };
export default Header;
