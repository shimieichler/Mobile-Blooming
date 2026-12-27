/** Typing to the Live Agent: the keyboard opens with it, and the bar always rests on top of the keyboard. */
import { ArrowUp } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type TextInputInstance } from 'react-native';
import { KeyboardController, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { IconButton, Input } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

/** Longer than a keyboard takes to open. */
const OPENED_MS = 700;

export function TypingBar({ value, onChange, onSend, disabled, open }: { value: string; onChange: (words: string) => void; onSend: () => void; disabled: boolean; /** Opens the keyboard as it appears. */ open: boolean }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const input = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!open) return;
    // Android can put the cursor in a field that has just appeared without opening the keyboard for it.
    const timer = setTimeout(() => {
      if (!input.current?.isFocused() || KeyboardController.isVisible()) return;
      input.current.blur();
      input.current.focus();
    }, OPENED_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return (
    <View style={{ ...rtl.row, alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg }}>
      <Input ref={input} value={value} onChangeText={onChange} editable={!disabled} maxLength={500} placeholder={t('guide.reply')} accessibilityLabel={t('guide.reply')} containerStyle={{ flex: 1 }} returnKeyType="send" autoFocus={open} submitBehavior="submit" onSubmitEditing={onSend} />
      <IconButton label={t('guide.send')} icon={<ArrowUp size={20} color={c.primary} />} variant="soft" disabled={!value.trim() || disabled} onPress={onSend} />
    </View>
  );
}

/**
 * The room under a bar at the bottom edge of the screen: the keyboard's own height while it is open, `closed` while it
 * is not. It follows the keyboard itself, so nothing about the page has to be measured. Only for a page that reaches
 * the bottom of the screen.
 */
export function KeyboardRoom({ closed }: { closed: number }) {
  const { height } = useReanimatedKeyboardAnimation();
  const style = useAnimatedStyle(() => ({ height: Math.max(10 - height.value, closed) }), [closed]);
  return <Animated.View style={style} />;
}
