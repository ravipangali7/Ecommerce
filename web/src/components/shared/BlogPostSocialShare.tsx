import { useMemo } from "react";
import { toast } from "sonner";
import colors from "@/constants/colors";
import { apiUrl } from "@/lib/api";

type Props = {
  slug: string;
  title: string;
  /** Absolute URL of featured image (for native share when supported). */
  featuredImage?: string | null;
};

/**
 * Share URLs for Facebook / LinkedIn use the API HTML landing page (`/blog-posts/:slug/share/`)
 * so crawlers receive og:image (featured photo). Instagram / TikTok use the system share sheet
 * or copy-link when a web share URL is not available.
 */
export function BlogPostSocialShare({ slug, title, featuredImage }: Props) {
  const sharePreviewUrl = useMemo(() => apiUrl(`/blog-posts/${slug}/share/`), [slug]);
  const encodedUrl = encodeURIComponent(sharePreviewUrl);

  const openShare = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const copyLink = async (networkLabel: string) => {
    try {
      await navigator.clipboard.writeText(sharePreviewUrl);
      toast.success(
        `${networkLabel}: link copied. Paste it in the app — link previews include the blog image where supported.`,
      );
    } catch {
      toast.error("Could not copy link. Select and copy the address bar instead.");
    }
  };

  const shareInstagramOrTiktok = async (label: "Instagram" | "TikTok") => {
    const text = `${title}\n${sharePreviewUrl}`;
    if (featuredImage && typeof navigator !== "undefined" && navigator.share) {
      try {
        const res = await fetch(featuredImage, { mode: "cors" });
        const blob = await res.blob();
        const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
        const file = new File([blob], `blog-cover.${ext}`, { type: blob.type || "image/jpeg" });
        const payload: ShareData = { title, text, url: sharePreviewUrl };
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ ...payload, files: [file] });
          return;
        }
      } catch {
        /* fall through to URL-only or clipboard */
      }
      try {
        await navigator.share({ title, text, url: sharePreviewUrl });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copyLink(label);
  };

  return (
    <div
      className="flex flex-col gap-2 rounded-xl px-4 py-3 mb-6"
      style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.textMuted }}>
        Share this article
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ backgroundColor: "#1877F2", color: "#fff" }}
          aria-label={`Share ${title} on Facebook`}
          title="Facebook"
        >
          <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden>
            <path
              fill="currentColor"
              d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.378 14.192 5 15.115 5H18V0h-3.808C10.226 0 9 1.428 9 4.615V8z"
            />
          </svg>
        </a>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{
            background: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)",
            color: "#fff",
          }}
          aria-label={`Share ${title} on Instagram`}
          title="Instagram"
          onClick={() => void shareInstagramOrTiktok("Instagram")}
        >
          <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden>
            <path
              fill="currentColor"
              d="M12 7.2c-2.65 0-4.8 2.15-4.8 4.8s2.15 4.8 4.8 4.8 4.8-2.15 4.8-4.8-2.15-4.8-4.8-4.8zm0 7.9c-1.71 0-3.1-1.39-3.1-3.1S10.29 8.9 12 8.9s3.1 1.39 3.1 3.1-1.39 3.1-3.1 3.1zm5.9-8.3c0 .59-.48 1.07-1.07 1.07-.59 0-1.07-.48-1.07-1.07 0-.59.48-1.07 1.07-1.07.59 0 1.07.48 1.07 1.07zM20.5 12c0-1.1.01-2.2-.06-3.3-.07-1.26-.36-2.38-1.31-3.33-.95-.95-2.07-1.24-3.33-1.31-1.1-.07-2.2-.06-3.3-.06s-2.2-.01-3.3.06c-1.26.07-2.38.36-3.33 1.31-.95.95-1.24 2.07-1.31 3.33-.07 1.1-.06 2.2-.06 3.3s-.01 2.2.06 3.3c.07 1.26.36 2.38 1.31 3.33.95.95 2.07 1.24 3.33 1.31 1.1.07 2.2.06 3.3.06s2.2.01 3.3-.06c1.26-.07 2.38-.36 3.33-1.31.95-.95 1.24-2.07 1.31-3.33.07-1.1.06-2.2.06-3.3zm-2.5 4.1c-.01.78-.15 1.5-.55 2.19-.4.69-.96 1.24-1.65 1.64-.69.4-1.41.54-2.19.55-1.22.06-1.64.07-4.81.07s-3.59-.01-4.81-.07c-.78-.01-1.5-.15-2.19-.55-.69-.4-1.24-.95-1.64-1.65-.4-.69-.54-1.41-.55-2.19-.06-1.22-.07-1.64-.07-4.81s.01-3.59.07-4.81c.01-.78.15-1.5.55-2.19.4-.69.95-1.24 1.65-1.64.69-.4 1.41-.54 2.19-.55 1.22-.06 1.64-.07 4.81-.07s3.59.01 4.81.07c.78.01 1.5.15 2.19.55.69.4 1.24.95 1.64 1.65.4.69.54 1.41.55 2.19.06 1.22.07 1.64.07 4.81s-.01 3.59-.07 4.81z"
            />
          </svg>
        </button>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ backgroundColor: "#000", color: "#fff" }}
          aria-label={`Share ${title} on TikTok`}
          title="TikTok"
          onClick={() => void shareInstagramOrTiktok("TikTok")}
        >
          <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden>
            <path
              fill="currentColor"
              d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"
            />
          </svg>
        </button>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ backgroundColor: "#0A66C2", color: "#fff" }}
          aria-label={`Share ${title} on LinkedIn`}
          title="LinkedIn"
          onClick={() => openShare(`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`)}
        >
          <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden>
            <path
              fill="currentColor"
              d="M6.5 8.7h-3V22h3V8.7zm-1.5-5C3.6 3.7 2 5.2 2 7s1.6 3.3 3.5 3.3S9 8.8 9 7s-1.6-3.3-3.5-3.3zM22 14.9c0-3.5-.8-6.2-4.9-6.2-2 0-3.3 1.1-3.8 2.1h-.1v-1.8h-3V22h3.1v-5.6c0-1.3.2-2.7 2-2.7 1.7 0 1.7 1.6 1.7 2.8V22H22v-7.1z"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
