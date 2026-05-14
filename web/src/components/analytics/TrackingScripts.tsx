import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { apiGet } from "@/lib/api";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";

function appendMarkupAsExecutableNodes(markup: string, appended: HTMLElement[]) {
  const raw = (markup || "").trim();
  if (!raw) return;

  const tpl = document.createElement("template");
  tpl.innerHTML = raw;
  const nodes = Array.from(tpl.content.childNodes);

  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE && !(node.textContent || "").trim()) continue;

    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === "SCRIPT") {
      const src = node as HTMLScriptElement;
      const script = document.createElement("script");
      for (const { name, value } of Array.from(src.attributes)) script.setAttribute(name, value);
      script.text = src.text || src.textContent || "";
      document.head.appendChild(script);
      appended.push(script);
      continue;
    }

    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === "NOSCRIPT") {
      const src = node as HTMLElement;
      const noscript = document.createElement("noscript");
      noscript.innerHTML = src.innerHTML;
      document.body.appendChild(noscript);
      appended.push(noscript);
      continue;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node.cloneNode(true) as HTMLElement;
      document.head.appendChild(el);
      appended.push(el);
    }
  }
}

export default function TrackingScripts() {
  const location = useLocation();
  const { data } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  useEffect(() => {
    if (location.pathname.startsWith("/admin")) return;

    const appended: HTMLElement[] = [];
    appendMarkupAsExecutableNodes(data?.googleAnalyticsScript || "", appended);
    appendMarkupAsExecutableNodes(data?.microsoftClarityScript || "", appended);
    appendMarkupAsExecutableNodes(data?.facebookPixelScript || "", appended);

    return () => {
      for (const node of appended) node.remove();
    };
  }, [
    location.pathname,
    data?.googleAnalyticsScript,
    data?.microsoftClarityScript,
    data?.facebookPixelScript,
  ]);

  return null;
}
