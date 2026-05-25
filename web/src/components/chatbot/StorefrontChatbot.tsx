import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";
import { resolveTidioScriptSrc, viteEnvFlag } from "./chatbotEnv";

const SCRIPT_ID = "Ecommerce-chatbot-tidio";
const SCRIPT_SNIPPET_CONTAINER_ID = "Ecommerce-chatbot-script-snippet";

function resolveScriptSrcFromSetting(chatbotScript: string): string {
  const trimmed = chatbotScript.trim();
  if (!trimmed) return "";
  const srcMatch = trimmed.match(/src\s*=\s*["']([^"']+)["']/i);
  if (srcMatch?.[1]) return srcMatch[1].trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

function injectScriptSnippet(snippet: string): HTMLElement {
  const holder = document.createElement("div");
  holder.id = SCRIPT_SNIPPET_CONTAINER_ID;
  holder.style.display = "none";

  const template = document.createElement("template");
  template.innerHTML = snippet;
  const scripts = template.content.querySelectorAll("script");
  scripts.forEach((original, index) => {
    const next = document.createElement("script");
    if (index === 0) next.id = SCRIPT_ID;
    for (const attr of original.attributes) {
      next.setAttribute(attr.name, attr.value);
    }
    if (original.textContent) {
      next.text = original.textContent;
    }
    holder.appendChild(next);
  });

  document.body.appendChild(holder);
  return holder;
}

export default function StorefrontChatbot(): null {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const chatbotScript = (settings?.chatbotScript || "").trim();
  const tidioFallbackOnly = viteEnvFlag(import.meta.env.VITE_CHATBOT_FALLBACK_ONLY);
  const scriptSrc = tidioFallbackOnly
    ? resolveScriptSrcFromSetting(chatbotScript)
    : resolveScriptSrcFromSetting(chatbotScript) || resolveTidioScriptSrc();
  const enabled = !isAdmin && Boolean(scriptSrc || chatbotScript);

  useEffect(() => {
    if (!enabled) return;
    const snippetHolder = document.getElementById(SCRIPT_SNIPPET_CONTAINER_ID);
    const existing = document.getElementById(SCRIPT_ID);
    const hasScriptTagSnippet = /<script[\s>]/i.test(chatbotScript);
    if (hasScriptTagSnippet) {
      existing?.remove();
      snippetHolder?.remove();
      const holder = injectScriptSnippet(chatbotScript);
      return () => {
        if (holder.parentNode) holder.remove();
      };
    }
    if (existing && existing.getAttribute("src") === scriptSrc) return;
    snippetHolder?.remove();
    existing?.remove();
    const s = document.createElement("script");
    s.id = SCRIPT_ID;
    s.src = scriptSrc;
    s.async = true;
    document.body.appendChild(s);
    return () => {
      if (s.parentNode) s.remove();
    };
  }, [chatbotScript, enabled, scriptSrc]);

  return null;
}
