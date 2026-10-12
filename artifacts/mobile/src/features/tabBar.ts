import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** iOS 26+: system Liquid Glass tab bar via NativeTabs. Everywhere else: our floating pill. */
export const NATIVE_TABS = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** Height of the floating pill (without the safe-area gap below it). */
export const PILL_HEIGHT = 64;
export const PILL_MARGIN = 12;

/**
 * Extra bottom padding tab screens need so scroll content clears the floating bar.
 * With NativeTabs UIKit folds the bar into the safe area, so nothing extra is needed.
 */
export function useTabContentInset(): number {
  const insets = useSafeAreaInsets();
  if (NATIVE_TABS) return 0;
  return PILL_HEIGHT + PILL_MARGIN + Math.max(insets.bottom, PILL_MARGIN);
}
