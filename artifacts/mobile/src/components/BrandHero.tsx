import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/src/theme/tokens';

/** How far the sheet under the photo rises over it. */
export const HERO_OVERLAP = 28;

/** The brand panel of the web's sign-in: the office sign under plum. `height` includes the part the sheet covers; `dim` darkens the top for text placed there. */
export function BrandHero({ height, dim, children }: { height: number; dim?: boolean; children: React.ReactNode }) {
  return (
    <View style={{ height, backgroundColor: colors.tooltip, overflow: 'hidden' }}>
      <StatusBar style="light" />
      <Image source={require('@/assets/images/sign.png')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessible={false} />
      <LinearGradient colors={[dim ? 'rgba(66,23,51,0.72)' : 'rgba(66,23,51,0.45)', dim ? 'rgba(66,23,51,0.78)' : 'rgba(66,23,51,0.7)', colors.plum900]} locations={[0, 0.45, 0.95]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
