import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/src/theme/tokens';

/** How far the sheet under the photo rises over it. */
export const HERO_OVERLAP = 28;

/** Plum over the photo, top to bottom: under a sheet it ends solid; `dim` darkens the top for text placed there; over a whole page the photo shows all the way down. */
const SHADES = {
  sheet: { colors: ['rgba(66,23,51,0.45)', 'rgba(66,23,51,0.7)', colors.plum900], locations: [0, 0.45, 0.95] },
  dim: { colors: ['rgba(66,23,51,0.72)', 'rgba(66,23,51,0.78)', colors.plum900], locations: [0, 0.45, 0.95] },
  page: { colors: ['rgba(66,23,51,0.55)', 'rgba(66,23,51,0.4)', 'rgba(66,23,51,0.75)'], locations: [0, 0.4, 1] },
} as const;

/** The brand panel of the web's sign-in: the office sign under plum. `height` includes the part a sheet covers; without it the photo fills the page. */
export function BrandHero({ height, dim, children }: { height?: number; dim?: boolean; children: React.ReactNode }) {
  const shade = SHADES[height === undefined ? 'page' : dim ? 'dim' : 'sheet'];
  return (
    <View style={{ ...(height === undefined ? { flex: 1 } : { height }), backgroundColor: colors.tooltip, overflow: 'hidden' }}>
      <StatusBar style="light" />
      <Image source={require('@/assets/images/sign.png')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessible={false} />
      <LinearGradient colors={shade.colors} locations={shade.locations} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
