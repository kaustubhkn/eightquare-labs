/**
 * Colour values live in app/globals.css as CSS variables, once per theme.
 * This file only says which token each meaning uses:
 * - primary / baize: actions, the current place in the app, progress.
 * - positive / baize: wins and improvement.
 * - negative / flag red: flagged high-severity moves and losses. Nothing else.
 * - warning / amber: medium severity and cautions about the data.
 * - info / steel: low severity and Stockfish's suggestion.
 * - accentSecondary / plum: Maia and opponent mimic.
 */
export const semanticColors = {
  primary: "bg-warn-wash text-warn",
  positive: "bg-baize-wash text-baize",
  negative: "bg-flag-wash text-flag",
  info: "bg-steel-wash text-steel",
  accentSecondary: "bg-plum-wash text-plum",
} as const;

export const radiusScale = {
  control: "rounded-md",
  card: "rounded-lg",
  pill: "rounded",
} as const;

export const controlSizes = {
  sm: "min-h-9 px-3 py-1.5 text-xs",
  md: "min-h-11 px-4 py-2 text-sm",
} as const;

export type SemanticColor = keyof typeof semanticColors;
export type ControlSize = keyof typeof controlSizes;
