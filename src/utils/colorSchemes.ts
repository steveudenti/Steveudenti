import type {
  ColorSchemeId,
  CustomThemeColors,
  ThemeSettings,
} from '../types/cleaning';

export interface ThemeOptionDefinition {
  id: ColorSchemeId;
  label: string;
  description: string;
}

export const DEFAULT_COLOR_SCHEME_ID: ColorSchemeId = 'default';

export const DEFAULT_CUSTOM_COLORS: CustomThemeColors = {
  primary: '#0f766e',
  secondary: '#0f172a',
  background: '#f8fafc',
};

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  mode: DEFAULT_COLOR_SCHEME_ID,
  custom: { ...DEFAULT_CUSTOM_COLORS },
};

export const DARK_THEME_COLORS: CustomThemeColors = {
  primary: '#0d9488',
  secondary: '#e2e8f0',
  background: '#0b1220',
};

export const BRANDING_COLOR_SCHEME_STORAGE_KEY = 'field_app_branding_scheme_v1';
export const BRANDING_THEME_SETTINGS_STORAGE_KEY = 'field_app_branding_theme_v2';

export const COLOR_SCHEME_OPTIONS: readonly ThemeOptionDefinition[] = [
  {
    id: 'default',
    label: 'Default',
    description: 'Clean light theme with teal accents.',
  },
  {
    id: 'dark',
    label: 'Dark Mode',
    description: 'Low-glare dark surfaces with crisp light text.',
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Choose your own primary, secondary, and background colors.',
  },
] as const;

export const COLOR_SCHEME_IDS: readonly ColorSchemeId[] = COLOR_SCHEME_OPTIONS.map(
  (option) => option.id
);

export function isValidColorSchemeId(value: unknown): value is ColorSchemeId {
  return value === 'default' || value === 'dark' || value === 'custom';
}

export function normalizeColorSchemeId(value: unknown): ColorSchemeId {
  return isValidColorSchemeId(value) ? value : DEFAULT_COLOR_SCHEME_ID;
}

