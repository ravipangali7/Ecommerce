import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueries } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ArrowRight, ChevronDown, Shield, Truck, CreditCard, HeadphonesIcon, Send } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import ProductCard, { type ProductCardProduct } from "@/components/shared/ProductCard";
import PreferredGoogleSourceCard from "@/components/shared/PreferredGoogleSourceCard";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { getAccessToken } from "@/lib/auth";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { registerWebPushToken } from "@/lib/firebaseMessaging";
import { FALLBACK_SITE_NAME, type StorefrontPublicSettings } from "@/lib/storefrontSettings";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";

type BannerSlide = { id: number; title: string; image: string; linkUrl: string; subtitle?: string; cta?: string };

const isExternalUrl = (url: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url.trim());

const BannerCta = ({
  linkUrl,
  className,
  style,
  children,
}: {
  linkUrl: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) => {
  const target = (linkUrl || "").trim();
  if (!target) return null;
  if (isExternalUrl(target)) {
    return (
      <a
        href={target}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        style={style}
      >
        {children}
      </a>
    );
  }
  return (
    <Link to={target.startsWith("/") ? target : `/${target}`} className={className} style={style}>
      {children}
    </Link>
  );
};

const HeroSlider = ({ banners }: { banners: BannerSlide[] }) => {
  const [current, setCurrent] = useState(0);
  const len = Math.max(banners.length, 1);
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => setCurrent(p => (p + 1) % len), 5000);
    return () => clearInterval(timer);
  }, [len, banners.length]);

  if (!banners.length) {
    return (
      <div className="relative w-full h-[200px] md:h-[280px] flex items-center justify-center shadow-banner" style={{ backgroundColor: colors.gray100 }}>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          No banners configured
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[340px] md:h-[520px] overflow-hidden shadow-banner">
      {banners.map((b, i) => {
        const active = i === current;
        return (
        <div
          key={b.id}
          aria-hidden={!active}
          className={`absolute inset-0 transition-opacity duration-700 ${active ? "opacity-100 z-10 pointer-events-auto" : "opacity-0 z-0 pointer-events-none"}`}
        >
          <img src={b.image || "/placeholder.svg"} alt={b.title} className="w-full h-full object-cover" loading="lazy" />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(135deg, rgba(15,23,42,0.75) 0%, rgba(15,23,42,0.3) 50%, transparent)" }}
          />
          <div className="absolute inset-0 flex items-center">
            <div className="px-6 md:px-16 max-w-lg">
              <h2 className="text-3xl md:text-5xl font-bold mb-3 leading-tight animate-fade-in-up" style={{ color: colors.white }}>
                {b.title}
              </h2>
              <p className="text-sm md:text-lg mb-6 animate-fade-in-up" style={{ color: colors.gray200, animationDelay: "0.1s" }}>
                {b.subtitle ?? ""}
              </p>
              <BannerCta
                linkUrl={b.linkUrl}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-xl text-sm font-semibold shadow-premium-lg transition-all duration-300 hover:scale-105 hover:shadow-lg animate-fade-in-up"
                style={{ backgroundColor: colors.primary, color: colors.white, animationDelay: "0.2s" }}
              >
                {b.cta ?? "Shop"} <ArrowRight size={16} />
              </BannerCta>
            </div>
          </div>
        </div>
        );
      })}
      <button
        type="button"
        className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl items-center justify-center transition-all duration-200 hover:scale-110 z-20"
        style={{ backgroundColor: "rgba(255,255,255,0.9)", backdropFilter: "blur(8px)" }}
        onClick={() => setCurrent(p => (p - 1 + len) % len)}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl items-center justify-center transition-all duration-200 hover:scale-110 z-20"
        style={{ backgroundColor: "rgba(255,255,255,0.9)", backdropFilter: "blur(8px)" }}
        onClick={() => setCurrent(p => (p + 1) % len)}
      >
        <ChevronRight size={20} />
      </button>
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex gap-2 z-20">
        {banners.map((_, i) => (
          <button
            key={i}
            type="button"
            className="w-2.5 h-2.5 rounded-full transition-all duration-300"
            style={{
              backgroundColor: i === current ? colors.white : "rgba(255,255,255,0.4)",
              transform: i === current ? "scale(1.3)" : "scale(1)",
            }}
            onClick={() => setCurrent(i)}
          />
        ))}
      </div>
    </div>
  );
};

