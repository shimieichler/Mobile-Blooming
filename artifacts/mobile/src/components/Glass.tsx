import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export type Behind = React.ComponentProps<typeof BlurView>['blurTarget'];

/** Android blurs only what it is told is behind the glass, and only from Android 12. */
const FROSTED = Platform.OS === 'android' && Number(Platform.Version) >= 31;
/** Without a blur the photo would show through sharp, so the glass hides more of it. */
const CLEAR = Platform.OS === 'android' && !FROSTED;
const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** Light caught along the top of the pane. */
const EDGE = 'inset 0px 1px 2px rgba(255,255,255,0.35), inset 0px -1px 2px rgba(255,255,255,0.12)';

/** A pane of glass over a photo: Apple's Liquid Glass where the phone has it, else a blur with a bright edge. `tint` is its colour, and how much of the photo it hides; `behind` is the BlurTargetView with the photo, for Android. */
export function Glass({ behind, tint, dark, radius, style, children }: { behind: Behind; tint: string; dark: boolean; radius: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (LIQUID)
    return (
      <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} tintColor={tint} style={[{ borderRadius: radius }, style]}>
        {children}
      </GlassView>
    );
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      {CLEAR ? <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(43,17,41,0.6)' : 'rgba(249,243,248,0.7)' }]} /> : <BlurView intensity={FROSTED ? 60 : 40} tint={dark ? 'dark' : 'light'} blurMethod={FROSTED ? 'dimezisBlurViewSdk31Plus' : 'none'} blurTarget={behind} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, borderRadius: radius, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)', ...(Platform.OS === 'android' ? { boxShadow: EDGE } : {}) }]} />
      {children}
    </View>
  );
}
