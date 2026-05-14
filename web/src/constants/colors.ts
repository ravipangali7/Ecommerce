// Single source of truth for all colors across website, customer portal, and admin dashboard.
// NEVER hardcode hex values anywhere else — always import from this file.
// Premium palette: light blue, white, black, silver, gray

const colors = {
  // ─── Brand ───────────────────────────────────────────────
  primary:        '#0EA5E9',
  primaryHover:   '#0284C7',
  primaryLight:   '#F0F9FF',
  primaryDark:    '#075985',

  secondary:      '#0F172A',
  secondaryLight: '#1E293B',
  accent:         '#F59E0B',
  accentLight:    '#FFFBEB',

  // ─── Neutrals ─────────────────────────────────────────────
  white:          '#FFFFFF',
  gray50:         '#F8FAFC',
  gray100:        '#F1F5F9',
  gray200:        '#E2E8F0',
  gray300:        '#CBD5E1',
  gray400:        '#94A3B8',
  gray500:        '#64748B',
  gray600:        '#475569',
  gray700:        '#334155',
  gray800:        '#1E293B',
  gray900:        '#0F172A',
  black:          '#020617',

  // ─── Semantic ─────────────────────────────────────────────
  success:        '#16A34A',
  successLight:   '#DCFCE7',
  /** Free-gift mini card banner (product grid) */
  freeGiftBannerGradient: 'linear-gradient(90deg, #4ADE80, #15803d)',
  warning:        '#D97706',
  warningLight:   '#FEF3C7',
  error:          '#DC2626',
  errorLight:     '#FEE2E2',
  info:           '#0EA5E9',
  infoLight:      '#F0F9FF',

  // ─── Surface / Background ────────────────────────────────
  bgPage:         '#F8FAFC',
  bgCard:         '#FFFFFF',
  bgAdminPage:    '#F1F5F9',
  bgAdminSidebar: '#0F172A',
  bgAdminHeader:  '#FFFFFF',

  // ─── Text ─────────────────────────────────────────────────
  textPrimary:    '#0F172A',
  textSecondary:  '#64748B',
  textMuted:      '#94A3B8',
  textInverse:    '#FFFFFF',
  textLink:       '#0EA5E9',

  // ─── Border ───────────────────────────────────────────────
  border:         '#E2E8F0',
  borderFocus:    '#0EA5E9',

  // ─── Overlay ──────────────────────────────────────────────
  overlay:        'rgba(0,0,0,0.5)',
  overlayLight:   'rgba(0,0,0,0.1)',

  // ─── Mobile specific ──────────────────────────────────────
  mobileBottomBar: '#FFFFFF',
  mobileNavActive: '#0EA5E9',
  mobileNavInactive:'#94A3B8',
} as const;

export default colors;
export type ColorKey = keyof typeof colors;
