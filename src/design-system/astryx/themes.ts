export type AstryxThemeId = "obsidian" | "ledger" | "highway" | "indigo" | "graphite";
export type AstryxColorMode = "light" | "dark";

/**
 * Astryx-style [light, dark] token tuple architecture.
 * Each semantic token resolves at paint time via CSS custom properties
 * without forcing full React tree style recalculations.
 */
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
  "--ax-positive": AstryxTokenTuple;
  "--ax-positive-subtle": AstryxTokenTuple;
  "--ax-warning": AstryxTokenTuple;
  "--ax-warning-subtle": AstryxTokenTuple;
  "--ax-danger": AstryxTokenTuple;
  "--ax-danger-subtle": AstryxTokenTuple;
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

export const ASTRYX_THEMES: Record<AstryxThemeId, AstryxThemeDefinition> = {
  /**
   * Flagship Theme: Obsidian CarPlay
   * Pure #000000 pitch-black canvas, layered obsidian glass surfaces (#090B0E),
   * and luminous emerald (#10B981) accents inspired by CRED, Linear, and Apple CarPlay.
   */
  obsidian: defineTheme({
    id: "obsidian",
    label: "Obsidian Pitch",
    swatch: ["#059669", "#10B981"],
    tokens: {
      "--ax-canvas": ["#F7F8FA", "#000000"],
      "--ax-surface": ["#FFFFFF", "#090B0E"],
      "--ax-surface-subtle": ["#F1F3F6", "#111418"],
      "--ax-surface-hover": ["#E7EBF0", "#161A20"],
      "--ax-border": ["#E2E6EC", "#1D2128"],
      "--ax-border-strong": ["#C7CDD7", "#2F3540"],
      "--ax-text-primary": ["#0E1116", "#F8FAFC"],
      "--ax-text-secondary": ["#454D59", "#B4BCC8"],
      "--ax-text-muted": ["#697382", "#7C8594"],
      "--ax-accent": ["#059669", "#10B981"],
      "--ax-accent-hover": ["#047857", "#34D399"],
      "--ax-accent-fg": ["#FFFFFF", "#021810"],
      "--ax-accent-subtle": ["#ECFDF5", "#072219"],
      "--ax-positive": ["#059669", "#34D399"],
      "--ax-positive-subtle": ["#ECFDF5", "#062118"],
      "--ax-warning": ["#B45309", "#F59E0B"],
      "--ax-warning-subtle": ["#FFFBEB", "#261A06"],
      "--ax-danger": ["#BE123C", "#FB7185"],
      "--ax-danger-subtle": ["#FFF1F2", "#280D14"],
      "--ax-focus-ring": ["#059669", "#10B981"],
    },
  }),
  /**
   * Kagaz & Rupee Ink (preserved for archival light/espresso mode compatibility)
   */
  ledger: defineTheme({
    id: "ledger",
    label: "Kagaz & Ink",
    swatch: ["#0E5A47", "#34D399"],
    tokens: {
      "--ax-canvas": ["#F7F5F0", "#111214"],
      "--ax-surface": ["#FFFFFF", "#181A1D"],
      "--ax-surface-subtle": ["#F1EEE7", "#202327"],
      "--ax-surface-hover": ["#E8E4DA", "#282C32"],
      "--ax-border": ["#E3DFD6", "#2B2F36"],
      "--ax-border-strong": ["#C8C2B6", "#3E444E"],
      "--ax-text-primary": ["#17191C", "#F2EFE9"],
      "--ax-text-secondary": ["#474B52", "#C0C4CC"],
      "--ax-text-muted": ["#6E737B", "#8B909A"],
      "--ax-accent": ["#0E5A47", "#2DD4A8"],
      "--ax-accent-hover": ["#0A4637", "#5EEAD4"],
      "--ax-accent-fg": ["#FFFFFF", "#071F18"],
      "--ax-accent-subtle": ["#EDF5F2", "#112B24"],
      "--ax-positive": ["#136F48", "#34D399"],
      "--ax-positive-subtle": ["#EEF7F2", "#0E291F"],
      "--ax-warning": ["#A14B08", "#F59E0B"],
      "--ax-warning-subtle": ["#FDF6EC", "#2B1F0B"],
      "--ax-danger": ["#B42318", "#F87171"],
      "--ax-danger-subtle": ["#FDF1F0", "#2F1517"],
      "--ax-focus-ring": ["#0E5A47", "#2DD4A8"],
    },
  }),
  /**
   * Alternative Theme: Zerodha Vermilion & Crisp Paper
   * Clean editorial white/warm-gray canvas with confident Indian fintech vermilion-rust accent.
   */
  highway: defineTheme({
    id: "highway",
    label: "Challan Vermilion",
    swatch: ["#C2410C", "#FB923C"],
    tokens: {
      "--ax-canvas": ["#F8F7F4", "#121110"],
      "--ax-surface": ["#FFFFFF", "#1A1817"],
      "--ax-surface-subtle": ["#F1EFEA", "#23201E"],
      "--ax-surface-hover": ["#E7E4DC", "#2D2926"],
      "--ax-border": ["#E4E0D8", "#302C29"],
      "--ax-border-strong": ["#CBC5B9", "#46403C"],
      "--ax-text-primary": ["#181615", "#F5F2EC"],
      "--ax-text-secondary": ["#4E4A45", "#C5BEB5"],
      "--ax-text-muted": ["#746E67", "#938B82"],
      "--ax-accent": ["#C2410C", "#FB923C"],
      "--ax-accent-hover": ["#9A3412", "#FDBA74"],
      "--ax-accent-fg": ["#FFFFFF", "#1F0D04"],
      "--ax-accent-subtle": ["#FFF4ED", "#2D190E"],
      "--ax-positive": ["#15803D", "#34D399"],
      "--ax-positive-subtle": ["#EEF7F2", "#0E291F"],
      "--ax-warning": ["#A16207", "#FBBF24"],
      "--ax-warning-subtle": ["#FEF8E8", "#2B210B"],
      "--ax-danger": ["#B91C1C", "#F87171"],
      "--ax-danger-subtle": ["#FDF1F0", "#2F1517"],
      "--ax-focus-ring": ["#C2410C", "#FB923C"],
    },
  }),
  /**
   * Alternative Theme: Ink Indigo & Cotton
   * Classic Indian fountain-pen indigo on clean cotton white.
   */
  indigo: defineTheme({
    id: "indigo",
    label: "Fountain Ink",
    swatch: ["#273B7A", "#818CF8"],
    tokens: {
      "--ax-canvas": ["#F7F7F5", "#111216"],
      "--ax-surface": ["#FFFFFF", "#181A20"],
      "--ax-surface-subtle": ["#EFEFE9", "#21242C"],
      "--ax-surface-hover": ["#E5E5DD", "#2A2E38"],
      "--ax-border": ["#E0E0D8", "#2C303B"],
      "--ax-border-strong": ["#C4C4B8", "#414756"],
      "--ax-text-primary": ["#16181F", "#F2F3F7"],
      "--ax-text-secondary": ["#474C59", "#C2C7D4"],
      "--ax-text-muted": ["#6D7280", "#8D93A3"],
      "--ax-accent": ["#273B7A", "#818CF8"],
      "--ax-accent-hover": ["#1D2D61", "#A5B4FC"],
      "--ax-accent-fg": ["#FFFFFF", "#0D1021"],
      "--ax-accent-subtle": ["#EFF1F8", "#1A1E33"],
      "--ax-positive": ["#136F48", "#34D399"],
      "--ax-positive-subtle": ["#EEF7F2", "#0E291F"],
      "--ax-warning": ["#A14B08", "#F59E0B"],
      "--ax-warning-subtle": ["#FDF6EC", "#2B1F0B"],
      "--ax-danger": ["#B42318", "#F87171"],
      "--ax-danger-subtle": ["#FDF1F0", "#2F1517"],
      "--ax-focus-ring": ["#273B7A", "#818CF8"],
    },
  }),
  /**
   * Alternative Theme: Warm Graphite Editorial
   * Ultra-minimal warm monochrome editorial with pure semantic green/amber/red status signals.
   */
  graphite: defineTheme({
    id: "graphite",
    label: "Warm Graphite",
    swatch: ["#262523", "#E5E2DC"],
    tokens: {
      "--ax-canvas": ["#F6F5F2", "#121211"],
      "--ax-surface": ["#FFFFFF", "#1A1A18"],
      "--ax-surface-subtle": ["#EEECE7", "#232320"],
      "--ax-surface-hover": ["#E4E1DA", "#2D2D29"],
      "--ax-border": ["#DFDCD4", "#2E2E2A"],
      "--ax-border-strong": ["#C5C0B6", "#45453E"],
      "--ax-text-primary": ["#1A1917", "#F3F1EC"],
      "--ax-text-secondary": ["#4F4D48", "#C4C1B8"],
      "--ax-text-muted": ["#75726B", "#918E85"],
      "--ax-accent": ["#262523", "#E5E2DC"],
      "--ax-accent-hover": ["#3D3B38", "#FFFFFF"],
      "--ax-accent-fg": ["#FFFFFF", "#141412"],
      "--ax-accent-subtle": ["#ECEAE4", "#262622"],
      "--ax-positive": ["#136F48", "#34D399"],
      "--ax-positive-subtle": ["#EEF7F2", "#0E291F"],
      "--ax-warning": ["#A14B08", "#F59E0B"],
      "--ax-warning-subtle": ["#FDF6EC", "#2B1F0B"],
      "--ax-danger": ["#B42318", "#F87171"],
      "--ax-danger-subtle": ["#FDF1F0", "#2F1517"],
      "--ax-focus-ring": ["#262523", "#E5E2DC"],
    },
  }),
};

export const ASTRYX_THEME_LIST: readonly AstryxThemeDefinition[] = [
  ASTRYX_THEMES.ledger,
  ASTRYX_THEMES.highway,
  ASTRYX_THEMES.indigo,
  ASTRYX_THEMES.graphite,
];

/**
 * Resolves a theme's CSS custom properties for the selected color mode
 * and applies them directly to the document root at paint time.
 */
export function resolveThemeTokens(
  themeId: AstryxThemeId,
  mode: AstryxColorMode
): Record<string, string> {
  const theme = ASTRYX_THEMES[themeId] || ASTRYX_THEMES.obsidian;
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
  root.style.colorScheme = mode;

  const resolved = resolveThemeTokens(themeId, mode);
  for (const [cssVar, value] of Object.entries(resolved)) {
    root.style.setProperty(cssVar, value);
  }
}