export function sanitizeHexColor(value: unknown, fallback = '#0f766e'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function isValidHexColor(value: unknown): boolean {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeCustomThemeColors(
  value: Partial<Record<keyof CustomThemeColors, unknown>> | null | undefined
): CustomThemeColors {
  return {
    primary: sanitizeHexColor(value?.primary, DEFAULT_CUSTOM_COLORS.primary),
    secondary: sanitizeHexColor(value?.secondary, DEFAULT_CUSTOM_COLORS.secondary),
    background: sanitizeHexColor(value?.background, DEFAULT_CUSTOM_COLORS.background),
  };
}

export function normalizeThemeSettings(
  value:
    | {
        mode?: unknown;
        colorScheme?: unknown;
        custom?: Partial<Record<keyof CustomThemeColors, unknown>> | null;
        customPrimary?: unknown;
        customSecondary?: unknown;
        customBackground?: unknown;
      }
    | string
    | null
    | undefined
): ThemeSettings {
  if (!value) {
    return {
      mode: DEFAULT_COLOR_SCHEME_ID,
      custom: { ...DEFAULT_CUSTOM_COLORS },
    };
  }
  if (typeof value === 'string') {
    return {
      mode: normalizeColorSchemeId(value),
      custom: { ...DEFAULT_CUSTOM_COLORS },
    };
  }
  const mode = normalizeColorSchemeId(value.mode ?? value.colorScheme);
  const custom = normalizeCustomThemeColors({
    primary: value.custom?.primary ?? value.customPrimary,
    secondary: value.custom?.secondary ?? value.customSecondary,
    background: value.custom?.background ?? value.customBackground,
  });
  return { mode, custom };
}

export function getThemeOptionLabel(mode: ColorSchemeId): string {
  return COLOR_SCHEME_OPTIONS.find((opt) => opt.id === mode)?.label ?? 'Default';
}

export function getThemeAccentColor(theme: ThemeSettings): string {
  if (theme.mode === 'custom') {
    return sanitizeHexColor(theme.custom.primary, DEFAULT_CUSTOM_COLORS.primary);
  }
  if (theme.mode === 'dark') {
    return '#0f766e';
  }
  return DEFAULT_CUSTOM_COLORS.primary;
}

export function getThemeMetaColor(theme: ThemeSettings): string {
  if (theme.mode === 'dark') {
    return DARK_THEME_COLORS.background;
  }
  if (theme.mode === 'custom') {
    return sanitizeHexColor(theme.custom.primary, DEFAULT_CUSTOM_COLORS.primary);
  }
  return DEFAULT_CUSTOM_COLORS.primary;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = sanitizeHexColor(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(rgb.r), clamp(rgb.g), clamp(rgb.b)]
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkColor(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.22;
}

export function getContrastTextColor(backgroundHex: string): string {
  const whiteRatio = getContrastRatio(backgroundHex, '#ffffff');
  const darkRatio = getContrastRatio(backgroundHex, '#0f172a');
  return whiteRatio >= darkRatio ? '#ffffff' : '#0f172a';
}

export interface ComputedThemeVariables {
  tone: 'light' | 'dark';
  vars: Record<string, string>;
}

/**
 * Generates CSS custom properties for a theme.
 * Default returns an empty variable map so stock Tailwind styling renders untouched.
 */
export function buildCustomThemeCssVariables(
  customInput: CustomThemeColors
): ComputedThemeVariables {
  const primary = sanitizeHexColor(customInput.primary, DEFAULT_CUSTOM_COLORS.primary);
  const secondary = sanitizeHexColor(
    customInput.secondary,
    DEFAULT_CUSTOM_COLORS.secondary
  );
  const background = sanitizeHexColor(
    customInput.background,
    DEFAULT_CUSTOM_COLORS.background
  );
  const darkBg = isDarkColor(background);

  const surface = darkBg
    ? mixHex(background, '#ffffff', 0.07)
    : mixHex(background, '#ffffff', 0.9);
  const surfaceAlt = darkBg
    ? mixHex(background, '#ffffff', 0.12)
    : mixHex(background, '#0f172a', 0.055);
  const surfaceHover = darkBg
    ? mixHex(background, '#ffffff', 0.18)
    : mixHex(background, '#0f172a', 0.1);
  const border = darkBg
    ? mixHex(background, '#ffffff', 0.16)
    : mixHex(background, '#0f172a', 0.13);
  const borderSubtle = darkBg
    ? mixHex(background, '#ffffff', 0.11)
    : mixHex(background, '#0f172a', 0.08);
  const text = darkBg ? '#f8fafc' : '#0f172a';
  const textSoft = darkBg ? '#cbd5e1' : '#334155';
  const textMuted = darkBg ? '#94a3b8' : '#64748b';
  const textSubtle = darkBg ? '#64748b' : '#94a3b8';

  const primaryHover = isDarkColor(primary)
    ? mixHex(primary, '#ffffff', 0.14)
    : mixHex(primary, '#000000', 0.16);
  const primaryText = getContrastTextColor(primary);
  const primarySoft = darkBg
    ? mixHex(background, primary, 0.24)
    : mixHex('#ffffff', primary, 0.11);
  const primarySoftHover = darkBg
    ? mixHex(background, primary, 0.34)
    : mixHex('#ffffff', primary, 0.18);
  const primaryBorder = darkBg
    ? mixHex(background, primary, 0.45)
    : mixHex('#ffffff', primary, 0.35);
  // Ensure primary-colored text stays readable on the chosen background
  const primaryInk =
    getContrastRatio(primary, surface) >= 4.2
      ? primary
      : darkBg
        ? mixHex(primary, '#ffffff', 0.48)
        : mixHex(primary, '#000000', 0.35);

  const secondaryHover = isDarkColor(secondary)
    ? mixHex(secondary, '#ffffff', 0.14)
    : mixHex(secondary, '#000000', 0.14);
  const secondaryText = getContrastTextColor(secondary);

  return {
    tone: darkBg ? 'dark' : 'light',
    vars: {
      '--app-bg': background,
      '--app-surface': surface,
      '--app-surface-translucent': darkBg
        ? `rgba(${hexToRgb(surface).r}, ${hexToRgb(surface).g}, ${hexToRgb(surface).b}, 0.94)`
        : `rgba(${hexToRgb(surface).r}, ${hexToRgb(surface).g}, ${hexToRgb(surface).b}, 0.95)`,
      '--app-surface-alt': surfaceAlt,
      '--app-surface-hover': surfaceHover,
      '--app-border': border,
      '--app-border-subtle': borderSubtle,
      '--app-text': text,
      '--app-text-soft': textSoft,
      '--app-text-muted': textMuted,
      '--app-text-subtle': textSubtle,
      '--app-primary': primary,
      '--app-primary-hover': primaryHover,
      '--app-primary-text': primaryText,
      '--app-primary-soft': primarySoft,
      '--app-primary-soft-hover': primarySoftHover,
      '--app-primary-border': primaryBorder,
      '--app-primary-ink': primaryInk,
      '--app-secondary': secondary,
      '--app-secondary-hover': secondaryHover,
      '--app-secondary-text': secondaryText,
      '--app-ring': primary,
    },
  };
}

export const MANAGED_THEME_CSS_VARS = [
  '--app-bg',
  '--app-surface',
  '--app-surface-translucent',
  '--app-surface-alt',
  '--app-surface-hover',
  '--app-border',
  '--app-border-subtle',
  '--app-text',
  '--app-text-soft',
  '--app-text-muted',
  '--app-text-subtle',
  '--app-primary',
  '--app-primary-hover',
  '--app-primary-text',
  '--app-primary-soft',
  '--app-primary-soft-hover',
  '--app-primary-border',
  '--app-primary-ink',
  '--app-secondary',
  '--app-secondary-hover',
  '--app-secondary-text',
  '--app-ring',
] as const;

export function applyThemeToDocument(theme: ThemeSettings): void {
  const root = document.documentElement;
  for (const prop of MANAGED_THEME_CSS_VARS) {
    root.style.removeProperty(prop);
  }

  root.dataset.colorScheme = theme.mode;

  if (theme.mode === 'dark') {
    root.dataset.themeTone = 'dark';
  } else if (theme.mode === 'custom') {
    const { tone, vars } = buildCustomThemeCssVariables(theme.custom);
    root.dataset.themeTone = tone;
    for (const [prop, val] of Object.entries(vars)) {
      root.style.setProperty(prop, val);
    }
  } else {
    root.dataset.themeTone = 'light';
  }

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.content = getThemeMetaColor(theme);
  }
}

export function readStoredThemeSettings(): ThemeSettings {
  try {
    const raw = localStorage.getItem(BRANDING_THEME_SETTINGS_STORAGE_KEY);
    if (raw) {
      return normalizeThemeSettings(JSON.parse(raw));
    }
    const legacyScheme = localStorage.getItem(BRANDING_COLOR_SCHEME_STORAGE_KEY);
    return normalizeThemeSettings(legacyScheme);
  } catch {
    return {
      mode: DEFAULT_COLOR_SCHEME_ID,
      custom: { ...DEFAULT_CUSTOM_COLORS },
    };
  }
}

export function writeStoredThemeSettings(theme: ThemeSettings): void {
  try {
    localStorage.setItem(
      BRANDING_THEME_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        mode: theme.mode,
        custom: normalizeCustomThemeColors(theme.custom),
      })
    );
    localStorage.setItem(BRANDING_COLOR_SCHEME_STORAGE_KEY, theme.mode);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
