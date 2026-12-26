import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** iOS 26+: system Liquid Glass tab bar via NativeTabs. Everywhere else: our floating pill. */
export const NATIVE_TABS = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** Height of the floating pill (without the safe-area gap below it). */
export const PILL_HEIGHT = 64;
export const PILL_MARGIN = 12;

/**
 * Bottom padding tab screens need so their content clears the tab bar.
 * With NativeTabs each tab's own safe area already counts the bar. iOS pads only a scroll view that comes first on
 * the screen, and ours all sit under a header, so the padding is ours to add.
 */
export function useTabContentInset(): number {
  const insets = useSafeAreaInsets();
  if (NATIVE_TABS) return insets.bottom;
  return PILL_HEIGHT + PILL_MARGIN + Math.max(insets.bottom, PILL_MARGIN);
}
