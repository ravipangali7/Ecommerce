import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronRight, Star, Heart, ShoppingBag, Minus, Plus, Truck, Shield, MessageCircle, CalendarClock, Gift, BadgeCheck, HelpCircle, Store, Clock3 } from "lucide-react";
import Lightbox from "yet-another-react-lightbox";
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/thumbnails.css";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import ProductCard, { type ProductCardProduct } from "@/components/shared/ProductCard";
import { ProductSocialShare } from "@/components/shared/ProductSocialShare";
import PreferredGoogleSourceCard from "@/components/shared/PreferredGoogleSourceCard";
import colors from "@/constants/colors";
import { apiGet, apiPost, apiPostForm } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import {
  applyFlashDiscountNum,
  combinationFinalPriceNum,
  getStorefrontVariantCombinations,
} from "@/lib/productVariants";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { addRecentlyViewedProduct } from "@/lib/recentlyViewed";
import { htmlWithLazyImages, richTextOrPlainToHtml } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import { buildCanonicalUrl } from "@/lib/metaTags";

type DetailProduct = {
  id: number;
  name: string;
  slug: string;
  sku?: string;
  price: string;
  discount: string;
  discountType: "percentage" | "flat";
  finalPrice: string;
  stock: number;
  rating: number;
  reviewCount: number;
  shortDescription: string;
  description: string;
  metaTitle?: string;
  metaDescription?: string;
  hasVariations: boolean;
  variantsData: Record<string, unknown>;
  emiEligible: boolean;
  /** Minimum down payment as % of financed price; "0.00" when unset. */
  emiDownpaymentPercentage?: string;
  isLaunch?: boolean;
  prebookAdvance?: boolean;
  prebookAdvanceAmount?: string;
  flashDealActive?: boolean;
  flashDiscountType?: string;
  flashDiscountValue?: string;
  brandId: number | null;
  brand?: { id: number; name: string; slug: string; image?: string | null } | null;
  category?: { id: number; name: string; slug: string } | null;
  images: Array<{ id: number; url?: string | null; variation?: string }>;
  freeProduct?: { id: number; name: string; slug: string; image?: string | null } | null;
  isGuaranteed?: boolean;
  guaranteeText?: string;
};

type PublicSettings = {
  whatsappShareNumber?: string;
  freeShippingAbove?: string;
  emiEnable?: boolean | string;
  emiMinimumAmount?: string;
  emiInterestRate?: string;
  emiTenureOptions?: number[];
  emiProcessingFee?: string;
  esewaQr?: string;
  khaltiQr?: string;
  bankQr?: string;
  qrPaymentImage?: string;
};

type Review = {
  id: number;
  customerName: string;
  rating: number;
  review: string;
  createdAt: string;
  verifiedBuyer?: boolean;
};

type ProductInquiry = {
  id: number;
  name: string;
  question: string;
  answer: string;
  answeredAt: string;
  createdAt: string;
};

type ReviewEligibility = {
  purchasedDeliveredPaid: boolean;
  canWriteReview: boolean;
  pendingApproval: boolean;
  hasApprovedReview: boolean;
};

type MeProfile = { firstName?: string; lastName?: string; email?: string; phone?: string };
type PickupLocation = { id: number; name: string; location: string };

const ProductDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState("");
  const [selectedTab, setSelectedTab] = useState("description");
  const [currentImage, setCurrentImage] = useState(0);
  const [emiTenure, setEmiTenure] = useState(6);
  const [emiDown, setEmiDown] = useState("0");
  const [emiName, setEmiName] = useState("");
  const [emiPhone, setEmiPhone] = useState("");
  const [emiAddress, setEmiAddress] = useState("");
  const [emiNid, setEmiNid] = useState("");
  const [prebookModalOpen, setPrebookModalOpen] = useState(false);
  const [prebookWallet, setPrebookWallet] = useState<"esewa" | "khalti" | "bank">("esewa");
  const [prebookProofFile, setPrebookProofFile] = useState<File | null>(null);
  const [prebookNotes, setPrebookNotes] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [inquiryName, setInquiryName] = useState("");
  const [inquiryEmail, setInquiryEmail] = useState("");
  const [inquiryPhone, setInquiryPhone] = useState("");
  const [inquiryQuestion, setInquiryQuestion] = useState("");
  const autoOpenedReviewsTabKey = useRef<string>("");
  const galleryTouchStartX = useRef<number | null>(null);
  const thumbBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [hoverZoomCapable, setHoverZoomCapable] = useState(false);
  const [imageZoomActive, setImageZoomActive] = useState(false);
  const [imageZoomOriginPct, setImageZoomOriginPct] = useState({ x: 50, y: 50 });
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [pickupModalOpen, setPickupModalOpen] = useState(false);
  const [pickupFullName, setPickupFullName] = useState("");
  const [pickupEmail, setPickupEmail] = useState("");
  const [pickupPhone, setPickupPhone] = useState("");
  const [pickupLocationId, setPickupLocationId] = useState<number | "">("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [pickupUsePoints, setPickupUsePoints] = useState(0);

  const [{ data: product, isLoading, error }, { data: reviews = [] }, { data: settings }] = useQueries({
    queries: [
      {
        queryKey: ["product", slug],
        queryFn: () => apiGet<DetailProduct>(`/products/${slug}/`),
        enabled: !!slug,
      },
      {
        queryKey: ["product-reviews", slug],
        queryFn: async () => {
          const p = await apiGet<DetailProduct>(`/products/${slug}/`);
          return apiGet<Review[]>(`/products/${p.id}/reviews/`);
        },
        enabled: !!slug,
      },
      { queryKey: ["settings", "public"], queryFn: () => apiGet<PublicSettings>("/settings/public/"), staleTime: 120_000 },
    ],
  });

  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<MeProfile>("/auth/me/"),
    enabled: isAuthenticated(),
    staleTime: 60_000,
  });

  const { data: reviewEligibility } = useQuery({
    queryKey: ["account", "product-review-eligibility", product?.id],
    queryFn: () => apiGet<ReviewEligibility>(`/account/products/${product!.id}/reviews/eligibility/`),
    enabled: isAuthenticated() && !!product?.id,
    staleTime: 30_000,
  });

  const { data: inquiries = [] } = useQuery({
    queryKey: ["product-inquiries", product?.id],
    queryFn: () => apiGet<ProductInquiry[]>(`/products/${product!.id}/inquiries/`),
    enabled: !!product?.id,
    staleTime: 60_000,
  });
  const { data: pickupLocations = [] } = useQuery({
    queryKey: ["locations"],
    queryFn: () => apiGet<PickupLocation[]>("/locations/"),
    staleTime: 120_000,
  });

  const submitInquiry = useMutation({
    mutationFn: () =>
      apiPost(`/products/${product!.id}/inquiries/create/`, {
        name: inquiryName.trim(),
        email: inquiryEmail.trim(),
        phone: inquiryPhone.trim(),
        question: inquiryQuestion.trim(),
      }),
    onSuccess: () => {
      toast.success("Thanks! Your question was sent. We'll reply by email.");
      setInquiryQuestion("");
      qc.invalidateQueries({ queryKey: ["product-inquiries", product?.id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not submit your question"),
  });

  const categorySlug = product?.category?.slug;
  const { data: related = [] } = useQuery({
    queryKey: ["products", "related", categorySlug, product?.id],
    queryFn: () => apiGet<ProductCardProduct[]>(`/products/?category=${categorySlug}`),
    enabled: !!categorySlug && !!product?.id,
  });

  const { data: frequentlyBought = [] } = useQuery({
    queryKey: ["products", "frequently-bought-together", slug],
    queryFn: () => apiGet<ProductCardProduct[]>(`/products/${slug}/frequently-bought-together/`),
    enabled: !!slug,
  });

  const relatedFiltered = useMemo(
    () => related.filter(p => p.id !== product?.id).slice(0, 4),
    [related, product?.id],
  );

  const frequentlyBoughtFiltered = useMemo(
    () => frequentlyBought.filter(p => p.id !== product?.id).slice(0, 4),
    [frequentlyBought, product?.id],
  );

  const addCart = useMutation({
    mutationFn: () =>
      apiPost("/cart/add/", {
        productId: product!.id,
        quantity: qty,
        variationDetails: selectedVariant,
        variationsData:
          selectedVariant.trim() && (variantCombos?.length || legacyVariantKeys.length)
            ? { combination: selectedVariant }
            : {},
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["cart", "count"] });
    },
  });

  const addWishlist = useMutation({
    mutationFn: () => apiPost("/account/wishlist/add/", { productId: product!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wishlist"] }),
  });
  const pickupCreate = useMutation({
    mutationFn: () => {
      if (!product) throw new Error("Product not loaded.");
      if (!pickupLocationId) throw new Error("Please select a pickup store.");
      if (!pickupDate || !pickupTime) throw new Error("Please select pickup date and time.");
      const dt = new Date(`${pickupDate}T${pickupTime}`);
      if (Number.isNaN(dt.getTime())) throw new Error("Invalid pickup date/time.");
      if (dt.getTime() <= Date.now()) throw new Error("Pickup date/time must be in the future.");
      return apiPost<{ id: number; orderNumber: string }>("/checkout/pickup/", {
        productId: product.id,
        quantity: qty,
        fullName: pickupFullName.trim(),
        email: pickupEmail.trim(),
        phone: pickupPhone.trim(),
        pickupLocationId,
        pickupDateTime: dt.toISOString(),
        paymentMethod: "cod",
        combinationKey:
          selectedVariant.trim() && (variantCombos?.length || legacyVariantKeys.length) ? selectedVariant : "",
        usePoints: Math.max(0, pickupUsePoints),
      });
    },
    onSuccess: (res) => {
      toast.success(`Pickup order created: ${res.orderNumber}`);
      setPickupModalOpen(false);
      qc.invalidateQueries({ queryKey: ["account", "orders"] });
      qc.invalidateQueries({ queryKey: ["auth", "me"] });
      navigate(`/account/orders/${res.id}`);
    },
    onError: (e: Error) => toast.error(e.message || "Could not create pickup order"),
  });

  const variantCombos = useMemo(
    () => getStorefrontVariantCombinations(product?.variantsData, product?.hasVariations),
    [product?.variantsData, product?.hasVariations],
  );

  const legacyVariantKeys = useMemo(() => {
    if (variantCombos?.length || !product?.hasVariations || !product?.variantsData) return [];
    const vd = product.variantsData;
    return Object.keys(vd).filter(
      k => !["version", "isProductVariant", "attributeOrder", "attributes", "combinations"].includes(k),
    );
  }, [variantCombos, product?.hasVariations, product?.variantsData]);

  const prebookAdvanceDueTotal = useMemo(() => {
    if (!product?.prebookAdvanceAmount) return 0;
    return numPrice(product.prebookAdvanceAmount) * qty;
  }, [product?.prebookAdvanceAmount, qty]);

  const prebookCreate = useMutation({
    mutationFn: () => {
      if (!product) throw new Error("Product is not loaded.");
      if (!prebookProofFile) throw new Error("Please upload a payment screenshot.");
      const fd = new FormData();
      fd.append("productId", String(product.id));
      fd.append("quantity", String(qty));
      fd.append("notes", prebookNotes.trim().slice(0, 2000));
      fd.append("paymentMethod", prebookWallet);
      fd.append("paymentProof", prebookProofFile);
      return apiPostForm("/account/prebookings/create/", fd);
    },
    onSuccess: () => {
      toast.success("Pre-booking submitted with payment proof");
      qc.invalidateQueries({ queryKey: ["account", "prebookings"] });
      setPrebookModalOpen(false);
      setPrebookProofFile(null);
      setPrebookNotes("");
    },
    onError: (e: Error) => toast.error(e.message || "Could not submit pre-booking"),
  });

  const openPrebookModal = () => {
    if (!isAuthenticated()) {
      navigate("/login", { state: { from: { pathname: `/product/${slug}` } } });
      return;
    }
    setPrebookModalOpen(true);
  };

  const submitPrebookFromModal = () => {
    if (!prebookProofFile) {
      toast.error("Please upload a payment screenshot.");
      return;
    }
    prebookCreate.mutate();
  };

  const submitProductReview = useMutation({
    mutationFn: () =>
      apiPost(`/account/products/${product!.id}/reviews/create/`, {
        rating: reviewRating,
        review: reviewText.trim(),
      }),
    onSuccess: () => {
      toast.success("Thanks! Your review was submitted and will appear after staff approve it.");
      setReviewText("");
      setReviewRating(5);
      qc.invalidateQueries({ queryKey: ["account", "product-review-eligibility", product?.id] });
      qc.invalidateQueries({ queryKey: ["product-reviews", slug] });
      qc.invalidateQueries({ queryKey: ["product", slug] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not submit review"),
  });

  const emiCreate = useMutation({
    mutationFn: () =>
      apiPost("/account/emi/create/", {
        productId: product!.id,
        tenureMonths: emiTenure,
        downpayment: emiDown,
        combinationKey:
          selectedVariant.trim() && (variantCombos?.length || legacyVariantKeys.length) ? selectedVariant : "",
        customerName: emiName.trim(),
        customerPhone: emiPhone.trim(),
        customerAddress: emiAddress.trim(),
        nid: emiNid.trim(),
      }),
    onSuccess: () => {
      toast.success("EMI application submitted");
      qc.invalidateQueries({ queryKey: ["account", "emi"] });
      navigate("/account/emi");
    },
    onError: (e: Error) => toast.error(e.message || "Could not submit EMI application"),
  });

  const variantOptionKeys = variantCombos?.length ? variantCombos.map(c => c.key) : legacyVariantKeys;

  const legacyKeysSig = useMemo(
    () => (legacyVariantKeys.length ? JSON.stringify(legacyVariantKeys) : ""),
    [legacyVariantKeys],
  );
  const variantComboKeysSig = useMemo(
    () => (variantCombos?.length ? JSON.stringify(variantCombos.map(c => c.key)) : ""),
    [variantCombos],
  );

  useEffect(() => {
    if (!product) return;
    if (variantComboKeysSig) {
      const keys = JSON.parse(variantComboKeysSig) as string[];
      setSelectedVariant(keys[0] ?? "");
    } else if (legacyKeysSig) {
      const keys = JSON.parse(legacyKeysSig) as string[];
      setSelectedVariant(keys[0] ?? "");
    } else {
      setSelectedVariant("");
    }
    setQty(1);
  }, [product?.id, variantComboKeysSig, legacyKeysSig]);

  const selectedCombo = useMemo(
    () => variantCombos?.find(c => c.key === selectedVariant) ?? variantCombos?.[0],
    [variantCombos, selectedVariant],
  );

  const flashOn = Boolean(product?.flashDealActive);

  const displayFinal = useMemo(() => {
    if (variantCombos && selectedCombo) {
      if (flashOn) {
        return applyFlashDiscountNum(
          selectedCombo.price,
          String(product?.flashDiscountType ?? "flat"),
          numPrice(product?.flashDiscountValue ?? 0),
        );
      }
      return combinationFinalPriceNum(selectedCombo.price, selectedCombo.discount, selectedCombo.discountType);
    }
    return numPrice(product?.finalPrice ?? 0);
  }, [
    variantCombos,
    selectedCombo,
    product?.finalPrice,
    flashOn,
    product?.flashDiscountType,
    product?.flashDiscountValue,
  ]);

  const priceNum = useMemo(() => {
    if (variantCombos && selectedCombo) return selectedCombo.price;
    return numPrice(product?.price ?? 0);
  }, [variantCombos, selectedCombo, product?.price]);

  const discNum = useMemo(() => {
    if (flashOn) return numPrice(product?.flashDiscountValue ?? 0);
    if (variantCombos && selectedCombo) return selectedCombo.discount;
    return numPrice(product?.discount ?? 0);
  }, [flashOn, variantCombos, selectedCombo, product?.flashDiscountValue, product?.discount]);

  const hasDiscount = discNum > 0 || (displayFinal < priceNum && priceNum > 0);
  const displayStock = variantCombos && selectedCombo ? selectedCombo.stock : (product?.stock ?? 0);
  const wa = (settings?.whatsappShareNumber || "").replace(/\D/g, "");

  const emiGloballyOn = settings?.emiEnable === true || settings?.emiEnable === "true";
  const showEmiTab = Boolean(product?.emiEligible && emiGloballyOn);
  const freeShippingAbove = useMemo(() => {
    const raw = settings?.freeShippingAbove;
    if (raw == null || String(raw).trim() === "") return 20000;
    const n = numPrice(String(raw));
    return Number.isFinite(n) ? n : 20000;
  }, [settings?.freeShippingAbove]);
  const freeShippingAboveLabel = useMemo(() => formatPrice(freeShippingAbove), [freeShippingAbove]);
  const emiMinDownPct = numPrice(product?.emiDownpaymentPercentage ?? 0);
  const emiMinDownAmount = useMemo(() => {
    if (emiMinDownPct <= 0) return 0;
    return Number(((displayFinal * emiMinDownPct) / 100).toFixed(2));
  }, [displayFinal, emiMinDownPct]);
  const tenureOptions = useMemo(() => {
    const raw = settings?.emiTenureOptions;
    if (Array.isArray(raw) && raw.length) return raw.map(n => Number(n)).filter(n => n > 0);
    return [3, 6, 9, 12];
  }, [settings?.emiTenureOptions]);

  const emiEstimate = useMemo(() => {
    const ratePct = numPrice(settings?.emiInterestRate ?? 0);
    const rate = ratePct / 100;
    const down = numPrice(emiDown || 0);
    const principal = displayFinal - down;
    if (principal <= 0 || emiTenure < 1)
      return { monthly: 0, interest: 0, total: 0, principal: 0 } as const;
    const interest = principal * rate * (emiTenure / 12);
    const total = principal + interest;
    return { monthly: total / emiTenure, interest, total, principal } as const;
  }, [displayFinal, emiDown, emiTenure, settings?.emiInterestRate]);

  useEffect(() => {
    if (!me) return;
    const n = [me.firstName, me.lastName].filter(Boolean).join(" ").trim();
    if (n) setEmiName(prev => (prev.trim() ? prev : n));
    if (me.phone) setEmiPhone(prev => (prev.trim() ? prev : me.phone!));
    if (n) setInquiryName(prev => (prev.trim() ? prev : n));
    if (me.email) setInquiryEmail(prev => (prev.trim() ? prev : me.email!));
    if (me.phone) setInquiryPhone(prev => (prev.trim() ? prev : me.phone!));
  }, [me]);
  useEffect(() => {
    if (!me) return;
    const name = [me.firstName, me.lastName].filter(Boolean).join(" ").trim();
    if (name) setPickupFullName(prev => (prev.trim() ? prev : name));
    if (me.email) setPickupEmail(prev => (prev.trim() ? prev : me.email!));
    if (me.phone) setPickupPhone(prev => (prev.trim() ? prev : me.phone!));
  }, [me]);

  useEffect(() => {
    if (tenureOptions.length && !tenureOptions.includes(emiTenure)) {
      setEmiTenure(tenureOptions[0]);
    }
  }, [tenureOptions, emiTenure]);

  const isPrebookPreLaunch = Boolean(product?.prebookAdvance && product?.isLaunch === false);
  const showPrebookTab = Boolean(product?.prebookAdvance && !isPrebookPreLaunch);

  useEffect(() => {
    if (!product) return;
    if (selectedTab === "emi" && !showEmiTab) setSelectedTab("description");
    if (selectedTab === "prebook" && !showPrebookTab) setSelectedTab("description");
  }, [selectedTab, showEmiTab, showPrebookTab, product?.id]);

  useEffect(() => {
    setReviewText("");
    setReviewRating(5);
    setInquiryQuestion("");
  }, [product?.id]);

  useEffect(() => {
    const key = product?.id ? String(product.id) : "";
    if (!key || !reviewEligibility?.canWriteReview) return;
    if (autoOpenedReviewsTabKey.current === key) return;
    autoOpenedReviewsTabKey.current = key;
    setSelectedTab("reviews");
  }, [product?.id, reviewEligibility?.canWriteReview]);

  const productImages = useMemo(() => {
    if (!product) return [""];
    const imgs = product.images ?? [];
    const urls = imgs.map(i => i.url || "").filter(Boolean);
    if (!urls.length) return [""];
    if (!variantCombos?.length || !selectedVariant) return urls;
    const idx = imgs.findIndex(i => (i.variation || "") === selectedVariant && i.url);
    if (idx < 0) return urls;
    const primaryUrl = String(imgs[idx].url);
    const others = urls.filter(u => u !== primaryUrl);
    return [primaryUrl, ...others];
  }, [product, variantCombos, selectedVariant]);
  const gallerySlides = useMemo(
    () => productImages.filter(Boolean).map(src => ({ src })),
    [productImages],
  );

  const productMeta = useMemo(() => {
    if (!product) return null;
    const fallbackText = (product.shortDescription || product.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const productPath = `/product/${product.slug}`;
    const toAbsolute = (u: string) => {
      const t = (u || "").trim();
      if (!t) return "";
      if (/^https?:\/\//i.test(t)) return t;
      return buildCanonicalUrl(t.startsWith("/") ? t : `/${t}`);
    };
    const productUrlAbs = buildCanonicalUrl(productPath);
    const galleryAbs = productImages.map(toAbsolute).filter(Boolean);
    const productImage = galleryAbs[0] || undefined;
    return {
      title: (product.metaTitle || "").trim() || product.name,
      description: ((product.metaDescription || "").trim() || fallbackText).slice(0, 180) || "View product details, pricing, and offers.",
      ogType: "product" as const,
      ogImage: productImage,
      twitterImage: productImage,
      canonicalUrl: productPath,
      jsonLd: [
        {
          "@type": "Product",
          name: product.name,
          description: ((product.metaDescription || "").trim() || fallbackText).slice(0, 5000),
          image: galleryAbs.length ? galleryAbs : undefined,
          sku: product.sku,
          brand: product.brand?.name ? { "@type": "Brand", name: product.brand.name } : undefined,
          aggregateRating:
            product.reviewCount > 0
              ? {
                  "@type": "AggregateRating",
                  ratingValue: Number(product.rating || 0).toFixed(2),
                  reviewCount: product.reviewCount,
                }
              : undefined,
          offers: {
            "@type": "Offer",
            priceCurrency: "NPR",
            price: Number(displayFinal || 0).toFixed(2),
            availability:
              displayStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url: productUrlAbs,
            itemCondition: "https://schema.org/NewCondition",
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: buildCanonicalUrl("/") },
            ...(product.category
              ? [
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: product.category.name,
                    item: buildCanonicalUrl(`/category/${product.category.slug}`),
                  },
                ]
              : []),
            {
              "@type": "ListItem",
              position: product.category ? 3 : 2,
              name: product.name,
              item: productUrlAbs,
            },
          ],
        },
      ],
    };
  }, [product, productImages, displayFinal, displayStock]);

  usePageMeta(productMeta);

  useEffect(() => {
    setCurrentImage(0);
  }, [selectedVariant, productImages.join("|")]);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setHoverZoomCapable(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!product) return;
    addRecentlyViewedProduct({
      id: product.id,
      name: product.name,
      slug: product.slug,
      price: product.price,
      discount: product.discount,
      discountType: product.discountType,
      finalPrice: product.finalPrice,
      flashDealActive: product.flashDealActive,
      flashDiscountType: product.flashDiscountType,
      flashDiscountValue: product.flashDiscountValue,
      image: product.images?.[0]?.url || "/placeholder.svg",
      rating: product.rating,
      reviewCount: product.reviewCount,
      stock: product.stock,
      isFeatured: false,
      isLaunch: Boolean(product.isLaunch),
      emiEligible: product.emiEligible,
      brandId: product.brandId,
      categoryId: product.category?.id ?? null,
      brand: product.brand ?? null,
      hasVariations: product.hasVariations,
      freeProduct: product.freeProduct ?? null,
    });
  }, [product]);

  useEffect(() => {
    const el = thumbBtnRefs.current[currentImage];
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [currentImage]);

  if (isLoading || !product) {
    return (
      <WebsiteLayout>
        <div className="max-w-[1280px] mx-auto px-4 py-16 text-center">
          {error ? <p style={{ color: colors.error }}>{(error as Error).message}</p> : <p style={{ color: colors.textMuted }}>Loading…</p>}
        </div>
      </WebsiteLayout>
    );
  }

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-4">
        <div className="flex items-center gap-1 text-xs mb-4" style={{ color: colors.textMuted }}>
          <Link to="/" className="transition-colors hover:text-pink-500" style={{ color: colors.primary }}>Home</Link> <ChevronRight size={12} />
          {product.category && <><Link to={`/category/${product.category.slug}`} style={{ color: colors.primary }}>{product.category.name}</Link> <ChevronRight size={12} /></>}
          <span style={{ color: colors.textPrimary }}>{product.name}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
          <div>
            <div
              className={`aspect-square rounded-2xl overflow-hidden mb-3 shadow-premium relative touch-pan-y select-none ${hoverZoomCapable ? "md:cursor-zoom-in" : ""}`}
              style={{ backgroundColor: colors.white }}
              onClick={() => {
                if (gallerySlides.length > 0) setGalleryOpen(true);
              }}
              onTouchStart={e => {
                if (productImages.filter(Boolean).length < 2) return;
                galleryTouchStartX.current = e.touches[0].clientX;
              }}
              onTouchEnd={e => {
                const start = galleryTouchStartX.current;
                galleryTouchStartX.current = null;
                const n = productImages.filter(Boolean).length;
                if (start == null || n < 2) return;
                const end = e.changedTouches[0].clientX;
                const dx = start - end;
                if (Math.abs(dx) < 48) return;
                setCurrentImage(prev => {
                  if (dx > 0) return Math.min(n - 1, prev + 1);
                  return Math.max(0, prev - 1);
                });
              }}
              onMouseMove={e => {
                if (!hoverZoomCapable) return;
                const el = e.currentTarget;
                const r = el.getBoundingClientRect();
                const x = ((e.clientX - r.left) / r.width) * 100;
                const y = ((e.clientY - r.top) / r.height) * 100;
                setImageZoomOriginPct({ x, y });
              }}
              onMouseEnter={() => hoverZoomCapable && setImageZoomActive(true)}
              onMouseLeave={() => {
                setImageZoomActive(false);
              }}
            >
              <img
                src={productImages[currentImage] || "/placeholder.svg"}
                alt={product.name}
                draggable={false}
                className="w-full h-full object-contain p-6 md:p-8 pointer-events-none transition-transform duration-100 ease-out"
                style={{
                  transform: hoverZoomCapable && imageZoomActive ? "scale(2)" : "scale(1)",
                  transformOrigin: `${imageZoomOriginPct.x}% ${imageZoomOriginPct.y}%`,
                }}
                loading="lazy"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto scrollbar-hidden">
              {productImages.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  ref={el => {
                    thumbBtnRefs.current[i] = el;
                  }}
                  className="w-[72px] h-[72px] flex-shrink-0 rounded-xl overflow-hidden"
                  style={{ border: i === currentImage ? `2px solid ${colors.primary}` : `1px solid ${colors.border}` }}
                  onClick={() => setCurrentImage(i)}
                >
                  <img src={img} alt="" className="w-full h-full object-contain p-2" loading="lazy" />
                </button>
              ))}
            </div>
          </div>

          <div>
            {product.brand && product.brand.image && (
              <div className="flex items-center gap-2 mb-2">
                <img src={product.brand.image} alt={product.brand.name} className="w-5 h-5 rounded object-contain" loading="lazy" />
                <span className="text-xs font-medium" style={{ color: colors.textMuted }}>{product.brand.name}</span>
              </div>
            )}
            <h1 className="text-xl md:text-2xl font-bold mb-3" style={{ color: colors.textPrimary }}>{product.name}</h1>

            <div className="flex items-center gap-2 mb-4">
              <div className="flex">
                {[1, 2, 3, 4, 5].map(s => <Star key={s} size={16} fill={s <= Math.round(product.rating) ? colors.accent : "none"} color={s <= Math.round(product.rating) ? colors.accent : colors.gray300} />)}
              </div>
              <span className="text-sm" style={{ color: colors.textSecondary }}>{product.rating} · {product.reviewCount} reviews</span>
              <span className="text-sm font-medium px-2 py-0.5 rounded-lg" style={{ backgroundColor: displayStock > 0 ? colors.successLight : colors.gray200, color: displayStock > 0 ? colors.success : colors.textMuted }}>
                {displayStock > 0 ? "In Stock" : "Out of Stock"}
              </span>
            </div>

            <div className="flex items-baseline gap-3 mb-5 p-4 rounded-2xl" style={{ backgroundColor: colors.gray50 }}>
              <span className="text-3xl font-bold" style={{ color: colors.textPrimary }}>{formatPrice(displayFinal)}</span>
              {hasDiscount && (
                <>
                  <span className="text-base line-through" style={{ color: colors.textMuted }}>{formatPrice(priceNum)}</span>
                  <span className="px-2.5 py-1 rounded-xl text-xs font-bold uppercase tracking-wide" style={{ backgroundColor: colors.primary, color: colors.white }}>
                    Offer
                  </span>
                </>
              )}
            </div>

            {product.freeProduct && (
              <Link
                to={`/product/${product.freeProduct.slug}`}
                className="flex gap-4 mb-5 p-4 rounded-2xl transition-shadow hover:shadow-md"
                style={{ backgroundColor: colors.accentLight, border: `1px solid ${colors.border}` }}
              >
                <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center" style={{ backgroundColor: colors.white, border: `1px solid ${colors.border}` }}>
                  {product.freeProduct.image ? (
                    <img src={product.freeProduct.image} alt="" className="w-full h-full object-contain p-1.5" loading="lazy" />
                  ) : (
                    <Gift size={24} style={{ color: colors.accent }} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: colors.accent }}>Free gift</p>
                  <p className="text-sm font-semibold leading-snug mb-1" style={{ color: colors.textPrimary }}>{product.freeProduct.name}</p>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>Included with qualifying purchase · View gift</p>
                </div>
                <ChevronRight className="flex-shrink-0 mt-1" size={18} style={{ color: colors.textMuted }} />
              </Link>
            )}

            <div
              className="storefront-rich-html prose prose-slate prose-sm max-w-none mb-5 leading-relaxed overflow-x-auto prose-img:rounded-lg"
              style={{ color: colors.textSecondary }}
              dangerouslySetInnerHTML={{ __html: htmlWithLazyImages(richTextOrPlainToHtml(product.shortDescription || "")) }}
            />

            {variantOptionKeys.length > 0 && (
              <div className="mb-5">
                <p className="text-sm font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Options</p>
                <div className="flex gap-2 flex-wrap">
                  {variantOptionKeys.map(c => (
                    <button key={c} type="button" className="px-5 py-2 rounded-xl text-sm font-medium min-h-[44px]" style={{ backgroundColor: selectedVariant === c ? colors.primary : colors.white, color: selectedVariant === c ? colors.white : colors.textPrimary, border: `1.5px solid ${selectedVariant === c ? colors.primary : colors.border}` }} onClick={() => setSelectedVariant(c)}>{c}</button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-5">
              <p className="text-sm font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Quantity</p>
              <div className="inline-flex items-center rounded-xl" style={{ border: `1px solid ${colors.border}` }}>
                <button type="button" className="w-11 h-11 flex items-center justify-center rounded-l-xl min-h-[44px]" onClick={() => setQty(Math.max(1, qty - 1))}><Minus size={16} /></button>
                <span className="w-14 text-center text-sm font-semibold">{qty}</span>
                <button type="button" className="w-11 h-11 flex items-center justify-center rounded-r-xl min-h-[44px]" onClick={() => setQty(qty + 1)}><Plus size={16} /></button>
              </div>
            </div>

            <div className="hidden md:flex gap-3 mb-6">
              {isPrebookPreLaunch ? (
                <>
                  <button
                    type="button"
                    disabled={prebookCreate.isPending}
                    className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                    style={{ backgroundColor: colors.primary, color: colors.white }}
                    onClick={() => openPrebookModal()}
                  >
                    <CalendarClock size={18} /> {isAuthenticated() ? (prebookCreate.isPending ? "Sending…" : "Pre-book") : "Pre-book"}
                  </button>
                  {!isAuthenticated() && (
                    <button
                      type="button"
                      className="flex-1 h-12 rounded-xl text-sm font-semibold"
                      style={{ border: `2px solid ${colors.primary}`, color: colors.primary }}
                      onClick={() => navigate("/login", { state: { from: { pathname: `/product/${slug}` } } })}
                    >
                      Sign in
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={displayStock < 1 || addCart.isPending}
                    className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                    style={{ backgroundColor: colors.primary, color: colors.white }}
                    onClick={() => addCart.mutate()}
                  >
                    <ShoppingBag size={18} /> Add to Cart
                  </button>
                  <button type="button" className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2" style={{ border: `2px solid ${colors.primary}`, color: colors.primary }} onClick={() => { addCart.mutate(); navigate("/cart"); }}>
                    Buy Now
                  </button>
                  <button
                    type="button"
                    className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                    style={{ border: `2px solid ${colors.secondary}`, color: colors.secondary }}
                    onClick={() => {
                      if (!isAuthenticated()) {
                        navigate("/login", { state: { from: { pathname: `/product/${slug}` } } });
                        return;
                      }
                      setPickupModalOpen(true);
                    }}
                  >
                    <Store size={18} /> Pickup Order
                  </button>
                </>
              )}
            </div>

            {isPrebookPreLaunch && (
              <div className="max-w-lg space-y-3 mb-6 p-4 rounded-2xl" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                <p className="text-sm" style={{ color: colors.textSecondary }}>
                  Advance for this listing: <strong>{formatPrice(numPrice(product.prebookAdvanceAmount))}</strong>. Quantity above applies to your request.
                </p>
                <Link to="/account/prebookings" className="text-sm font-medium inline-block" style={{ color: colors.primary }}>
                  View my pre-bookings →
                </Link>
              </div>
            )}

            <div className="mb-6 space-y-4">
              <div
                className={`flex flex-wrap items-center gap-4 min-h-[44px] ${wa ? "justify-between" : "justify-start"}`}
              >
                <button
                  type="button"
                  className="flex items-center gap-1.5 text-sm min-h-[44px]"
                  style={{ color: colors.textSecondary }}
                  onClick={() => {
                    if (isAuthenticated()) addWishlist.mutate();
                    else navigate("/login");
                  }}
                >
                  <Heart size={16} strokeWidth={1.5} /> Wishlist
                </button>
                {wa ? (
                  <a
                    href={`https://wa.me/${wa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-sm min-h-[44px]"
                    style={{ color: "#25D366" }}
                  >
                    <MessageCircle size={16} strokeWidth={1.5} /> WhatsApp
                  </a>
                ) : null}
              </div>
              <ProductSocialShare slug={product.slug} productName={product.name} />
            </div>

            <PreferredGoogleSourceCard />

            {product.prebookAdvance && (
              <div className="mb-4 space-y-2">
                <p className="text-xs rounded-xl px-3 py-2 flex items-start gap-2" style={{ backgroundColor: colors.successLight, color: colors.textSecondary }}>
                  <CalendarClock size={14} className="flex-shrink-0 mt-0.5" style={{ color: colors.success }} />
                  <span>
                    <strong>Pre-book</strong> — store advance from {formatPrice(numPrice(product.prebookAdvanceAmount))}.
                    {isPrebookPreLaunch
                      ? " Use the Pre-book button to pay the advance and submit your request."
                      : " Open the Pre-book tab to pay the advance and submit (signed-in customers)."}
                  </span>
                </p>
              </div>
            )}

            <div className="space-y-2.5 p-4 rounded-2xl" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
              <p className="flex items-center gap-2.5 text-sm" style={{ color: colors.textPrimary }}><Truck size={16} strokeWidth={1.5} style={{ color: colors.primary }} /> Free Delivery above {freeShippingAboveLabel}</p>
              <p className="flex items-center gap-2.5 text-sm" style={{ color: colors.textPrimary }}><Shield size={16} strokeWidth={1.5} style={{ color: colors.primary }} /> Genuine products</p>
              {product.isGuaranteed && (
                <p className="flex items-center gap-2.5 text-sm" style={{ color: colors.textPrimary }}>
                  <Shield size={16} strokeWidth={1.5} style={{ color: colors.primary }} />
                  Warranty/Guarantee: {product.guaranteeText?.trim() || "Available"}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-10 md:mt-12">
          <div className="flex gap-1 overflow-x-auto border-b scrollbar-hidden" style={{ borderColor: colors.border }}>
            {(
              [
                { id: "description", label: "Description" },
                { id: "reviews", label: `Reviews (${reviews.length})` },
                { id: "qa", label: `Q&A (${inquiries.length})` },
                ...(showPrebookTab ? [{ id: "prebook", label: "Pre-book" } as const] : []),
                ...(showEmiTab ? [{ id: "emi", label: "EMI" } as const] : []),
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                className="px-5 py-3.5 text-sm font-medium min-h-[48px] rounded-t-xl whitespace-nowrap"
                style={{
                  color: selectedTab === tab.id ? colors.primary : colors.textSecondary,
                  borderBottom: selectedTab === tab.id ? `2px solid ${colors.primary}` : "none",
                  backgroundColor: selectedTab === tab.id ? colors.primaryLight : "transparent",
                }}
                onClick={() => setSelectedTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="py-6">
            {selectedTab === "description" && (
              <div
                className="storefront-rich-html prose prose-slate prose-sm max-w-none leading-relaxed overflow-x-auto prose-img:rounded-lg"
                style={{ color: colors.textSecondary }}
                dangerouslySetInnerHTML={{ __html: htmlWithLazyImages(richTextOrPlainToHtml(product.description || "")) }}
              />
            )}
            {selectedTab === "emi" && showEmiTab && (
              <div className="max-w-xl space-y-4">
                <p className="text-sm" style={{ color: colors.textSecondary }}>
                  Financed amount uses this configuration&apos;s price ({formatPrice(displayFinal)}). Minimum order value for EMI:{" "}
                  {formatPrice(numPrice(settings?.emiMinimumAmount ?? 0))}. Annual-style interest factor in estimate: {numPrice(settings?.emiInterestRate ?? 0)}% (see{" "}
                  <Link to={`/account/emi?productId=${product.id}`} className="font-semibold" style={{ color: colors.primary }}>
                    my EMI applications
                  </Link>
                  ).
                </p>
                {numPrice(settings?.emiProcessingFee ?? 0) > 0 && (
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    Processing fee (informational): {formatPrice(numPrice(settings?.emiProcessingFee ?? 0))}
                  </p>
                )}
                {emiMinDownAmount > 0 && (
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                    Minimum down payment for this product: {formatPrice(emiMinDownAmount)} ({emiMinDownPct}% of{" "}
                    {formatPrice(displayFinal)}).
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>Tenure (months)</label>
                    <select
                      className="w-full h-11 px-3 rounded-xl text-sm"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={emiTenure}
                      onChange={e => setEmiTenure(Number(e.target.value))}
                    >
                      {tenureOptions.map(m => (
                        <option key={m} value={m}>
                          {m} months
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>Down payment</label>
                    <input
                      type="text"
                      className="w-full h-11 px-3 rounded-xl text-sm"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={emiDown}
                      onChange={e => setEmiDown(e.target.value)}
                      placeholder={emiMinDownAmount > 0 ? `e.g. ${formatPrice(emiMinDownAmount)}` : "0"}
                    />
                  </div>
                </div>
                <div className="rounded-2xl p-4 space-y-2 text-sm" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                  <div className="flex justify-between"><span style={{ color: colors.textMuted }}>Principal after down</span><span>{formatPrice(emiEstimate.principal)}</span></div>
                  <div className="flex justify-between"><span style={{ color: colors.textMuted }}>Est. interest</span><span>{formatPrice(emiEstimate.interest)}</span></div>
                  <div className="flex justify-between font-semibold"><span style={{ color: colors.textPrimary }}>Est. monthly EMI</span><span style={{ color: colors.primary }}>{formatPrice(emiEstimate.monthly)}</span></div>
                </div>
                <div className="space-y-2">
                  <input type="text" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Full name" value={emiName} onChange={e => setEmiName(e.target.value)} />
                  <input type="text" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Phone" value={emiPhone} onChange={e => setEmiPhone(e.target.value)} />
                  <textarea className="w-full min-h-[72px] px-3 py-2 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Address" value={emiAddress} onChange={e => setEmiAddress(e.target.value)} />
                  <input type="text" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="NID / ID reference" value={emiNid} onChange={e => setEmiNid(e.target.value)} />
                </div>
                <button
                  type="button"
                  disabled={!isAuthenticated() || emiCreate.isPending}
                  className="h-12 px-6 rounded-xl text-sm font-semibold"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                  onClick={() => {
                    if (!isAuthenticated()) {
                      navigate("/login", { state: { from: { pathname: `/product/${slug}` } } });
                      return;
                    }
                    const downNum = numPrice(emiDown || 0);
                    if (emiMinDownAmount > 0 && downNum + 1e-9 < emiMinDownAmount) {
                      toast.error(
                        `Down payment must be at least ${formatPrice(emiMinDownAmount)} for this product (${emiMinDownPct}% of ${formatPrice(displayFinal)}).`,
                      );
                      return;
                    }
                    emiCreate.mutate();
                  }}
                >
                  {isAuthenticated() ? (emiCreate.isPending ? "Submitting…" : "Submit EMI application") : "Sign in to apply"}
                </button>
              </div>
            )}
            {selectedTab === "prebook" && showPrebookTab && (
              <div className="max-w-lg space-y-4">
                <p className="text-sm" style={{ color: colors.textSecondary }}>
                  Advance for this listing: <strong>{formatPrice(numPrice(product.prebookAdvanceAmount))}</strong>. Quantity above applies. You will upload a payment screenshot in the next step.
                </p>
                <button
                  type="button"
                  disabled={!isAuthenticated() || prebookCreate.isPending}
                  className="h-12 px-6 rounded-xl text-sm font-semibold"
                  style={{ backgroundColor: colors.secondary, color: colors.white }}
                  onClick={() => openPrebookModal()}
                >
                  {isAuthenticated() ? (prebookCreate.isPending ? "Sending…" : "Submit pre-booking") : "Sign in to pre-book"}
                </button>
                <Link to="/account/prebookings" className="text-sm font-medium block" style={{ color: colors.primary }}>
                  View my pre-bookings →
                </Link>
              </div>
            )}
            {selectedTab === "reviews" && (
              <div>
                {isAuthenticated() && reviewEligibility?.canWriteReview && (
                  <div
                    className="mb-6 p-5 rounded-2xl space-y-4"
                    style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
                  >
                    <div>
                      <p className="text-sm font-bold mb-1" style={{ color: colors.textPrimary }}>
                        Write a review
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: colors.textSecondary }}>
                        You have a completed, paid order for this product. Share your experience — your review will be
                        public only after an administrator approves it.
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold mb-2" style={{ color: colors.textPrimary }}>
                        Rating
                      </p>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map(s => (
                          <button
                            key={s}
                            type="button"
                            className="p-1 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                            aria-label={`${s} stars`}
                            onClick={() => setReviewRating(s)}
                          >
                            <Star size={22} fill={s <= reviewRating ? colors.accent : "none"} color={s <= reviewRating ? colors.accent : colors.gray300} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                        Your review
                      </label>
                      <textarea
                        className="w-full min-h-[100px] px-3 py-2 rounded-xl text-sm"
                        style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                        placeholder="What did you think of this product?"
                        value={reviewText}
                        onChange={e => setReviewText(e.target.value)}
                        maxLength={5000}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={submitProductReview.isPending || !reviewText.trim()}
                      className="h-11 px-6 rounded-xl text-sm font-semibold disabled:opacity-50"
                      style={{ backgroundColor: colors.primary, color: colors.white }}
                      onClick={() => submitProductReview.mutate()}
                    >
                      {submitProductReview.isPending ? "Submitting…" : "Submit review"}
                    </button>
                  </div>
                )}
                {isAuthenticated() && reviewEligibility?.pendingApproval && (
                  <div
                    className="mb-6 p-4 rounded-2xl text-sm"
                    style={{ backgroundColor: colors.warningLight, border: `1px solid ${colors.border}`, color: colors.textSecondary }}
                  >
                    <strong style={{ color: colors.textPrimary }}>Review pending approval.</strong> You submitted a
                    review for this product; it will appear here after staff approve it.
                  </div>
                )}
                {isAuthenticated() &&
                  reviewEligibility &&
                  !reviewEligibility.purchasedDeliveredPaid &&
                  !reviewEligibility.pendingApproval &&
                  !reviewEligibility.hasApprovedReview && (
                    <p className="text-sm mb-6" style={{ color: colors.textMuted }}>
                      Reviews can be submitted after you receive this item on a completed order with payment marked
                      paid.
                    </p>
                  )}
                {reviews.length === 0 && !reviewEligibility?.canWriteReview && (
                  <p className="text-sm mb-4" style={{ color: colors.textMuted }}>
                    No published reviews yet.
                  </p>
                )}
                {reviews.map(r => (
                  <div key={r.id} className="py-4 px-4 mb-3 rounded-2xl" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>{r.customerName[0]}</div>
                      <span className="text-sm font-semibold" style={{ color: colors.textPrimary }}>{r.customerName}</span>
                      {r.verifiedBuyer && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                          style={{ backgroundColor: colors.successLight, color: colors.success, border: `1px solid ${colors.success}` }}
                          title="This reviewer purchased the product"
                        >
                          <BadgeCheck size={12} />
                          Verified Buyer
                        </span>
                      )}
                      <div className="flex items-center gap-0.5" aria-hidden>
                        {[1, 2, 3, 4, 5].map(s => (
                          <Star key={s} size={14} fill={s <= r.rating ? colors.accent : "none"} color={s <= r.rating ? colors.accent : colors.gray300} />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm" style={{ color: colors.textSecondary }}>{r.review}</p>
                    <p className="text-xs mt-2" style={{ color: colors.textMuted }}>{r.createdAt}</p>
                  </div>
                ))}
              </div>
            )}
            {selectedTab === "qa" && (
              <div>
                <div
                  className="mb-6 p-5 rounded-2xl space-y-4"
                  style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
                >
                  <div>
                    <p className="text-sm font-bold mb-1 flex items-center gap-2" style={{ color: colors.textPrimary }}>
                      <HelpCircle size={16} /> Ask a question
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: colors.textSecondary }}>
                      Have a question about this product? Send your inquiry and our team will reply by email. Approved
                      questions and answers may be shown publicly to help other shoppers.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                        Your name
                      </label>
                      <input
                        type="text"
                        className="w-full h-11 px-3 rounded-xl text-sm"
                        style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                        placeholder="Full name"
                        value={inquiryName}
                        onChange={e => setInquiryName(e.target.value)}
                        maxLength={120}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                        Email
                      </label>
                      <input
                        type="email"
                        className="w-full h-11 px-3 rounded-xl text-sm"
                        style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                        placeholder="you@example.com"
                        value={inquiryEmail}
                        onChange={e => setInquiryEmail(e.target.value)}
                        maxLength={254}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                      Phone (optional)
                    </label>
                    <input
                      type="tel"
                      className="w-full h-11 px-3 rounded-xl text-sm"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                      placeholder="98XXXXXXXX"
                      value={inquiryPhone}
                      onChange={e => setInquiryPhone(e.target.value)}
                      maxLength={30}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                      Your question
                    </label>
                    <textarea
                      className="w-full min-h-[110px] px-3 py-2 rounded-xl text-sm"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                      placeholder="What would you like to know about this product?"
                      value={inquiryQuestion}
                      onChange={e => setInquiryQuestion(e.target.value)}
                      maxLength={4000}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      submitInquiry.isPending ||
                      !inquiryName.trim() ||
                      !inquiryEmail.trim() ||
                      !inquiryQuestion.trim()
                    }
                    className="h-11 px-6 rounded-xl text-sm font-semibold disabled:opacity-50"
                    style={{ backgroundColor: colors.primary, color: colors.white }}
                    onClick={() => submitInquiry.mutate()}
                  >
                    {submitInquiry.isPending ? "Sending…" : "Send question"}
                  </button>
                </div>
                {inquiries.length === 0 ? (
                  <p className="text-sm" style={{ color: colors.textMuted }}>
                    No public questions yet. Be the first to ask!
                  </p>
                ) : (
                  <div className="space-y-3">
                    {inquiries.map(q => (
                      <div
                        key={q.id}
                        className="py-4 px-4 rounded-2xl"
                        style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
                      >
                        <div className="flex items-start gap-3 mb-2">
                          <div
                            className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold flex-shrink-0"
                            style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
                          >
                            Q
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className="text-xs font-semibold mb-0.5"
                              style={{ color: colors.textPrimary }}
                            >
                              {q.name}
                              <span className="font-normal ml-2" style={{ color: colors.textMuted }}>
                                {new Date(q.createdAt).toLocaleDateString()}
                              </span>
                            </p>
                            <p className="text-sm whitespace-pre-line" style={{ color: colors.textSecondary }}>
                              {q.question}
                            </p>
                          </div>
                        </div>
                        {q.answer ? (
                          <div className="flex items-start gap-3 pt-3 mt-2" style={{ borderTop: `1px dashed ${colors.border}` }}>
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold flex-shrink-0"
                              style={{ backgroundColor: colors.successLight, color: colors.success }}
                            >
                              A
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold mb-0.5" style={{ color: colors.textPrimary }}>
                                Store reply
                                {q.answeredAt ? (
                                  <span className="font-normal ml-2" style={{ color: colors.textMuted }}>
                                    {new Date(q.answeredAt).toLocaleDateString()}
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-sm whitespace-pre-line" style={{ color: colors.textSecondary }}>
                                {q.answer}
                              </p>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {frequentlyBoughtFiltered.length > 0 && (
          <section className="py-8 md:py-10 border-t" style={{ borderColor: colors.border }}>
            <h2 className="text-lg font-bold mb-5" style={{ color: colors.textPrimary }}>Frequently bought together</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {frequentlyBoughtFiltered.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </section>
        )}

        <section className="py-8 md:py-10">
          <h2 className="text-lg font-bold mb-5" style={{ color: colors.textPrimary }}>Related Products</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
            {relatedFiltered.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      </div>

      <div className="md:hidden fixed bottom-16 left-0 right-0 z-40 p-3 shadow-premium" style={{ backgroundColor: colors.white, borderTop: `1px solid ${colors.border}` }}>
        {isPrebookPreLaunch ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled={prebookCreate.isPending}
              className="w-full h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
              style={{ backgroundColor: colors.primary, color: colors.white }}
              onClick={() => openPrebookModal()}
            >
              <CalendarClock size={18} /> {isAuthenticated() ? (prebookCreate.isPending ? "Sending…" : "Pre-book") : "Pre-book"}
            </button>
            <p className="text-[11px] text-center px-1" style={{ color: colors.textMuted }}>
              Advance {formatPrice(numPrice(product.prebookAdvanceAmount))} · tap Pre-book to pay and submit
            </p>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" disabled={displayStock < 1} className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2" style={{ backgroundColor: colors.primary, color: colors.white }} onClick={() => addCart.mutate()}>
              <ShoppingBag size={18} /> Add to Cart
            </button>
            <button type="button" className="flex-1 h-12 rounded-xl text-sm font-semibold" style={{ backgroundColor: colors.secondary, color: colors.white }} onClick={() => { addCart.mutate(); navigate("/cart"); }}>Buy</button>
            <button
              type="button"
              className="flex-1 h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
              style={{ border: `1.5px solid ${colors.secondary}`, color: colors.secondary }}
              onClick={() => {
                if (!isAuthenticated()) {
                  navigate("/login", { state: { from: { pathname: `/product/${slug}` } } });
                  return;
                }
                setPickupModalOpen(true);
              }}
            >
              <Store size={16} /> Pickup
            </button>
          </div>
        )}
      </div>

      <Dialog
        open={prebookModalOpen}
        onOpenChange={open => {
          setPrebookModalOpen(open);
          if (!open) setPrebookProofFile(null);
        }}
      >
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto border bg-white p-6 sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-left" style={{ color: colors.textPrimary }}>
              Pre-book with advance payment
            </DialogTitle>
            <DialogDescription className="text-left" style={{ color: colors.textSecondary }}>
              Transfer <strong>{formatPrice(prebookAdvanceDueTotal)}</strong> total for quantity <strong>{qty}</strong>
              {product?.name ? (
                <>
                  {" "}
                  — <span className="font-medium">{product.name}</span>
                </>
              ) : null}
              . Scan a QR, pay, then upload a clear screenshot of the completed payment.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex gap-2 flex-wrap">
              {(
                [
                  { id: "esewa" as const, label: "eSewa" },
                  { id: "khalti" as const, label: "Khalti" },
                  { id: "bank" as const, label: "Bank" },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className="h-9 px-3 rounded-lg text-xs font-semibold"
                  style={{
                    border: `1px solid ${prebookWallet === tab.id ? colors.primary : colors.border}`,
                    backgroundColor: prebookWallet === tab.id ? colors.primaryLight : colors.white,
                    color: prebookWallet === tab.id ? colors.primary : colors.textSecondary,
                  }}
                  onClick={() => setPrebookWallet(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div
              className="rounded-xl p-3 flex items-center justify-center min-h-[140px]"
              style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
            >
              {(prebookWallet === "esewa" && (settings?.esewaQr || settings?.qrPaymentImage)) ||
              (prebookWallet === "khalti" && settings?.khaltiQr) ||
              (prebookWallet === "bank" && settings?.bankQr) ? (
                <img
                  src={
                    (prebookWallet === "esewa" && (settings?.esewaQr || settings?.qrPaymentImage)) ||
                    (prebookWallet === "khalti" && settings?.khaltiQr) ||
                    (prebookWallet === "bank" && settings?.bankQr) ||
                    ""
                  }
                  alt="Payment QR"
                  className="max-h-48 object-contain"
                  loading="lazy"
                />
              ) : (
                <p className="text-xs text-center px-2" style={{ color: colors.textMuted }}>
                  No QR is configured for this method. Pay using your usual app for the amount above, then upload your
                  receipt screenshot.
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                Payment screenshot
              </label>
              <input
                type="file"
                accept="image/*"
                className="text-xs w-full"
                onChange={e => setPrebookProofFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                Notes (optional)
              </label>
              <textarea
                className="w-full min-h-[72px] px-3 py-2 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                placeholder="Any message for the store…"
                value={prebookNotes}
                onChange={e => setPrebookNotes(e.target.value)}
                maxLength={2000}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <button
              type="button"
              className="h-11 px-5 rounded-xl text-sm font-semibold"
              style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
              onClick={() => setPrebookModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="h-11 px-6 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: colors.primary }}
              disabled={prebookCreate.isPending || !prebookProofFile}
              onClick={() => submitPrebookFromModal()}
            >
              {prebookCreate.isPending ? "Submitting…" : "Submit pre-booking"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Lightbox
        open={galleryOpen}
        close={() => setGalleryOpen(false)}
        slides={gallerySlides}
        index={Math.min(currentImage, Math.max(gallerySlides.length - 1, 0))}
        plugins={[Thumbnails]}
        thumbnails={{ showToggle: true }}
        on={{
          view: ({ index }) => setCurrentImage(index),
        }}
      />
      <Dialog open={pickupModalOpen} onOpenChange={setPickupModalOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto border bg-white p-6 sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-left" style={{ color: colors.textPrimary }}>
              Create Pickup Order
            </DialogTitle>
            <DialogDescription className="text-left" style={{ color: colors.textSecondary }}>
              This creates a direct order without cart/shipping. Free gift (if available) will be added with zero value.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <input type="text" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Full name" value={pickupFullName} onChange={e => setPickupFullName(e.target.value)} />
            <input type="email" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Email" value={pickupEmail} onChange={e => setPickupEmail(e.target.value)} />
            <input type="text" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} placeholder="Phone" value={pickupPhone} onChange={e => setPickupPhone(e.target.value)} />
            <select
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={pickupLocationId}
              onChange={e => setPickupLocationId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Select pickup store</option>
              {pickupLocations.map(loc => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} - {loc.location}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs mb-1 flex items-center gap-1" style={{ color: colors.textSecondary }}><Clock3 size={12} /> Date</label>
                <input type="date" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={pickupDate} onChange={e => setPickupDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs mb-1 block" style={{ color: colors.textSecondary }}>Time</label>
                <input type="time" className="w-full h-11 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={pickupTime} onChange={e => setPickupTime(e.target.value)} />
              </div>
            </div>
            <input
              type="number"
              min={0}
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              placeholder="Loyalty points to apply"
              value={pickupUsePoints || ""}
              onChange={e => setPickupUsePoints(Math.max(0, parseInt(e.target.value || "0", 10) || 0))}
            />
            <p className="text-xs" style={{ color: colors.textMuted }}>
              Pickup payable (before points): {formatPrice(displayFinal * qty)}.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <button type="button" className="h-11 px-5 rounded-xl text-sm font-semibold" style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }} onClick={() => setPickupModalOpen(false)}>Cancel</button>
            <button
              type="button"
              className="h-11 px-6 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: colors.secondary }}
              disabled={pickupCreate.isPending}
              onClick={() => pickupCreate.mutate()}
            >
              {pickupCreate.isPending ? "Creating..." : "Create pickup order"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WebsiteLayout>
  );
};

export default ProductDetail;