const ScrollingBanner = ({ text, bgColor }: { text: string; bgColor: string }) => (
  <div className="overflow-hidden h-9 flex items-center" style={{ backgroundColor: bgColor }}>
    <div className="animate-marquee whitespace-nowrap flex">
      {[...Array(2)].map((_, i) => (
        <span key={i} className="text-xs font-medium mx-8 whitespace-pre" style={{ color: "rgba(255,255,255,0.8)" }}>
          {text}
        </span>
      ))}
    </div>
  </div>
);

const CountdownTimer = ({ endTime }: { endTime: Date }) => {
  const [timeLeft, setTimeLeft] = useState({ h: 0, m: 0, s: 0 });
  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, endTime.getTime() - Date.now());
      setTimeLeft({
        h: Math.floor(diff / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      });
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [endTime]);

  return (
    <div className="flex gap-2">
      {(
        [
          ["h", timeLeft.h],
          ["m", timeLeft.m],
          ["s", timeLeft.s],
        ] as const
      ).map(([l, v]) => (
        <div key={l} className="flex flex-col items-center">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold" style={{ backgroundColor: colors.primary, color: colors.white }}>
            {String(v).padStart(2, "0")}
          </span>
          <span className="text-[10px] mt-0.5 font-medium" style={{ color: colors.gray400 }}>
            {l === "h" ? "HRS" : l === "m" ? "MIN" : "SEC"}
          </span>
        </div>
      ))}
    </div>
  );
};

