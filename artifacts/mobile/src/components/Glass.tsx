import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** A pane of glass over a photo: Apple's Liquid Glass where the phone has it, else a blur with a bright edge. `tint` is its colour, and how much of the photo it hides. */
export function Glass({ tint, dark, radius, style, children }: { tint: string; dark: boolean; radius: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (LIQUID)
    return (
      <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} tintColor={tint} style={[{ borderRadius: radius }, style]}>
        {children}
      </GlassView>
    );
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <BlurView intensity={40} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, borderRadius: radius, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)' }]} />
      {children}
    </View>
  );
}
