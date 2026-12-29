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
  bg: '#F5F5F7',
  card: '#FDFDFD',
  success: '#1B7F4D',
  warning: '#B7791F',
  danger: '#B23A48',
  red: '#C62839',
  info: '#2F6DB5',
  tooltip: '#2B1129',
};

export const dark = {
  text: '#F3EEF2',
  textMuted: '#A399A3',
  border: '#3A2F39',
  bg: '#150F14',
  card: '#1E151C',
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

/** The web's depth (index.css): sections stand off the page, fields are pressed in, pills and rows are raised. */
export type Surface = { backgroundColor: string; backgroundImage?: string; boxShadow: string; borderWidth: number; borderColor: string };
export type Depth = { card: Surface; row: Surface; pill: Surface; main: Surface; danger: Surface; field: Surface; well: Surface; bar: Surface; pillText: string };
export const lightDepth: Depth = {
  card: { backgroundColor: '#FDFDFD', backgroundImage: 'linear-gradient(160deg, #ffffff, #f9f9fa)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', boxShadow: 'inset 0px -2px 4px -2px rgba(44,40,54,0.12), 0px 0px 1px rgba(44,40,54,0.3), 0px 2px 4px rgba(26,23,33,0.07), 0px 14px 24px -14px rgba(26,23,33,0.32)' },
  row: { backgroundColor: '#FBFBFC', backgroundImage: 'linear-gradient(180deg, #ffffff, #f6f6f8)', borderWidth: 0, borderColor: 'transparent', boxShadow: 'inset 0px 1px 0px #ffffff, inset 0px -2px 4px -2px rgba(44,40,54,0.22), 0px 0px 1px rgba(44,40,54,0.3), 0px 1px 2px rgba(26,23,33,0.16), 0px 4px 6px -2px rgba(26,23,33,0.26)' },
  pill: { backgroundColor: '#F2F2F4', backgroundImage: 'linear-gradient(180deg, #ffffff, #f1f1f4 55%, #e4e4e8)', borderWidth: 1, borderColor: '#B0A7AF', boxShadow: 'inset 0px 1px 0px #ffffff, inset 0px -3px 5px -2px rgba(44,40,54,0.28), 0px 2px 3px rgba(26,23,33,0.18), 0px 7px 11px -5px rgba(26,23,33,0.42)' },
  main: { backgroundColor: '#5A2654', backgroundImage: 'linear-gradient(180deg, #9b5093, #5a2654)', borderWidth: 1, borderColor: '#4A1F46', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.4), inset 0px -3px 5px -2px rgba(0,0,0,0.4), 0px 2px 3px rgba(26,23,33,0.25), 0px 8px 13px -6px rgba(26,23,33,0.55)' },
  danger: { backgroundColor: '#FBECEE', backgroundImage: 'linear-gradient(180deg, #ffffff, #fdeef0 55%, #f9dade)', borderWidth: 1, borderColor: '#D0606D', boxShadow: 'inset 0px 1px 0px #ffffff, inset 0px -3px 5px -2px rgba(44,40,54,0.2), 0px 2px 3px rgba(26,23,33,0.18), 0px 7px 11px -5px rgba(26,23,33,0.4)' },
  field: { backgroundColor: 'rgba(255,255,255,0.6)', borderWidth: 1, borderColor: 'rgba(44,40,54,0.42)', boxShadow: 'inset 0px 2px 4px rgba(26,23,33,0.26), 0px 1px 0px #ffffff' },
  well: { backgroundColor: 'rgba(44,40,54,0.07)', borderWidth: 0, borderColor: 'transparent', boxShadow: 'inset 0px 2px 4px rgba(26,23,33,0.26), 0px 1px 0px #ffffff' },
  bar: { backgroundColor: 'rgba(253,253,253,0.94)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', boxShadow: '0px 2px 6px rgba(26,23,33,0.16), 0px 14px 28px -12px rgba(26,23,33,0.45)' },
  pillText: '#5A2254',
};
export const darkDepth: Depth = {
  card: { backgroundColor: '#1E151C', backgroundImage: 'linear-gradient(160deg, #33292f, #241a22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', boxShadow: 'inset 0px -2px 4px -2px rgba(0,0,0,0.4), 0px 2px 4px rgba(0,0,0,0.3), 0px 16px 28px -14px rgba(0,0,0,0.8)' },
  row: { backgroundColor: '#352B34', backgroundImage: 'linear-gradient(180deg, #402b3d, #32202f)', borderWidth: 0, borderColor: 'transparent', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.17), inset 0px -2px 4px -2px rgba(0,0,0,0.5), 0px 1px 2px rgba(0,0,0,0.5), 0px 3px 6px -2px rgba(0,0,0,0.8)' },
  pill: { backgroundColor: '#4A2A46', backgroundImage: 'linear-gradient(180deg, #6b3f66, #45253f)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.28), inset 0px -3px 5px -2px rgba(0,0,0,0.45), 0px 2px 4px rgba(0,0,0,0.35), 0px 9px 14px -6px rgba(0,0,0,0.7)' },
  main: { backgroundColor: '#7A3F73', backgroundImage: 'linear-gradient(180deg, #ad68a5, #6b3264)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.4), inset 0px -3px 5px -2px rgba(0,0,0,0.4), 0px 2px 4px rgba(0,0,0,0.4), 0px 9px 14px -6px rgba(0,0,0,0.8)' },
  danger: { backgroundColor: '#3C1F24', backgroundImage: 'linear-gradient(180deg, #57303a, #351a20)', borderWidth: 1, borderColor: '#D96B78', boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.2), inset 0px -3px 5px -2px rgba(0,0,0,0.45), 0px 2px 4px rgba(0,0,0,0.4)' },
  field: { backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 1, borderColor: 'rgba(235,217,232,0.4)', boxShadow: 'inset 0px 2px 5px rgba(0,0,0,0.6), 0px 1px 0px rgba(255,255,255,0.14)' },
  well: { backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 0, borderColor: 'transparent', boxShadow: 'inset 0px 2px 5px rgba(0,0,0,0.6), 0px 1px 0px rgba(255,255,255,0.12)' },
  bar: { backgroundColor: 'rgba(44,24,41,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.17)', boxShadow: '0px 2px 6px rgba(0,0,0,0.4), 0px 14px 28px -12px rgba(0,0,0,0.8)' },
  pillText: '#F3E4F1',
};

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
  depth: Depth;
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
  depth: lightDepth,
  primary: colors.plum700,
  primaryFill: colors.plum700,
  primaryPressed: colors.plum600,
  primaryDeep: colors.plum900,
  primarySoft: '#EDEBF0',
  primarySoftBorder: '#DAD5DD',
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
  depth: darkDepth,
  primary: '#D49CCE',
  primaryFill: '#5E2B59',
  primaryPressed: '#DDB0D8',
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
