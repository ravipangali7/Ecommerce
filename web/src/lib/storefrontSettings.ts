/** Fields from GET /settings/public/ used by layout and contact UI. */
export type StorefrontPublicSettings = {
  siteName?: string;
  /** Default storefront meta description (home + fallbacks). */
  siteMetaDescription?: string;
  siteLogo?: string | null;
  siteFavicon?: string | null;
  coverImage?: string | null;
  whatsappShareNumber?: string;
  contactEmail?: string;
  contactAddress?: string;
  /** Google Maps embed URL, iframe HTML, or map link for the contact page. */
  mapUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  tiktokUrl?: string;
  googleAnalyticsScript?: string;
  microsoftClarityScript?: string;
  facebookPixelScript?: string;
  chatbotScript?: string;
  scrollingText?: string;
  scrollingTextBgColor?: string;
  /** Loyalty — mirrored from GET /settings/public/ */
  perOrderPoint?: number;
  perReferPoint?: number;
  perOrderCommission?: string;
  applyShareLink?: string;
  /** Subtotal at or above this (same currency as prices) → shipping fee 0 on checkout. */
  freeShippingAbove?: string;
};

export const FALLBACK_SITE_NAME = "ATOZ Mobile";
export const FALLBACK_CONTACT_EMAIL = "info@atozmobile.com";
export const FALLBACK_CONTACT_PHONE = "+977-01-4234567";
export const FALLBACK_CONTACT_ADDRESS = "Nepal";
export const FALLBACK_LOGO_PATH = "/logo.webp";
