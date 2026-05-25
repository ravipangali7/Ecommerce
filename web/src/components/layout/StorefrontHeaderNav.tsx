import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Gift } from "lucide-react";
import colors from "@/constants/colors";
import type { ResolvedNavItem } from "@/lib/storefrontSettings";

function isExternalHref(href: string) {
  return /^https?:\/\//i.test(href);
}

function NavLinkContent({ item }: { item: ResolvedNavItem }) {
  return (
    <>
      {item.icon === "gift" ? (
        <>
          <Gift size={14} className="inline opacity-90" /> {item.label}
        </>
      ) : (
        item.label
      )}
      {item.hot ? (
        <span
          className="px-1.5 py-0.5 rounded-md text-[10px] font-bold animate-pulse"
          style={{ backgroundColor: colors.accent, color: colors.black }}
        >
          HOT
        </span>
      ) : null}
    </>
  );
}

function NavAnchor({
  item,
  className,
  style,
  onClick,
}: {
  item: ResolvedNavItem;
  className: string;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  if (isExternalHref(item.href)) {
    return (
      <a href={item.href} className={className} style={style} onClick={onClick} target="_blank" rel="noopener noreferrer">
        {item.label}
      </a>
    );
  }
  return (
    <Link to={item.href} className={className} style={style} onClick={onClick}>
      {item.label}
    </Link>
  );
}

function DesktopNavItem({ item, isCosmetic }: { item: ResolvedNavItem; isCosmetic: boolean }) {
  const [open, setOpen] = useState(false);
  const hasChildren = (item.children?.length ?? 0) > 0;
  const linkColor = isCosmetic ? colors.textPrimary : "rgba(255,255,255,0.9)";
  const mutedColor = isCosmetic ? colors.textMuted : "rgba(255,255,255,0.9)";

  if (!hasChildren) {
    if (isExternalHref(item.href)) {
      return (
        <a
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`nav-link-underline text-sm font-medium py-1 flex-shrink-0 ${item.hot ? "flex items-center gap-1" : "transition-opacity hover:opacity-90"}`}
          style={{ color: linkColor }}
        >
          <NavLinkContent item={item} />
        </a>
      );
    }
    return (
      <Link
        to={item.href}
        className={`nav-link-underline text-sm font-medium py-1 flex-shrink-0 ${item.hot ? "flex items-center gap-1" : "transition-opacity hover:opacity-90"}`}
        style={{ color: linkColor }}
      >
        <NavLinkContent item={item} />
      </Link>
    );
  }

  return (
    <div
      className="relative flex-shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="nav-link-underline text-sm font-medium py-1 flex items-center gap-1 transition-opacity hover:opacity-90"
        style={{ color: mutedColor }}
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        {item.label}
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          className="absolute left-0 top-full pt-1 min-w-[180px] z-50"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
        >
          <div
            className="rounded-xl py-1 shadow-lg"
            style={{ backgroundColor: colors.white, border: `1px solid ${colors.border}` }}
          >
            {item.children!.map(child => (
              <NavAnchor
                key={child.id}
                item={child}
                className="block px-4 py-2.5 text-sm transition-colors storefront-hover-surface-subtle whitespace-nowrap"
                style={{ color: colors.textPrimary }}
                onClick={() => setOpen(false)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MobileNavItem({
  item,
  onNavigate,
  depth = 0,
}: {
  item: ResolvedNavItem;
  onNavigate: () => void;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = (item.children?.length ?? 0) > 0;
  const paddingLeft = 8 + depth * 12;

  if (!hasChildren) {
    const label = item.hot ? `⚡ ${item.label}` : item.href === "/contact" ? `${item.label} Us` : item.label;
    return (
      <NavAnchor
        item={{ ...item, label }}
        className={`block py-3.5 px-2 text-sm font-medium rounded-xl transition-colors ${
          item.hot ? "storefront-hover-surface" : "storefront-hover-surface-subtle"
        }`}
        style={{ color: item.hot ? colors.primary : colors.textPrimary, paddingLeft }}
        onClick={onNavigate}
      />
    );
  }

  return (
    <div>
      <button
        type="button"
        className="w-full flex items-center justify-between py-3.5 px-2 text-sm font-medium rounded-xl transition-colors storefront-hover-surface-subtle"
        style={{ color: colors.textPrimary, paddingLeft }}
        onClick={() => setExpanded(v => !v)}
      >
        {item.label}
        <ChevronDown size={16} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {expanded &&
        item.children!.map(child => (
          <MobileNavItem key={child.id} item={child} onNavigate={onNavigate} depth={depth + 1} />
        ))}
    </div>
  );
}

type StorefrontHeaderNavProps = {
  items: ResolvedNavItem[];
  isCosmetic: boolean;
  variant: "desktop" | "mobile";
  onNavigate?: () => void;
};

export function StorefrontHeaderNav({ items, isCosmetic, variant, onNavigate }: StorefrontHeaderNavProps) {
  if (!items.length) return null;

  if (variant === "desktop") {
    return (
      <>
        {items.map(item => (
          <DesktopNavItem key={item.id} item={item} isCosmetic={isCosmetic} />
        ))}
      </>
    );
  }

  return (
    <>
      {items.map(item => (
        <MobileNavItem key={item.id} item={item} onNavigate={onNavigate ?? (() => undefined)} />
      ))}
    </>
  );
}
