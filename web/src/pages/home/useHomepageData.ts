import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueries } from "@tanstack/react-query";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import type { ProductCardProduct } from "@/components/shared/ProductCard";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { getAccessToken } from "@/lib/auth";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { registerWebPushToken } from "@/lib/firebaseMessaging";
import { FALLBACK_SITE_NAME, type StorefrontPublicSettings } from "@/lib/storefrontSettings";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";
import type { BannerSlide, BlogPost, CategoryHome, FlashApi, FaqPublic } from "@/pages/home/homeShared";

export function useHomepageData() {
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

  const freeShippingAboveLabel = useMemo(() => formatPrice(freeShippingAbove), [freeShippingAbove]);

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
        { "@type": "Organization", name: siteLabel, url: "/", logo: settings?.siteLogo || undefined },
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

  return {
    settings,
    categories,
    brands,
    blogPosts,
    faqEntries,
    bannerSlides,
    freeShippingAboveLabel,
    scrollText,
    scrollTextBgColor,
    showFlashDeal,
    showBrands,
    showBlog,
    flashDeal,
    blogSectionTitle,
    featuredProducts,
    latestProducts,
    brandsWithLogos,
    brandMarqueeDurationSec,
    brandMarqueeItems,
    newsletterEmail,
    setNewsletterEmail,
    subscribe,
    openFaqId,
    setOpenFaqId,
    contactForm,
    setContactForm,
    contactSent,
    setContactSent,
    contactErr,
    setContactErr,
    contactSubmitting,
    submitHomeContact,
  };
}
