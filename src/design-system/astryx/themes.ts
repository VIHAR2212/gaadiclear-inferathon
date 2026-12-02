export type AstryxThemeId = "neutral" | "matcha" | "butter" | "stone" | "chocolate";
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
  neutral: defineTheme({
    id: "neutral",
    label: "Neutral",
    swatch: ["#111111", "#FFFFFF"],
    tokens: {
      "--ax-canvas": ["#F8F9FA", "#000000"],
      "--ax-surface": ["#FFFFFF", "#0A0A0A"],
      "--ax-surface-subtle": ["#F1F3F5", "#111111"],
      "--ax-surface-hover": ["#E9ECEF", "#1A1A1A"],
      "--ax-border": ["#E2E6EA", "#222222"],
      "--ax-border-strong": ["#C7CFD6", "#333333"],
      "--ax-text-primary": ["#111418", "#FFFFFF"],
      "--ax-text-secondary": ["#444C56", "#A3A3A3"],
      "--ax-text-muted": ["#656E78", "#737373"],
      "--ax-accent": ["#111418", "#FFFFFF"],
      "--ax-accent-hover": ["#292F36", "#E5E5E5"],
      "--ax-accent-fg": ["#FFFFFF", "#000000"],
      "--ax-accent-subtle": ["#EDF0F3", "#1A1A1A"],
      "--ax-positive": ["#15803D", "#10B981"],
      "--ax-positive-subtle": ["#ECFDF5", "#052E1F"],
      "--ax-warning": ["#B45309", "#F59E0B"],
      "--ax-warning-subtle": ["#FFFBEB", "#291C05"],
      "--ax-danger": ["#B91C1C", "#F43F5E"],
      "--ax-danger-subtle": ["#FEF2F2", "#2C0B12"],
      "--ax-focus-ring": ["#111418", "#FFFFFF"],
    },
  }),
  matcha: defineTheme({
    id: "matcha",
    label: "Matcha",
    swatch: ["#1F6F54", "#6EE7B7"],
    tokens: {
      "--ax-canvas": ["#F4F7F4", "#0A110E"],
      "--ax-surface": ["#FFFFFF", "#111A16"],
      "--ax-surface-subtle": ["#EBF2EC", "#17241E"],
      "--ax-surface-hover": ["#DFEAE1", "#1F3028"],
      "--ax-border": ["#D5E2D8", "#24382F"],
      "--ax-border-strong": ["#B1C9B7", "#355144"],
      "--ax-text-primary": ["#102019", "#EEF6F1"],
      "--ax-text-secondary": ["#385044", "#B2C8BC"],
      "--ax-text-muted": ["#577063", "#84A091"],
      "--ax-accent": ["#1B654B", "#4ADE80"],
      "--ax-accent-hover": ["#144F3A", "#86EFAC"],
      "--ax-accent-fg": ["#FFFFFF", "#081C13"],
      "--ax-accent-subtle": ["#E3F1EA", "#132B21"],
      "--ax-positive": ["#15803D", "#4ADE80"],
      "--ax-positive-subtle": ["#E8F7EE", "#0C291B"],
      "--ax-warning": ["#B45309", "#FBBF24"],
      "--ax-warning-subtle": ["#FEF8E8", "#2B210B"],
      "--ax-danger": ["#B91C1C", "#FB7185"],
      "--ax-danger-subtle": ["#FDEEEE", "#2E1216"],
      "--ax-focus-ring": ["#1B654B", "#4ADE80"],
    },
  }),
  butter: defineTheme({
    id: "butter",
    label: "Butter",
    swatch: ["#9A6700", "#FCD34D"],
    tokens: {
      "--ax-canvas": ["#FAF8F2", "#12100B"],
      "--ax-surface": ["#FFFFFF", "#1A1710"],
      "--ax-surface-subtle": ["#F4EFE2", "#242016"],
      "--ax-surface-hover": ["#EAE2CE", "#2F2A1D"],
      "--ax-border": ["#E4DAC2", "#352F21"],
      "--ax-border-strong": ["#CBBD9C", "#4E4530"],
      "--ax-text-primary": ["#1F1A0F", "#FAF6EB"],
      "--ax-text-secondary": ["#544933", "#CFC5AE"],
      "--ax-text-muted": ["#75684E", "#A3977E"],
      "--ax-accent": ["#8F5E00", "#F5C451"],
      "--ax-accent-hover": ["#734B00", "#FBD77C"],
      "--ax-accent-fg": ["#FFFFFF", "#1C1505"],
      "--ax-accent-subtle": ["#F7EED7", "#2B2311"],
      "--ax-positive": ["#15803D", "#34D399"],
      "--ax-positive-subtle": ["#ECFDF5", "#0E291D"],
      "--ax-warning": ["#A16207", "#FBBF24"],
      "--ax-warning-subtle": ["#FEF7E0", "#2F240A"],
      "--ax-danger": ["#B91C1C", "#FB7185"],
      "--ax-danger-subtle": ["#FEF2F2", "#2E1216"],
      "--ax-focus-ring": ["#8F5E00", "#F5C451"],
    },
  }),
  stone: defineTheme({
    id: "stone",
    label: "Stone",
    swatch: ["#44403C", "#D6D3D1"],
    tokens: {
      "--ax-canvas": ["#F5F5F4", "#0E0D0C"],
      "--ax-surface": ["#FFFFFF", "#171614"],
      "--ax-surface-subtle": ["#ECEAE7", "#201E1C"],
      "--ax-surface-hover": ["#E2DFDB", "#2B2825"],
      "--ax-border": ["#DDD9D4", "#302D2A"],
      "--ax-border-strong": ["#C1BBB4", "#47423D"],
      "--ax-text-primary": ["#1C1917", "#F5F5F4"],
      "--ax-text-secondary": ["#524C47", "#C2BCB6"],
      "--ax-text-muted": ["#716A64", "#968F88"],
      "--ax-accent": ["#292524", "#E7E5E4"],
      "--ax-accent-hover": ["#44403C", "#D6D3D1"],
      "--ax-accent-fg": ["#FAFAF9", "#141210"],
      "--ax-accent-subtle": ["#EAE7E4", "#25221F"],
      "--ax-positive": ["#15803D", "#34D399"],
      "--ax-positive-subtle": ["#ECFDF5", "#0C291D"],
      "--ax-warning": ["#B45309", "#FBBF24"],
      "--ax-warning-subtle": ["#FFFBEB", "#2B210B"],
      "--ax-danger": ["#B91C1C", "#FB7185"],
      "--ax-danger-subtle": ["#FEF2F2", "#2D1116"],
      "--ax-focus-ring": ["#292524", "#E7E5E4"],
    },
  }),
  chocolate: defineTheme({
    id: "chocolate",
    label: "Chocolate",
    swatch: ["#6B3E26", "#E6A984"],
    tokens: {
      "--ax-canvas": ["#F9F5F2", "#120D0B"],
      "--ax-surface": ["#FFFFFF", "#1B1411"],
      "--ax-surface-subtle": ["#F2EAE4", "#251C18"],
      "--ax-surface-hover": ["#E7DBD2", "#312520"],
      "--ax-border": ["#E2D5CB", "#382A24"],
      "--ax-border-strong": ["#C8B4A6", "#523E35"],
      "--ax-text-primary": ["#211611", "#FAF2ED"],
      "--ax-text-secondary": ["#594338", "#D1BCB1"],
      "--ax-text-muted": ["#785F52", "#A38B7E"],
      "--ax-accent": ["#6B3E26", "#E6A984"],
      "--ax-accent-hover": ["#54301D", "#F0BEA0"],
      "--ax-accent-fg": ["#FFFFFF", "#1D110A"],
      "--ax-accent-subtle": ["#F3E6DD", "#2D1E17"],
      "--ax-positive": ["#15803D", "#34D399"],
      "--ax-positive-subtle": ["#ECFDF5", "#0C291D"],
      "--ax-warning": ["#B45309", "#FBBF24"],
      "--ax-warning-subtle": ["#FFFBEB", "#2B210B"],
      "--ax-danger": ["#B91C1C", "#FB7185"],
      "--ax-danger-subtle": ["#FEF2F2", "#2E1216"],
      "--ax-focus-ring": ["#6B3E26", "#E6A984"],
    },
  }),
};

export const ASTRYX_THEME_LIST: readonly AstryxThemeDefinition[] = [
  ASTRYX_THEMES.neutral,
  ASTRYX_THEMES.matcha,
  ASTRYX_THEMES.butter,
  ASTRYX_THEMES.stone,
  ASTRYX_THEMES.chocolate,
];

/**
 * Resolves a theme's CSS custom properties for the selected color mode
 * and applies them directly to the document root at paint time.
 */
export function resolveThemeTokens(
  themeId: AstryxThemeId,
  mode: AstryxColorMode
): Record<string, string> {
  const theme = ASTRYX_THEMES[themeId] || ASTRYX_THEMES.neutral;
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
