import { FALLBACK_SITE_NAME } from "@/lib/storefrontSettings";

export type MetaInput = {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  robots?: string;
  ogType?: "website" | "article" | "product";
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogUrl?: string;
  twitterCard?: "summary" | "summary_large_image";
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
};

const MANAGED_MARKER = "data-meta-loader";

let seoSiteName = FALLBACK_SITE_NAME;
let seoDefaultDescription = `Shop online at ${FALLBACK_SITE_NAME}.`;
let seoDefaultOgImage: string | undefined;

type ResolvedMeta = Required<
  Pick<
    MetaInput,
    "title" | "description" | "canonicalUrl" | "robots" | "ogType" | "ogTitle" | "ogDescription" | "ogUrl" | "twitterCard" | "twitterTitle" | "twitterDescription"
  >
> &
  Pick<MetaInput, "ogImage" | "twitterImage" | "jsonLd">;

export const configureStorefrontSeo = (opts: {
  siteName?: string | null;
  siteMetaDescription?: string | null;
  defaultOgImage?: string | null;
}) => {
  const name = (opts.siteName || "").trim();
  if (name) seoSiteName = name;
  else seoSiteName = FALLBACK_SITE_NAME;

  const desc = (opts.siteMetaDescription || "").trim();
  if (desc) seoDefaultDescription = desc;
  else seoDefaultDescription = `Shop online at ${seoSiteName}.`;

  const og = (opts.defaultOgImage || "").trim();
  seoDefaultOgImage = og || undefined;
};

export const getSeoSiteName = (): string => seoSiteName;
export const getSeoDefaultDescription = (): string => seoDefaultDescription;

const resolveUrl = (url?: string): string => {
  if (!url) return window.location.href;
  try {
    return new URL(url, window.location.origin).toString();
  } catch {
    return window.location.href;
  }
};

const withSuffix = (title?: string): string => {
  const brand = seoSiteName;
  if (!title || title.trim() === "" || title.trim() === brand) return brand;
  return `${title.trim()} | ${brand}`;
};

const resolveMeta = (meta: MetaInput = {}): ResolvedMeta => {
  const title = withSuffix(meta.title);
  const description = (meta.description?.trim() || seoDefaultDescription).trim();
  const canonicalUrl = resolveUrl(meta.canonicalUrl);
  const robots = (meta.robots || "index,follow").trim();
  const ogTitle = (meta.ogTitle || title).trim();
  const ogDescription = (meta.ogDescription || description).trim();
  const ogType = meta.ogType || "website";
  const ogUrl = resolveUrl(meta.ogUrl || canonicalUrl);
  const twitterCard = meta.twitterCard || "summary_large_image";
  const twitterTitle = (meta.twitterTitle || ogTitle).trim();
  const twitterDescription = (meta.twitterDescription || ogDescription).trim();
  const ogImage = (meta.ogImage || "").trim() || seoDefaultOgImage;

  return {
    title,
    description,
    canonicalUrl,
    robots,
    ogType,
    ogTitle,
    ogDescription,
    ogImage,
    ogUrl,
    twitterCard,
    twitterTitle,
    twitterDescription,
    twitterImage: (meta.twitterImage || "").trim() || ogImage,
  };
};

const ensureMetaTag = (attr: "name" | "property", key: string): HTMLMetaElement => {
  const escaped = key.replace(/"/g, '\\"');
  let tag = document.head.querySelector(`meta[${attr}="${escaped}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    tag.setAttribute(MANAGED_MARKER, "true");
    document.head.appendChild(tag);
  }
  return tag;
};

const ensureCanonical = (): HTMLLinkElement => {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    link.setAttribute(MANAGED_MARKER, "true");
    document.head.appendChild(link);
  }
  return link;
};

const setMeta = (attr: "name" | "property", key: string, value?: string) => {
  if (!value || value.trim() === "") return;
  const tag = ensureMetaTag(attr, key);
  tag.setAttribute("content", value.trim());
};

const JSON_LD_ID = "meta-loader-jsonld";

const upsertJsonLd = (jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>) => {
  const existing = document.getElementById(JSON_LD_ID);
  if (!jsonLd || (Array.isArray(jsonLd) && jsonLd.length === 0)) {
    existing?.remove();
    return;
  }

  const payload = Array.isArray(jsonLd) ? { "@context": "https://schema.org", "@graph": jsonLd } : jsonLd;
  const script = (existing as HTMLScriptElement | null) || document.createElement("script");
  script.type = "application/ld+json";
  script.id = JSON_LD_ID;
  script.setAttribute(MANAGED_MARKER, "true");
  script.text = JSON.stringify(payload);
  if (!existing) document.head.appendChild(script);
};

const FAVICON_MARKER = "data-storefront-favicon";

export const applyFaviconHref = (href: string | null | undefined) => {
  if (typeof document === "undefined") return;
  const url = (href || "").trim();
  if (!url) return;
  let link =
    (document.head.querySelector(`link[rel="icon"][${FAVICON_MARKER}]`) as HTMLLinkElement | null) ||
    (document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null);
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "icon");
    link.setAttribute(FAVICON_MARKER, "true");
    document.head.appendChild(link);
  } else {
    link.setAttribute(FAVICON_MARKER, "true");
  }
  link.type = "";
  link.href = url;
};

export const applyMetaTags = (input: MetaInput = {}) => {
  if (typeof document === "undefined") return;
  const meta = resolveMeta(input);

  document.title = meta.title;
  ensureCanonical().setAttribute("href", meta.canonicalUrl);

  setMeta("name", "description", meta.description);
  setMeta("name", "robots", meta.robots);
  setMeta("name", "author", seoSiteName);
  setMeta("property", "og:site_name", seoSiteName);
  setMeta("property", "og:type", meta.ogType);
  setMeta("property", "og:title", meta.ogTitle);
  setMeta("property", "og:description", meta.ogDescription);
  setMeta("property", "og:url", meta.ogUrl);
  setMeta("property", "og:image", meta.ogImage);
  setMeta("name", "twitter:card", meta.twitterCard);
  setMeta("name", "twitter:title", meta.twitterTitle);
  setMeta("name", "twitter:description", meta.twitterDescription);
  setMeta("name", "twitter:image", meta.twitterImage);
  upsertJsonLd(meta.jsonLd);
};

export const buildCanonicalUrl = (path: string): string => {
  try {
    return new URL(path, window.location.origin).toString();
  } catch {
    return window.location.href;
  }
};
