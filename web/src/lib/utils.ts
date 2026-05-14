import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Adds `loading="lazy"` to `<img>` tags in HTML that omit a `loading` attribute (rich text from CMS/API). */
export function htmlWithLazyImages(html: string): string {
  return html.replace(/<img((?:\s[^>]*)?)(\s*\/)?>/gi, (full, attrs: string, slash: string | undefined) => {
    if (/\sloading\s*=/i.test(attrs)) return full;
    const close = slash ?? "";
    return `<img${attrs} loading="lazy"${close}>`;
  });
}

/** If `raw` looks like HTML, return as-is; otherwise treat as plain text and turn line breaks into `<br/>`. */
export function richTextOrPlainToHtml(raw: string): string {
  const s = raw ?? "";
  if (/<[a-z][\s\S]*>/i.test(s)) return s;
  return s.replace(/\n/g, "<br/>");
}
