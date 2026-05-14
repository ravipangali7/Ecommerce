/** Resolve admin-configured map content for the contact page (embed vs external link). */

export type ContactMapDisplay =
  | { kind: "iframe"; src: string }
  | { kind: "link"; href: string }
  | { kind: "empty" };

function extractIframeSrc(raw: string): string {
  const m = raw.match(/<iframe[\s\S]+?src=["']([^"']+)["']/i);
  return (m?.[1] ?? raw).trim();
}

function normalizeHref(u: URL): string {
  if (u.protocol.toLowerCase() === "http:") {
    return `https:${u.href.slice(u.protocol.length)}`;
  }
  return u.href;
}

function isGoogleMapsHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === "maps.google.com" || h === "www.google.com" || h === "google.com" || h.endsWith(".google.com");
}

function isOpenStreetMapEmbed(host: string, path: string): boolean {
  const h = host.toLowerCase();
  return (h === "www.openstreetmap.org" || h === "openstreetmap.org") && path.includes("/export/embed");
}

/**
 * Build a classic Google embed URL from a normal “share” map link (coordinates in URL).
 * See: https://developers.google.com/maps/documentation/embed/guide (many storefronts still use output=embed).
 */
function tryGoogleMapsEmbedFromViewUrl(candidate: string, u: URL): string | null {
  const full = candidate;

  // @lat,lng,15z style (most place / directions links)
  const at = full.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z\b/i);
  if (at) {
    const [, lat, lng, z] = at;
    return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=${z}&output=embed&hl=en`;
  }

  // Encoded lat/lng in data=…!3d…!4d…
  const bang = full.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bang) {
    const [, lat, lng] = bang;
    const zAt = full.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z\b/i);
    const z = zAt?.[3] ?? "15";
    return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=${z}&output=embed&hl=en`;
  }

  const q = u.searchParams.get("q")?.trim();
  if (q && /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(q)) {
    const z = u.searchParams.get("z") ?? "15";
    return `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=${z}&output=embed&hl=en`;
  }

  const ll = u.searchParams.get("ll")?.trim();
  if (ll && /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(ll)) {
    const z = u.searchParams.get("z") ?? "15";
    return `https://www.google.com/maps?q=${encodeURIComponent(ll.replace(/\s/g, ""))}&z=${z}&output=embed&hl=en`;
  }

  // Already using output=embed on maps host (maps.google.com/maps?... or google.com/maps?...)
  if (u.searchParams.get("output") === "embed" && isGoogleMapsHost(u.hostname)) {
    return normalizeHref(u);
  }

  // /maps/place/Store+Name/… (no @coords in URL yet) — search-style embed
  const placeInPath = u.pathname.match(/\/maps\/place\/([^/]+)/i);
  if (placeInPath) {
    let name = placeInPath[1] ?? "";
    if (name && !/^[\d.,]+$/.test(name) && !name.toLowerCase().startsWith("data=")) {
      try {
        name = decodeURIComponent(name.replace(/\+/g, " "));
      } catch {
        /* keep raw segment */
      }
      if (name.length > 0 && name.length < 220) {
        return `https://www.google.com/maps?q=${encodeURIComponent(name)}&output=embed&hl=en`;
      }
    }
  }

  return null;
}

/** Google Maps (or compatible) embed → iframe; derive embed from share links when possible. */
export function resolveContactMapDisplay(raw: string | undefined | null): ContactMapDisplay {
  const t = (raw ?? "").trim();
  if (!t) return { kind: "empty" };

  const candidate = extractIframeSrc(t);

  try {
    const u = new URL(candidate);
    const proto = u.protocol.toLowerCase();
    if (proto !== "https:" && proto !== "http:") return { kind: "empty" };

    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    const href = normalizeHref(u);

    const googleEmbedPath =
      isGoogleMapsHost(host) && (path.includes("/maps/embed") || path.includes("/maps/embed/v1"));

    if (googleEmbedPath && proto === "https:") {
      return { kind: "iframe", src: href };
    }

    if (isOpenStreetMapEmbed(host, path) && proto === "https:") {
      return { kind: "iframe", src: href };
    }

    if (isGoogleMapsHost(host) && path.includes("/maps") && proto === "https:") {
      const derived = tryGoogleMapsEmbedFromViewUrl(candidate, u);
      if (derived) {
        return { kind: "iframe", src: derived };
      }
    }

    return { kind: "link", href };
  } catch {
    return { kind: "empty" };
  }
}
