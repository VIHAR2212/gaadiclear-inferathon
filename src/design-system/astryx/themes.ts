export type AstryxThemeId = "ledger" | "highway" | "indigo" | "graphite";
export type AstryxColorMode = "light" | "dark";

export type AstryxTokenTuple = readonly [light: string, dark: string];

export interface AstryxThemeTokens {
  "--ax-canvas": AstryxTokenTuple;
  "--ax-surface": AstryxTokenTuple;
  "--ax-surface-subtle": AstryxTokenTuple;
  "--ax-surface-hover": AstryxTokenTuple;
  "--ax-border": AstryxTokenTuple;
  "--ax-border-strong": AstryxTokenTuple;
  "--ax-text-primary": AstryxTokenTuple;
  "--ax-text-secondary": AstryxTokenTuple;
  "--ax-text-muted": AstryxTokenTuple;
  "--ax-accent": AstryxTokenTuple;
  "--ax-accent-hover": AstryxTokenTuple;
  "--ax-accent-fg": AstryxTokenTuple;
  "--ax-accent-subtle": AstryxTokenTuple;
  "--ax-accent-border": AstryxTokenTuple;
  "--ax-info": AstryxTokenTuple;
  "--ax-info-hover": AstryxTokenTuple;
  "--ax-info-fg": AstryxTokenTuple;
  "--ax-info-subtle": AstryxTokenTuple;
  "--ax-info-border": AstryxTokenTuple;
  "--ax-positive": AstryxTokenTuple;
  "--ax-positive-subtle": AstryxTokenTuple;
  "--ax-positive-border": AstryxTokenTuple;
  "--ax-warning": AstryxTokenTuple;
  "--ax-warning-subtle": AstryxTokenTuple;
  "--ax-warning-border": AstryxTokenTuple;
  "--ax-danger": AstryxTokenTuple;
  "--ax-danger-subtle": AstryxTokenTuple;
  "--ax-danger-border": AstryxTokenTuple;
  "--ax-focus-ring": AstryxTokenTuple;
}

export interface AstryxThemeDefinition {
  id: AstryxThemeId;
  label: string;
  swatch: readonly [light: string, dark: string];
  tokens: AstryxThemeTokens;
}

export function defineTheme(def: AstryxThemeDefinition): AstryxThemeDefinition {
  return def;
}

const RC_PAPER_TOKENS: AstryxThemeTokens = {
  "--ax-canvas": ["#EAE7DF", "#0E0E0D"],
  "--ax-surface": ["#FFFFFF", "#1B1B19"],
  "--ax-surface-subtle": ["#EFEDE7", "#232320"],
  "--ax-surface-hover": ["#E6E3DA", "#2C2B27"],
  "--ax-border": ["#DCD8CE", "#2C2B27"],
  "--ax-border-strong": ["#C5C0B3", "#43413B"],
  "--ax-text-primary": ["#141413", "#F3F2EE"],
  "--ax-text-secondary": ["#5C5A54", "#B4B2AA"],
  "--ax-text-muted": ["#75726A", "#8C8A82"],
  "--ax-accent": ["#C84B11", "#F0783E"],
  "--ax-accent-hover": ["#AE3F0D", "#F58F5D"],
  "--ax-accent-fg": ["#FFFFFF", "#111110"],
  "--ax-accent-subtle": ["#FDF0E9", "#2C1B12"],
  "--ax-accent-border": ["#F2C3AA", "#5E321B"],
  "--ax-info": ["#0038A8", "#1D4ED8"],
  "--ax-info-hover": ["#002C85", "#2563EB"],
  "--ax-info-fg": ["#FFFFFF", "#FFFFFF"],
  "--ax-info-subtle": ["#EFEDE7", "#232320"],
  "--ax-info-border": ["#DCD8CE", "#2C2B27"],
  "--ax-positive": ["#15613C", "#63C98F"],
  "--ax-positive-subtle": ["#EBF5EE", "#14241B"],
  "--ax-positive-border": ["#C3E0CE", "#244533"],
  "--ax-warning": ["#9A4A06", "#F2B041"],
  "--ax-warning-subtle": ["#FEF3C7", "#291F0F"],
  "--ax-warning-border": ["#EBD28C", "#4D391A"],
  "--ax-danger": ["#B42318", "#F2746B"],
  "--ax-danger-subtle": ["#FEE4E2", "#2B1514"],
  "--ax-danger-border": ["#F2BDB8", "#522624"],
  "--ax-focus-ring": ["#C84B11", "#F0783E"],
};

export const ASTRYX_THEMES: Record<AstryxThemeId, AstryxThemeDefinition> = {
  /**
   * Default Theme: RC Paper & Matte Instrument Cluster with Signal Ochre Accent
   * Warm stone canvas (#EAE7DF) + crisp paper cards (#FFFFFF) + Signal Ochre (#C84B11) in light;
   * Deep matte carbon (#0E0E0D) + elevated cluster (#1B1B19) + Signal Ochre (#F0783E) in dark.
   */
  ledger: defineTheme({
    id: "ledger",
    label: "RC Paper",
    swatch: ["#C84B11", "#F0783E"],
    tokens: RC_PAPER_TOKENS,
  }),
  highway: defineTheme({
    id: "highway",
    label: "Highway Stone",
    swatch: ["#C84B11", "#F0783E"],
    tokens: RC_PAPER_TOKENS,
  }),
  indigo: defineTheme({
    id: "indigo",
    label: "RTO Stamp",
    swatch: ["#C84B11", "#F0783E"],
    tokens: RC_PAPER_TOKENS,
  }),
  graphite: defineTheme({
    id: "graphite",
    label: "Matte Cluster",
    swatch: ["#C84B11", "#F0783E"],
    tokens: RC_PAPER_TOKENS,
  }),
};

export const ASTRYX_THEME_LIST: readonly AstryxThemeDefinition[] = [
  ASTRYX_THEMES.ledger,
  ASTRYX_THEMES.highway,
  ASTRYX_THEMES.indigo,
  ASTRYX_THEMES.graphite,
];

export function resolveThemeTokens(
  themeId: AstryxThemeId,
  mode: AstryxColorMode
): Record<string, string> {
  const theme = ASTRYX_THEMES[themeId] || ASTRYX_THEMES.ledger;
  const idx = mode === "dark" ? 1 : 0;
  const resolved: Record<string, string> = {};
  for (const [key, tuple] of Object.entries(theme.tokens)) {
    resolved[key] = tuple[idx];
  }
  return resolved;
}

export function applyAstryxThemeToDocument(themeId: AstryxThemeId, mode: AstryxColorMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.axTheme = themeId;
  root.dataset.axMode = mode;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;

  const resolved = resolveThemeTokens(themeId, mode);
  for (const [cssVar, value] of Object.entries(resolved)) {
    root.style.setProperty(cssVar, value);
  }
}