const TrustBadges = ({ freeShippingAboveLabel }: { freeShippingAboveLabel: string }) => (
  <section className="py-8 md:py-10">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        { icon: Truck, title: "Free Shipping", desc: `On orders above ${freeShippingAboveLabel}` },
        { icon: Shield, title: "Genuine Products", desc: "100% authentic guarantee" },
        { icon: CreditCard, title: "Secure Payment", desc: "SSL encrypted checkout" },
        { icon: HeadphonesIcon, title: "24/7 Support", desc: "Dedicated help center" },
      ].map(badge => (
        <div
          key={badge.title}
          className="flex items-center gap-3 p-4 rounded-2xl shadow-premium transition-all duration-300 hover:shadow-premium-lg hover:-translate-y-0.5"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
        >
          <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: colors.primaryLight }}>
            <badge.icon size={20} strokeWidth={1.5} style={{ color: colors.primary }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
              {badge.title}
            </p>
            <p className="text-xs" style={{ color: colors.textMuted }}>
              {badge.desc}
            </p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

type BlogPost = {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  featuredImage?: string | null;
  featuredImageAlt?: string;
  categoryName?: string;
  publishedAt?: string | null;
  readingTime: number;
};

type CategoryHome = { id: number; name: string; slug: string; image: string };

type FlashApi = { id: number; title: string; startTime: string; endTime: string; products: ProductCardProduct[] };

type FaqPublic = { id: number; question: string; answer: string };

const Homepage = () => {
  const accessToken = getAccessToken();
  useEffect(() => {
    if (!accessToken) return;
    void registerWebPushToken();
  }, [accessToken]);

  const [
    { data: settings },
    { data: categories = [] },
    { data: bannersApi = [] },
    { data: brands = [] },
    { data: blogPosts = [] },
    { data: faqEntries = [] },
    { data: flashApi },
    { data: featuredApi = [] },
    { data: launchApi = [] },
  ] = useQueries({
    queries: [
      { queryKey: ["settings", "public"], queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"), staleTime: 120_000, retry: false },
      { queryKey: ["categories"], queryFn: () => apiGet<CategoryHome[]>("/categories/"), staleTime: 120_000, retry: false },
      {
        queryKey: ["banners"],
        queryFn: () => apiGet<Array<{ id: number; title: string; image?: string | null; linkUrl?: string }>>("/banners/"),
        staleTime: 120_000,
        retry: false,
      },
      {
        queryKey: ["brands"],
        queryFn: () => apiGet<Array<{ id: number; name: string; slug: string; image?: string | null }>>("/brands/"),
        staleTime: 120_000,
        retry: false,
      },
      { queryKey: ["blog-posts"], queryFn: () => apiGet<BlogPost[]>("/blog-posts/"), staleTime: 120_000, retry: false },
      { queryKey: ["faqs"], queryFn: () => apiGet<FaqPublic[]>("/faqs/"), staleTime: 120_000, retry: false },
      {
        queryKey: ["flash-deals"],
        queryFn: () => apiGet<FlashApi | null>("/flash-deals/active/"),
        staleTime: 60_000,
        retry: false,
      },
      {
        queryKey: ["products", "featured"],
        queryFn: () => apiGet<ProductCardProduct[]>("/products/?is_featured=true"),
        staleTime: 60_000,
        retry: false,
      },
      {
        queryKey: ["products", "launch"],
        queryFn: () => apiGet<ProductCardProduct[]>("/products/?is_launch=true"),
        staleTime: 60_000,
        retry: false,
      },
    ],
  });

  const bannerSlides: BannerSlide[] = useMemo(
    () =>
      (bannersApi || []).map((b, idx) => ({
        id: b.id ?? idx,
        title: b.title,
        image: b.image || "",
        linkUrl: (b.linkUrl || "").trim(),
        subtitle: "",
        cta: "Shop Now",
      })),
    [bannersApi],
  );

  const freeShippingAbove = useMemo(() => {
    const raw = settings?.freeShippingAbove;
    if (raw == null || String(raw).trim() === "") return 20000;
    const n = numPrice(String(raw));
    return Number.isFinite(n) ? n : 20000;
  }, [settings]);

  const freeShippingAboveLabel = useMemo(
    () => formatPrice(freeShippingAbove),
    [freeShippingAbove],
  );

  const scrollText =
    typeof settings?.scrollingText === "string" && settings.scrollingText.trim()
      ? settings.scrollingText
      : `🔥 Free delivery on orders above ${freeShippingAboveLabel} · EMI on select products · New arrivals weekly · Best prices`;
  const scrollTextBgColor =
    typeof settings?.scrollingTextBgColor === "string" && settings.scrollingTextBgColor.trim()
      ? settings.scrollingTextBgColor
      : colors.secondary;

  const { map: featureMap } = useFeatureSettings();
  const showFlashDeal = featureIsActive(featureMap, "flashdeal");
  const showBrands = featureIsActive(featureMap, "brand");
  const showBlog = featureIsActive(featureMap, "blogpost");
  const flashDealSectionTitle = featureLabel(featureMap, "flashdeal", "Flash Deals");
  const blogSectionTitle = featureLabel(featureMap, "blogpost", "From Our Blog");

  const flashDeal = useMemo(() => {
    if (flashApi?.products?.length) {
      return {
        id: flashApi.id,
        title: flashApi.title || flashDealSectionTitle,
        endTime: new Date(flashApi.endTime),
        products: flashApi.products,
      };
    }
    return {
      id: 0,
      title: flashDealSectionTitle,
      endTime: new Date(Date.now() + 86400000),
      products: [] as ProductCardProduct[],
    };
  }, [flashApi, flashDealSectionTitle]);

  const featuredProducts = featuredApi.slice(0, 8);
  const latestProducts = launchApi.slice(0, 8);

  /** Homepage strip: only brands with a real logo asset (no placeholder / empty). */
  const brandsWithLogos = useMemo(() => {
    const isRealLogo = (url: string) =>
      url.length > 0 && !url.includes("placeholder") && !url.endsWith("/placeholder.svg");
    return brands.filter(b => typeof b.image === "string" && isRealLogo(b.image));
  }, [brands]);

  const brandMarqueeDurationSec = useMemo(
    () => Math.min(55, Math.max(22, brandsWithLogos.length * 6)),
    [brandsWithLogos.length],
  );

  const brandMarqueeItems = useMemo(
    () => (brandsWithLogos.length > 0 ? [...brandsWithLogos, ...brandsWithLogos] : []),
    [brandsWithLogos],
  );

  const [newsletterEmail, setNewsletterEmail] = useState("");
  const subscribe = useMutation({
    mutationFn: (email: string) => apiPost<{ id: number; created: boolean }>("/subscribers/", { email }),
    onSuccess: () => setNewsletterEmail(""),
  });

  const [openFaqId, setOpenFaqId] = useState<number | null>(null);
  useEffect(() => {
    if (openFaqId != null && !faqEntries.some(f => f.id === openFaqId)) {
      setOpenFaqId(null);
    }
  }, [faqEntries, openFaqId]);
  const [contactForm, setContactForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [contactSent, setContactSent] = useState(false);
  const [contactErr, setContactErr] = useState("");
  const [contactSubmitting, setContactSubmitting] = useState(false);

  const submitHomeContact = async () => {
    setContactErr("");
    setContactSubmitting(true);
    try {
      await apiPost("/contact-messages/", {
        name: contactForm.name.trim(),
        email: contactForm.email.trim(),
        phone: contactForm.phone.trim(),
        subject: contactForm.subject.trim(),
        message: contactForm.message.trim(),
      });
      setContactSent(true);
      setContactForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch (e) {
      setContactErr((e as Error).message || "Failed to send");
    } finally {
      setContactSubmitting(false);
    }
  };

  const siteLabel = settings?.siteName?.trim() || FALLBACK_SITE_NAME;
  const homeMetaDescription = settings?.siteMetaDescription?.trim();

  const indexPageMeta = useMemo(
    () => ({
      title: "Home",
      ...(homeMetaDescription ? { description: homeMetaDescription } : {}),
      canonicalUrl: "/",
      ogImage: settings?.coverImage || settings?.siteLogo || undefined,
      jsonLd: [
        {
          "@type": "Organization",
          name: siteLabel,
          url: "/",
          logo: settings?.siteLogo || undefined,
        },
        {
          "@type": "WebSite",
          name: siteLabel,
          url: "/",
          potentialAction: {
            "@type": "SearchAction",
            target: "/search?q={search_term_string}",
            "query-input": "required name=search_term_string",
          },
        },
      ],
    }),
    [siteLabel, homeMetaDescription, settings?.siteLogo, settings?.coverImage],
  );

  usePageMeta(indexPageMeta);

  return (
    <WebsiteLayout>
      <ScrollingBanner text={scrollText} bgColor={scrollTextBgColor} />
      <HeroSlider banners={bannerSlides} />

      <div className="max-w-[1280px] mx-auto px-4">
        <TrustBadges freeShippingAboveLabel={freeShippingAboveLabel} />

        <section className="py-8 md:py-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>
              Shop by Category
            </h2>
            <Link
              to="/category/all"
              className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80"
              style={{ color: colors.primary }}
            >
              See all <ArrowRight size={14} />
            </Link>
          </div>
          {categories.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No categories yet.
            </p>
          ) : (
            <div className="flex justify-start items-start gap-4 overflow-x-auto scrollbar-hidden pb-2 -mx-1 px-1">
              {categories.map(cat => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="group flex flex-shrink-0 flex-col items-center text-center min-w-[88px] max-w-[160px]"
                >
                  <img
                    src={cat.image || "/placeholder.svg"}
                    alt={cat.name}
                    className="h-[68px] w-auto max-w-[120px] sm:h-[76px] sm:max-w-[130px] md:h-[84px] md:max-w-[150px] object-contain grayscale transition-[filter] duration-300 ease-in-out group-hover:grayscale-0"
                    loading="lazy"
                  />
                  <p
                    className="mt-3 text-[10px] sm:text-[11px] md:text-xs font-medium leading-tight tracking-wide uppercase"
                    style={{ color: colors.textPrimary }}
                  >
                    {cat.name}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="py-8 md:py-10 section-alt -mx-4 px-4 md:rounded-2xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>
              Featured Products
            </h2>
            <Link
              to="/category/all"
              className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80"
              style={{ color: colors.primary }}
            >
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {featuredProducts.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No featured products.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {featuredProducts.map(p => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>

        <div className="relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2">
          <ScrollingBanner text={scrollText} bgColor={scrollTextBgColor} />
        </div>

        <section className="py-8 md:py-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>
              Latest Arrivals
            </h2>
            <Link
              to="/category/all"
              className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80"
              style={{ color: colors.primary }}
            >
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {latestProducts.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No new launches yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {latestProducts.map(p => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>

        {showFlashDeal && (
        <section className="py-8 md:py-10">
          <div className="rounded-2xl p-5 md:p-8 shadow-banner" style={{ background: "linear-gradient(135deg, #831843 0%, #9D174D 100%)" }}>
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
              <div className="flex items-center gap-4 flex-wrap">
                <h2 className="text-lg md:text-xl font-bold" style={{ color: colors.white }}>
                  ⚡ {flashDeal.title}
                </h2>
                <CountdownTimer endTime={flashDeal.endTime} />
              </div>
              <Link to="/flash-deals" className="text-sm font-medium transition-colors hover:opacity-80" style={{ color: colors.primary }}>
                View All
              </Link>
            </div>
            {flashDeal.products.length === 0 ? (
              <p className="text-sm" style={{ color: colors.gray400 }}>
                No active flash sale.
              </p>
            ) : (
              <div className="flex gap-4 md:gap-5 overflow-x-auto scrollbar-hidden pb-2">
                {flashDeal.products.map(p => (
                  <div key={p.id} className="flex-shrink-0 w-[200px] md:w-[240px]">
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        )}

        {showBrands && (
        <section className="py-8 md:py-10 section-alt -mx-4 px-4 md:rounded-2xl" aria-labelledby="home-brands-heading">
          <h2 id="home-brands-heading" className="text-xl md:text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>
            Top Brands
          </h2>
          {brandsWithLogos.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              {brands.length === 0 ? "No brands yet." : "No brand logos to show yet."}
            </p>
          ) : (
            <div
              className="overflow-hidden group/marquee py-1"
              style={{
                maskImage: "linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)",
                WebkitMaskImage: "linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)",
              }}
            >
              <div
                className="flex w-max items-center gap-12 md:gap-16 px-4 md:px-8 py-4 group-hover/marquee:[animation-play-state:paused]"
                style={{
                  animation: `marquee ${brandMarqueeDurationSec}s linear infinite`,
                }}
              >
                {brandMarqueeItems.map((b, i) => (
                  <Link
                    key={`${b.id}-${i}`}
                    to={`/brand/${b.slug}`}
                    aria-label={b.name}
                    className="group flex h-16 w-28 shrink-0 items-center justify-center md:h-[72px] md:w-32"
                  >
                    <img
                      src={b.image!}
                      alt=""
                      className="max-h-full max-w-full object-contain grayscale transition-[filter] duration-300 ease-out group-hover:grayscale-0"
                      loading="lazy"
                      draggable={false}
                    />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
        )}

        {showBlog && (
        <section className="py-8 md:py-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg md:text-xl font-bold" style={{ color: colors.textPrimary }}>
              {blogSectionTitle}
            </h2>
            <Link to="/blog" className="text-sm font-medium flex items-center gap-1 transition-colors hover:opacity-80" style={{ color: colors.primary }}>
              Read more <ArrowRight size={14} />
            </Link>
          </div>
          {blogPosts.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No blog posts yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {blogPosts.slice(0, 3).map(post => (
                <Link
                  key={post.id}
                  to={`/blog/${post.slug}`}
                  className="rounded-2xl overflow-hidden group shadow-premium hover:shadow-premium-lg transition-all duration-300 hover:-translate-y-1"
                  style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
                >
                  {post.featuredImage && (
                    <div className="aspect-[16/9] overflow-hidden">
                      <img
                        src={post.featuredImage}
                        alt={post.featuredImageAlt || post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="p-3.5">
                    {post.categoryName && (
                      <span className="text-[10px] px-2 py-0.5 rounded-lg font-medium" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>
                        {post.categoryName}
                      </span>
                    )}
                    <h3 className="text-sm font-semibold mt-2 mb-1 line-clamp-1" style={{ color: colors.textPrimary }}>
                      {post.title}
                    </h3>
                    <p className="text-xs line-clamp-1" style={{ color: colors.textMuted }}>
                      {post.publishedAt} · {post.readingTime} min
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
        )}

        <section className="py-8 md:py-10" aria-labelledby="home-faq-contact-heading">
          <h2 id="home-faq-contact-heading" className="text-xl md:text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>
            Questions & contact
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 items-start">
            <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <h3 className="text-lg font-semibold mb-4" style={{ color: colors.textPrimary }}>
                Frequently asked questions
              </h3>
              {faqEntries.length === 0 ? (
                <p className="text-sm" style={{ color: colors.textMuted }}>
                  No questions have been published yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {faqEntries.map(item => {
                    const open = openFaqId === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="w-full flex items-center justify-between gap-3 text-left rounded-xl px-3.5 py-3 transition-colors"
                          style={{
                            backgroundColor: open ? colors.primaryLight : colors.gray50,
                            border: `1px solid ${open ? colors.primary : colors.border}`,
                          }}
                          aria-expanded={open}
                          onClick={() => setOpenFaqId(open ? null : item.id)}
                        >
                          <span className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                            {item.question}
                          </span>
                          <ChevronDown
                            size={18}
                            className="flex-shrink-0 transition-transform duration-200"
                            style={{ color: colors.primary, transform: open ? "rotate(180deg)" : undefined }}
                          />
                        </button>
                        {open && (
                          <p className="text-sm px-3.5 pt-2 pb-1 leading-relaxed" style={{ color: colors.textSecondary }}>
                            {item.answer}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <h3 className="text-lg font-semibold mb-1" style={{ color: colors.textPrimary }}>
                Send us a message
              </h3>
              <p className="text-xs mb-4" style={{ color: colors.textMuted }}>
                We will reply as soon as we can.
              </p>
              {contactSent ? (
                <div className="text-center py-8">
                  <p className="text-lg font-medium mb-2" style={{ color: colors.success }}>
                    Message sent!
                  </p>
                  <p className="text-sm" style={{ color: colors.textSecondary }}>
                    We will get back to you soon.
                  </p>
                  <button
                    type="button"
                    className="mt-6 text-sm font-medium underline-offset-2 hover:underline"
                    style={{ color: colors.primary }}
                    onClick={() => {
                      setContactSent(false);
                      setContactErr("");
                    }}
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {contactErr && (
                    <p className="text-sm" style={{ color: colors.error }}>
                      {contactErr}
                    </p>
                  )}
                  {(
                    [
                      { key: "name", label: "Name", type: "text" },
                      { key: "email", label: "Email", type: "email" },
                      { key: "phone", label: "Phone", type: "tel" },
                      { key: "subject", label: "Subject", type: "text" },
                    ] as const
                  ).map(f => (
                    <div key={f.key}>
                      <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                        {f.label}
                      </label>
                      <input
                        type={f.type}
                        className="w-full h-10 px-3 rounded-xl text-sm"
                        style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                        value={contactForm[f.key]}
                        onChange={e => setContactForm({ ...contactForm, [f.key]: e.target.value })}
                      />
                    </div>
                  ))}
                  <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                      Message
                    </label>
                    <textarea
                      className="w-full min-h-[120px] px-3 py-2 rounded-xl text-sm resize-y"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                      value={contactForm.message}
                      onChange={e => setContactForm({ ...contactForm, message: e.target.value })}
                      required
                    />
                  </div>
                  <button
                    type="button"
                    disabled={contactSubmitting}
                    className="h-11 px-6 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-60 transition-opacity"
                    style={{ backgroundColor: colors.primary, color: colors.white }}
                    onClick={submitHomeContact}
                  >
                    <Send size={16} /> {contactSubmitting ? "Sending…" : "Send message"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <PreferredGoogleSourceCard />

        <section className="py-8 md:py-10 mb-6">
          <div
            className="rounded-2xl p-6 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-banner relative overflow-hidden"
            style={{ background: "linear-gradient(135deg, #831843 0%, #9D174D 100%)" }}
          >
            <div className="absolute inset-0 opacity-5" style={{ backgroundImage: "radial-gradient(circle at 30% 50%, #EC4899 0%, transparent 50%)" }} />
            <div className="relative">
              <h2 className="text-xl md:text-2xl font-bold mb-1" style={{ color: colors.white }}>
                Subscribe to Our Newsletter
              </h2>
              <p className="text-sm" style={{ color: colors.gray400 }}>
                Get the latest deals and updates straight to your inbox.
              </p>
            </div>
            <form
              className="flex w-full md:w-auto gap-2 relative flex-col sm:flex-row"
              onSubmit={e => {
                e.preventDefault();
                if (newsletterEmail.trim()) subscribe.mutate(newsletterEmail.trim());
              }}
            >
              <input
                type="email"
                required
                placeholder="Your email"
                value={newsletterEmail}
                onChange={e => setNewsletterEmail(e.target.value)}
                className="flex-1 md:w-[280px] h-12 px-4 rounded-xl text-sm"
                style={{ backgroundColor: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)", color: colors.white }}
              />
              <button
                type="submit"
                disabled={subscribe.isPending}
                className="h-12 px-6 rounded-xl text-sm font-semibold transition-all duration-300 hover:scale-105 disabled:opacity-60"
                style={{ backgroundColor: colors.primary, color: colors.white }}
              >
                {subscribe.isPending ? "…" : "Subscribe"}
              </button>
            </form>
            {subscribe.isSuccess && <p className="text-xs text-green-400 relative md:absolute md:bottom-2">Thanks for subscribing!</p>}
            {subscribe.isError && (
              <p className="text-xs text-red-400 relative">{(subscribe.error as Error).message || "Could not subscribe."}</p>
            )}
          </div>
        </section>
      </div>
    </WebsiteLayout>
  );
};

export default Homepage;
