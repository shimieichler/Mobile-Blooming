import type { TextStyle, ViewStyle } from 'react-native';

/**
 * Direction-aware style helpers. The app owns layout direction (Yiddish = RTL) instead of the
 * native I18nManager flag, so React Native's own start/end props must NOT be used — they follow
 * the native flag, which we keep pinned to LTR. Everything here resolves to physical left/right.
 */
export type Rtl = {
  isRTL: boolean;
  /** Main-axis row that reads in the language's direction. */
  row: ViewStyle;
  /** Row that reads against the language's direction (rarely needed). */
  rowReverse: ViewStyle;
  /** Cross-axis alignment to the leading / trailing edge (for children of a column). */
  alignStart: 'flex-start' | 'flex-end';
  alignEnd: 'flex-start' | 'flex-end';
  /** Text alignment to the leading / trailing edge. */
  textStart: TextStyle['textAlign'];
  textEnd: TextStyle['textAlign'];
  text: TextStyle;
  margin: (v: { start?: number; end?: number }) => ViewStyle;
  padding: (v: { start?: number; end?: number }) => ViewStyle;
  /** Absolute positioning offsets from the leading / trailing edge. */
  position: (v: { start?: number; end?: number }) => ViewStyle;
  border: (v: { startWidth?: number; endWidth?: number; startColor?: string; endColor?: string }) => ViewStyle;
  radius: (v: { topStart?: number; topEnd?: number; bottomStart?: number; bottomEnd?: number }) => ViewStyle;
  /** Horizontal translate in the reading direction (positive = towards the trailing edge). */
  translateX: (px: number) => number;
};

export function createRtl(isRTL: boolean): Rtl {
  const pick = <T>(start: T | undefined, end: T | undefined): { left?: T; right?: T } =>
    isRTL ? { left: end, right: start } : { left: start, right: end };
  const strip = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

  return {
    isRTL,
    row: { flexDirection: isRTL ? 'row-reverse' : 'row' },
    rowReverse: { flexDirection: isRTL ? 'row' : 'row-reverse' },
    alignStart: isRTL ? 'flex-end' : 'flex-start',
    alignEnd: isRTL ? 'flex-start' : 'flex-end',
    textStart: isRTL ? 'right' : 'left',
    textEnd: isRTL ? 'left' : 'right',
    text: { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
    margin: ({ start, end }) => {
      const p = pick(start, end);
      return strip({ marginLeft: p.left, marginRight: p.right });
    },
    padding: ({ start, end }) => {
      const p = pick(start, end);
      return strip({ paddingLeft: p.left, paddingRight: p.right });
    },
    position: ({ start, end }) => strip(pick(start, end)),
    border: ({ startWidth, endWidth, startColor, endColor }) => {
      const w = pick(startWidth, endWidth);
      const col = pick(startColor, endColor);
      return strip({ borderLeftWidth: w.left, borderRightWidth: w.right, borderLeftColor: col.left, borderRightColor: col.right });
    },
    radius: ({ topStart, topEnd, bottomStart, bottomEnd }) => {
      const t = pick(topStart, topEnd);
      const b = pick(bottomStart, bottomEnd);
      return strip({ borderTopLeftRadius: t.left, borderTopRightRadius: t.right, borderBottomLeftRadius: b.left, borderBottomRightRadius: b.right });
    },
    translateX: (px) => (isRTL ? -px : px),
  };
}
