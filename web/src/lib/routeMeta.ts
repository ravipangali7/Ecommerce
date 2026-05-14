import type { MetaInput } from "@/lib/metaTags";
import { getSeoDefaultDescription, getSeoSiteName } from "@/lib/metaTags";

type RouteRule = {
  match: (pathname: string) => boolean;
  meta: MetaInput;
};

const startsWith = (prefix: string) => (pathname: string) => pathname.startsWith(prefix);
const equals = (value: string) => (pathname: string) => pathname === value;

const buildRouteRules = (): RouteRule[] => {
  const site = getSeoSiteName();
  const homeDesc = getSeoDefaultDescription();
  return [
    { match: equals("/"), meta: { title: "Home", description: homeDesc } },
    {
      match: startsWith("/product/"),
      meta: {
        title: "Product Details",
        description: `Compare product highlights, pricing, and purchase options at ${site}.`,
        ogType: "product",
      },
    },
    {
      match: startsWith("/category/"),
      meta: { title: "Category Products", description: `Browse curated categories and discover offers at ${site}.` },
    },
    { match: startsWith("/brand"), meta: { title: "Brands", description: `Explore mobile brands and shop by brand at ${site}.` } },
    { match: equals("/search"), meta: { title: "Search", description: `Search products across ${site}.`, robots: "noindex,follow" } },
    { match: equals("/cart"), meta: { title: "Cart", description: `Review your cart and continue to checkout at ${site}.`, robots: "noindex,follow" } },
    { match: equals("/checkout"), meta: { title: "Checkout", description: `Secure checkout for your ${site} order.`, robots: "noindex,follow" } },
    { match: equals("/blog"), meta: { title: "Blog", description: `Read tips, updates, and announcements from ${site}.` } },
    {
      match: startsWith("/blog/"),
      meta: { title: "Blog Post", description: `Read the latest article from ${site}.`, ogType: "article" },
    },
    { match: startsWith("/page/"), meta: { title: "Information", description: `Information and policies from ${site}.` } },
    { match: equals("/contact"), meta: { title: "Contact", description: `Contact ${site} for help and support.` } },
    { match: equals("/locations"), meta: { title: "Locations", description: `Find ${site} locations and contact details.` } },
    { match: equals("/flash-deals"), meta: { title: "Flash Deals", description: `Limited-time flash deals and special offers at ${site}.` } },
    { match: equals("/emi-calculator"), meta: { title: "EMI Calculator", description: `Estimate installment options with the EMI calculator at ${site}.` } },
    { match: startsWith("/login"), meta: { title: "Login", description: `Sign in to your ${site} account.`, robots: "noindex,follow" } },
    { match: startsWith("/register"), meta: { title: "Register", description: `Create your ${site} account.`, robots: "noindex,follow" } },
    {
      match: startsWith("/forgot-password"),
      meta: { title: "Forgot Password", description: `Reset your ${site} account password.`, robots: "noindex,follow" },
    },
    {
      match: startsWith("/verify-otp"),
      meta: { title: "OTP Verification", description: "Verify your one-time password for secure account access.", robots: "noindex,follow" },
    },
    { match: startsWith("/reset-password"), meta: { title: "Reset Password", description: "Set a new password for your account.", robots: "noindex,follow" } },
    {
      match: startsWith("/account"),
      meta: { title: "My Account", description: "Manage orders, profile, wishlist, and account details.", robots: "noindex,follow" },
    },
    { match: startsWith("/admin"), meta: { title: "Admin Panel", description: "Manage store operations in the admin panel.", robots: "noindex,nofollow" } },
  ];
};

export const getRouteMeta = (pathname: string): MetaInput => {
  const match = buildRouteRules().find(rule => rule.match(pathname));
  const site = getSeoSiteName();
  const def = getSeoDefaultDescription();
  return match?.meta || { title: site, description: def };
};
