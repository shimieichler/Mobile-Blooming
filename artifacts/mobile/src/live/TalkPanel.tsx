/** What the Live Agent is doing, in one word, one colour and one movement, and the three buttons that steer it. */
import { AudioLines, Keyboard, Mic, MicOff, Pause, Play, SkipForward } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Easing, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Button, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { TALK_OVER } from './line';
import { openPhoneSettings, type StopReason } from './voice';

export type TalkState = 'connecting' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'muted' | 'paused';

const CIRCLE = 48;
const RING = 64;
const BARS = [0.45, 1, 0.65, 0.85];

/** A loop from 0 to 1 and back, still for people who asked their phone for less movement. */
function usePulse(on: boolean, ms: number) {
  const still = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on || still) {
      value.setValue(0);
      return;
    }
    const step = (toValue: number) => Animated.timing(value, { toValue, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [on, still, ms, value]);
  return value;
}

function Circle({ state, color, ink }: { state: TalkState; color: string; ink: string }) {
  const listens = state === 'listening' || state === 'hearing';
  const talks = state === 'speaking';
  const pulse = usePulse(listens || talks, talks ? 260 : state === 'hearing' ? 320 : 900);
  return (
    <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
      {listens || talks ? <Animated.View style={{ position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, backgroundColor: color, opacity: 0.22, transform: [{ scale: listens ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) : 0.95 }] }} /> : null}
      <View style={{ width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3, backgroundColor: color }}>
        {talks ? (
          BARS.map((size, i) => <Animated.View key={i} style={{ width: 4, height: 24 * size, borderRadius: 2, backgroundColor: ink, transform: [{ scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1, 0.5] : [0.6, 1.2] }) }] }} />)
        ) : listens ? (
          <Mic size={24} color={ink} />
        ) : state === 'muted' ? (
          <MicOff size={24} color={ink} />
        ) : state === 'paused' ? (
          <Pause size={22} color={ink} fill={ink} />
        ) : (
          <ActivityIndicator color={ink} />
        )}
      </View>
    </View>
  );
}

function Control({ label, main, disabled, onPress, children }: { label: string; main?: boolean; disabled?: boolean; onPress: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  const size = main ? 56 : 46;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}>
      <View style={{ width: size, height: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', ...(main ? c.depth.main : c.depth.pill) }}>{children}</View>
      <T variant="caption" color={main ? c.text : c.textMuted} numberOfLines={1}>
        {label}
      </T>
    </Pressable>
  );
}

const WHY: Partial<Record<StopReason, string>> = { idle: 'm.live.idle', limit: 'm.live.limit', hidden: 'm.live.hidden', denied: 'm.live.denied', unavailable: 'm.live.unavailable' };

export function TalkPanel({ state, why, busy, onStop, onMute, onPause, onContinue, onType, onNext }: { state: TalkState; /** Why it stopped by itself. */ why: StopReason; busy: boolean; onStop: () => void; onMute: (on: boolean) => void; onPause: () => void; onContinue: () => void; onType: () => void; onNext: () => void }) {
  const { t } = useTranslation();
  const { c, mirror, rtl } = useTheme();
  const paused = state === 'paused';
  const listens = state === 'listening' || state === 'hearing';
  const muted = state === 'muted';
  const color = listens ? c.success : muted ? c.danger : paused ? c.neutralSoft : state === 'speaking' ? c.primary : c.primarySoftBorder;
  const ink = listens || muted || state === 'speaking' ? (c.isDark ? '#14101A' : '#FFFFFF') : paused ? c.textMuted : c.primary;
  const words = listens ? c.success : muted ? c.danger : paused ? c.textMuted : c.primary;
  const hint = t(paused ? (WHY[why] ?? 'm.live.pausedHint') : state === 'speaking' && TALK_OVER ? 'm.live.speakingOver' : `m.live.${state}Hint`);
  // The circle does what the line under the word says; while it listens there is nothing to press.
  const press = state === 'speaking' ? onStop : paused && !busy ? onContinue : muted ? () => onMute(false) : undefined;
  return (
    <View style={{ gap: 10, paddingHorizontal: spacing.lg }}>
      <Pressable onPress={press} disabled={!press} accessibilityRole={press ? 'button' : 'text'} accessibilityLiveRegion="polite" accessibilityLabel={`${t(`m.live.${state}`)}. ${hint}`} style={{ ...rtl.row, alignItems: 'center', gap: 10 }}>
        <Circle state={state} color={color} ink={ink} />
        <View style={{ flex: 1 }}>
          <T variant="heading" color={words}>
            {t(`m.live.${state}`)}
          </T>
          <T variant="small" muted>
            {hint}
          </T>
        </View>
      </Pressable>
      {paused && why === 'denied' ? <Button title={t('m.common.openSettings')} size="sm" variant="raised" fullWidth onPress={openPhoneSettings} /> : null}
      <View style={{ ...rtl.row, alignItems: 'flex-end' }}>
        <Control label={t('m.live.type')} disabled={busy} onPress={onType}>
          <Keyboard size={21} color={c.text} />
        </Control>
        {paused ? (
          <Control main label={t('m.live.continue')} disabled={busy} onPress={onContinue}>
            <Play size={24} color={c.primary} fill={c.primary} style={mirror} />
          </Control>
        ) : listens ? (
          <Control main label={t('m.live.mute')} disabled={busy} onPress={() => onMute(true)}>
            <MicOff size={24} color={c.primary} />
          </Control>
        ) : muted ? (
          <Control main label={t('m.live.unmute')} disabled={busy} onPress={() => onMute(false)}>
            <Mic size={24} color={c.primary} />
          </Control>
        ) : (
          <Control main label={t('m.live.pause')} disabled={busy} onPress={onPause}>
            <Pause size={24} color={c.primary} fill={c.primary} />
          </Control>
        )}
        <Control label={t('m.live.next')} disabled={busy} onPress={onNext}>
          <SkipForward size={21} color={c.text} style={mirror} />
        </Control>
      </View>
    </View>
  );
}

/** The way back from typing. */
export function BackToTalking({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, flex: 1, paddingVertical: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 8, ...c.depth.pill, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <AudioLines size={20} color={c.depth.pillText} />
      <T variant="bodyStrong" color={c.depth.pillText}>
        {t('m.live.back')}
      </T>
    </Pressable>
  );
}
