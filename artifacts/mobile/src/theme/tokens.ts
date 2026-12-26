/** Design tokens — match the web app (guide §6.1). */
export const colors = {
  plum700: '#4A1F46',
  plum600: '#532A4F',
  plum900: '#421733',
  plum50: '#F6EEF5',
  plum100: '#EBD9E8',
  plum200: '#DDBFD9',
  blush: '#F9F3F8',
  text: '#222222',
  textMuted: '#6B6B6B',
  border: '#D7D7D7',
  bg: '#F7F7F8',
  card: '#FFFFFF',
  success: '#1B7F4D',
  warning: '#B7791F',
  danger: '#B23A48',
  red: '#C62839',
  info: '#2F6DB5',
  tooltip: '#2B1129',
};

export const dark = {
  text: '#F3EEF2',
  textMuted: '#A39AA3',
  border: '#2D272F',
  bg: '#0F0C11',
  card: '#1A161C',
};

export const radius = { pill: 999, card: 20, sheet: 28, input: 999, chip: 999, image: 14 };

export const shadow = {
  raised: {
    shadowColor: '#421733',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  floating: {
    shadowColor: '#421733',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  button: {
    shadowColor: '#421733',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
} as const;

/** A softly raised pill: light along the top edge, shade along the bottom, and a shadow under it. */
export const raisedPill = 'inset 0px 2px 2px rgba(255,255,255,0.55), inset 0px -3px 5px rgba(74,31,70,0.22), 0px 4px 8px rgba(66,23,51,0.28)';
export const raisedPillDark = 'inset 0px 1px 1px rgba(255,255,255,0.18), inset 0px -3px 5px rgba(0,0,0,0.3), 0px 4px 8px rgba(0,0,0,0.4)';
export const type = {
  font: 'Inter',
  fontYi: 'NotoSansHebrew',
  sizes: { xs: 11, sm: 13, md: 15, lg: 17, xl: 22, display: 28 },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

export type Palette = {
  isDark: boolean;
  /** Text, icons and marks. */
  primary: string;
  /** Filled buttons and chosen pills; `onPrimary` goes on it. */
  primaryFill: string;
  primaryPressed: string;
  primaryDeep: string;
  primarySoft: string;
  primarySoftBorder: string;
  text: string;
  textMuted: string;
  border: string;
  bg: string;
  card: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  tooltip: string;
  onPrimary: string;
  successSoft: string;
  warningSoft: string;
  dangerSoft: string;
  infoSoft: string;
  neutralSoft: string;
};

export const lightPalette: Palette = {
  isDark: false,
  primary: colors.plum700,
  primaryFill: colors.plum700,
  primaryPressed: colors.plum600,
  primaryDeep: colors.plum900,
  primarySoft: colors.plum50,
  primarySoftBorder: colors.plum100,
  text: colors.text,
  textMuted: colors.textMuted,
  border: colors.border,
  bg: colors.bg,
  card: colors.card,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  tooltip: colors.tooltip,
  onPrimary: '#FFFFFF',
  successSoft: '#E6F3EC',
  warningSoft: '#FAF0DC',
  dangerSoft: '#F8E4E7',
  infoSoft: '#E4EDF8',
  neutralSoft: '#EFEFF1',
};

export const darkPalette: Palette = {
  ...lightPalette,
  isDark: true,
  primary: '#BA8DB5',
  primaryFill: '#5E2B59',
  primaryPressed: '#C9A0C4',
  primaryDeep: colors.plum900,
  primarySoft: '#271A28',
  primarySoftBorder: '#432040',
  text: dark.text,
  textMuted: dark.textMuted,
  border: dark.border,
  bg: dark.bg,
  card: dark.card,
  success: '#4FB07E',
  warning: '#D9A24A',
  danger: '#D96B78',
  info: '#6F9FDC',
  onPrimary: '#FFFFFF',
  successSoft: '#1E3328',
  warningSoft: '#3A2E18',
  dangerSoft: '#3C1F24',
  infoSoft: '#1E2B3C',
  neutralSoft: '#252027',
};
