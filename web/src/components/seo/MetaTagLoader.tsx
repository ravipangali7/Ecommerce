import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { apiGet } from "@/lib/api";
import {
  applyFaviconHref,
  applyMetaTags,
  buildCanonicalUrl,
  configureStorefrontSeo,
  type MetaInput,
} from "@/lib/metaTags";
import { getRouteMeta } from "@/lib/routeMeta";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";

export const RouteMetaTagLoader = () => {
  const location = useLocation();
  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  useEffect(() => {
    configureStorefrontSeo({
      siteName: settings?.siteName,
      siteMetaDescription: settings?.siteMetaDescription,
      defaultOgImage: settings?.coverImage || settings?.siteLogo || null,
    });
    applyFaviconHref(settings?.siteFavicon || undefined);
    const routeMeta = getRouteMeta(location.pathname);
    applyMetaTags({
      ...routeMeta,
      canonicalUrl: buildCanonicalUrl(location.pathname),
      ogUrl: buildCanonicalUrl(location.pathname),
    });
  }, [
    location.pathname,
    settings?.siteName,
    settings?.siteMetaDescription,
    settings?.coverImage,
    settings?.siteLogo,
    settings?.siteFavicon,
  ]);

  return null;
};

export const usePageMeta = (meta?: MetaInput | null) => {
  const location = useLocation();
  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const metaFingerprint = useMemo(() => (meta == null ? "" : JSON.stringify(meta)), [meta]);

  // metaFingerprint (not `meta` reference) avoids re-applying every render when callers pass a new object literal with the same content.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `meta` is serialized in metaFingerprint
  useEffect(() => {
    configureStorefrontSeo({
      siteName: settings?.siteName,
      siteMetaDescription: settings?.siteMetaDescription,
      defaultOgImage: settings?.coverImage || settings?.siteLogo || null,
    });
    if (!meta) return;
    applyMetaTags({
      ...meta,
      canonicalUrl: meta.canonicalUrl || buildCanonicalUrl(location.pathname),
      ogUrl: meta.ogUrl || buildCanonicalUrl(location.pathname),
    });
  }, [
    location.pathname,
    metaFingerprint,
    settings?.siteName,
    settings?.siteMetaDescription,
    settings?.coverImage,
    settings?.siteLogo,
  ]);
};
