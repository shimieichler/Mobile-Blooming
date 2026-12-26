/**
 * Core UI kit (guide §6.3): pill controls, depth shadows, themed text.
 */
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, shadow, spacing, type as typeTokens, raisedPill, raisedPillDark } from '@/src/theme/tokens';

// ---------- Text ----------
type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'label';

export function T({
  variant = 'body',
  color,
  muted,
  style,
  children,
  tabular,
  ...rest
}: TextProps & { variant?: TextVariant; color?: string; muted?: boolean; tabular?: boolean }) {
  const { c, font, label, rtl } = useTheme();
  const base: TextStyle = useMemo(() => {
    switch (variant) {
      case 'display':
        return { ...font('700'), fontSize: typeTokens.sizes.display, lineHeight: 34 };
      case 'title':
        return { ...font('700'), fontSize: typeTokens.sizes.xl, lineHeight: 28 };
      case 'heading':
        return { ...font('600'), fontSize: typeTokens.sizes.lg, lineHeight: 24 };
      case 'bodyStrong':
        return { ...font('600'), fontSize: typeTokens.sizes.md, lineHeight: 22 };
      case 'small':
        return { ...font('400'), fontSize: typeTokens.sizes.sm, lineHeight: 18 };
      case 'caption':
        return { ...font('500'), fontSize: typeTokens.sizes.xs, lineHeight: 15 };
      case 'label':
        return { ...label, lineHeight: 15 };
      default:
        return { ...font('400'), fontSize: typeTokens.sizes.md, lineHeight: 22 };
    }
  }, [variant, font, label]);
  return (
    <RNText
      {...rest}
      style={[
        base,
        { color: color ?? (muted ? c.textMuted : c.text), ...rtl.text },
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

// ---------- Button ----------
type ButtonVariant = 'primary' | 'raised' | 'raisedLight' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'dangerSoft';
type ButtonSize = 'sm' | 'md' | 'lg';

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  icon,
  style,
  fullWidth,
  haptic,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  haptic?: boolean;
  accessibilityLabel?: string;
}) {
  const { c, font, rtl } = useTheme();
  const h = size === 'sm' ? 36 : size === 'lg' ? 52 : 44;
  const px = size === 'sm' ? 14 : size === 'lg' ? 24 : 18;
  const fs = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;
  const isDisabled = disabled || loading;

  const raised: ViewStyle = { boxShadow: c.isDark ? raisedPillDark : raisedPill };
  const palette = (() => {
    switch (variant) {
      case 'primary':
        return { bg: c.primaryFill, fg: c.onPrimary, border: 'transparent', shadow: shadow.button };
      // The sign-in button: a softly raised pill, and a paler one to stand beside it.
      case 'raised':
        return { bg: c.isDark ? c.primarySoftBorder : colors.plum200, fg: c.isDark ? c.primary : c.primaryPressed, border: 'transparent', shadow: raised };
      case 'raisedLight':
        return { bg: c.primarySoft, fg: c.isDark ? c.primary : c.primaryPressed, border: 'transparent', shadow: raised };
      case 'secondary':
        return { bg: c.primarySoft, fg: c.isDark ? c.primary : c.primaryPressed, border: 'transparent', shadow: null };
      case 'outline':
        return { bg: 'transparent', fg: c.text, border: c.border, shadow: null };
      case 'destructive':
        return { bg: c.danger, fg: '#FFFFFF', border: 'transparent', shadow: shadow.button };
      case 'dangerSoft':
        return { bg: c.dangerSoft, fg: c.isDark ? c.danger : colors.red, border: c.isDark ? c.danger : colors.red, shadow: null };
      default:
        return { bg: 'transparent', fg: c.isDark ? c.primary : c.primaryPressed, border: 'transparent', shadow: null };
    }
  })();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!isDisabled }}
      disabled={isDisabled}
      onPress={() => {
        if (haptic) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          height: h,
          paddingHorizontal: px,
          borderRadius: radius.pill,
          backgroundColor: palette.bg,
          borderWidth: variant === 'outline' || variant === 'dangerSoft' ? 1 : 0,
          borderColor: palette.border,
          ...rtl.row,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: isDisabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          alignSelf: fullWidth ? 'stretch' : rtl.alignStart,
        },
        palette.shadow && !pressed ? palette.shadow : null,
        variant === 'primary' || variant === 'destructive'
          ? { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' }
          : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} size="small" /> : icon}
      <RNText style={[font('600'), { color: palette.fg, fontSize: fs }]} numberOfLines={1}>
        {title}
      </RNText>
    </Pressable>
  );
}

// ---------- Icon button with long-press hint ----------
export function IconButton({
  icon,
  label,
  onPress,
  size = 44,
  style,
  badge,
  variant = 'ghost',
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onPress?: () => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
  badge?: number;
  variant?: 'ghost' | 'soft' | 'primary';
  disabled?: boolean;
}) {
  const { c, rtl } = useTheme();
  const toast = useToast();
  const bg = variant === 'soft' ? c.primarySoft : variant === 'primary' ? c.primaryFill : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onLongPress={() => toast.show(label, 'hint')}
      hitSlop={6}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
        variant === 'primary' ? shadow.button : null,
        style,
      ]}
    >
      {icon}
      {badge ? (
        <View
          style={{
            position: 'absolute',
            top: 4,
            ...rtl.position({ end: 2 }),
            minWidth: 18,
            height: 18,
            paddingHorizontal: 5,
            borderRadius: 9,
            backgroundColor: c.danger,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: c.bg,
          }}
        >
          <RNText style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{badge > 99 ? '99+' : badge}</RNText>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------- Pill (selectable chip) ----------
export function Pill({
  label,
  selected,
  onPress,
  icon,
  count,
  tone = 'neutral',
  size = 'md',
  style,
  accessibilityLabel,
}: {
  label: string;
  accessibilityLabel?: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  count?: number;
  tone?: 'neutral' | 'danger';
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}) {
  const { c, font, rtl } = useTheme();
  const h = size === 'sm' ? 28 : 36;
  const bg = selected ? (tone === 'danger' ? c.danger : c.primaryFill) : c.card;
  const fg = selected ? (tone === 'danger' ? '#fff' : c.onPrimary) : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        {
          height: h,
          paddingHorizontal: size === 'sm' ? 10 : 14,
          borderRadius: radius.pill,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: selected ? 'transparent' : c.border,
          ...rtl.row,
          alignItems: 'center',
          gap: 6,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {icon}
      <RNText style={[font('500'), { color: fg, fontSize: size === 'sm' ? 12 : 13 }]}>{label}</RNText>
      {count !== undefined ? (
        <RNText
          style={[
            font('600'),
            {
              color: selected ? fg : c.textMuted,
              fontSize: 12,
              fontVariant: ['tabular-nums'],
            },
          ]}
        >
          {count}
        </RNText>
      ) : null}
    </Pressable>
  );
}

// ---------- Badge ----------
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export function Badge({
  label,
  tone = 'neutral',
  dot,
  icon,
  style,
  solid,
}: {
  label: string;
  tone?: Tone;
  dot?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  solid?: boolean;
}) {
  const { c, font, rtl } = useTheme();
  const map: Record<Tone, { bg: string; fg: string }> = {
    primary: { bg: solid ? c.primaryFill : c.primarySoft, fg: solid ? c.onPrimary : c.isDark ? c.primary : c.primaryPressed },
    success: { bg: c.successSoft, fg: c.success },
    warning: { bg: c.warningSoft, fg: c.warning },
    danger: { bg: c.dangerSoft, fg: c.danger },
    info: { bg: c.infoSoft, fg: c.info },
    neutral: { bg: c.neutralSoft, fg: c.textMuted },
  };
  const { bg, fg } = map[tone];
  return (
    <View
      style={[
        {
          ...rtl.row,
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 9,
          height: 22,
          borderRadius: radius.pill,
          backgroundColor: bg,
          alignSelf: rtl.alignStart,
        },
        style,
      ]}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.danger }} /> : null}
      {icon}
      <RNText style={[font('600'), { color: fg, fontSize: 11 }]} numberOfLines={1}>
        {label}
      </RNText>
    </View>
  );
}

// ---------- Card ----------
export function Card({
  children,
  style,
  onPress,
  padded = true,
  onLongPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  padded?: boolean;
}) {
  const { c } = useTheme();
  const base: ViewStyle = {
    backgroundColor: c.card,
    borderRadius: radius.card,
    padding: padded ? spacing.lg : 0,
    ...shadow.raised,
  };
  if (!onPress && !onLongPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [base, { transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.95 : 1 }, style]}
    >
      {children}
    </Pressable>
  );
}

// ---------- Input ----------
export function Input({
  compact,
  leading,
  trailing,
  onClear,
  style,
  containerStyle,
  multiline,
  ...props
}: TextInputProps & { ref?: React.Ref<TextInputInstance>; /** The thin one, for searching a list. */ compact?: boolean; leading?: React.ReactNode; trailing?: React.ReactNode; onClear?: () => void; containerStyle?: StyleProp<ViewStyle> }) {
  const { c, font, rtl } = useTheme();
  return (
    <View
      style={[
        {
          ...rtl.row,
          alignItems: multiline ? 'flex-start' : 'center',
          minHeight: compact ? 36 : 44,
          paddingHorizontal: compact ? 12 : 14,
          paddingVertical: multiline ? 10 : 0,
          borderRadius: multiline ? 18 : radius.input,
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.border,
          gap: 8,
        },
        containerStyle,
      ]}
    >
      {leading}
      <TextInput
        placeholderTextColor={c.textMuted}
        multiline={multiline}
        {...props}
        style={[
          font('400'),
          {
            flex: 1,
            color: c.text,
            fontSize: compact ? 14 : 15,
            paddingVertical: 0,
            ...rtl.text,
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : {}),
          },
          multiline ? { minHeight: 60, textAlignVertical: 'top' } : null,
          style,
        ]}
      />
      {onClear && props.value ? (
        <Pressable onPress={onClear} hitSlop={8} accessibilityLabel="Clear">
          <X size={16} color={c.textMuted} />
        </Pressable>
      ) : null}
      {trailing}
    </View>
  );
}

// ---------- Segmented control ----------
export function SegmentedControl<TValue extends string>({
  options,
  value,
  onChange,
  scrollable,
}: {
  options: { value: TValue; label: string; count?: number; tone?: 'danger' }[];
  value: TValue;
  onChange: (v: TValue) => void;
  scrollable?: boolean;
}) {
  const { c, font, rtl } = useTheme();
  const content = (
    <View
      style={{
        ...rtl.row,
        backgroundColor: c.neutralSoft,
        borderRadius: radius.pill,
        padding: 3,
        gap: 2,
        alignSelf: scrollable ? rtl.alignStart : 'stretch',
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[
              {
                flex: scrollable ? undefined : 1,
                height: 34,
                paddingHorizontal: scrollable ? 14 : 6,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                ...rtl.row,
                gap: 5,
                backgroundColor: active ? c.card : 'transparent',
              },
              active ? shadow.raised : null,
            ]}
          >
            <RNText
              numberOfLines={1}
              style={[font(active ? '600' : '500'), { fontSize: 13, color: active ? c.text : c.textMuted }]}
            >
              {o.label}
            </RNText>
            {o.count !== undefined && o.count > 0 ? (
              <RNText
                style={[
                  font('600'),
                  {
                    fontSize: 11,
                    fontVariant: ['tabular-nums'],
                    color: o.tone === 'danger' ? c.danger : active ? c.primary : c.textMuted,
                  },
                ]}
              >
                {o.count}
              </RNText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
  if (scrollable) {
    return (
      <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg }}>{content}</HScroll>
    );
  }
  return content;
}

// ---------- Bottom sheet ----------
export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(anim, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else {
      Animated.timing(anim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
        () => setMounted(false),
      );
    }
  }, [visible, anim]);

  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close">
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(43,17,41,0.45)', opacity: anim }]} />
      </Pressable>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: c.card,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
            paddingLeft: insets.left,
            paddingRight: insets.right,
            paddingBottom: Math.max(insets.bottom, 16),
            maxHeight: '88%',
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] }) }],
          },
          shadow.floating,
        ]}
      >
        <View style={{ alignItems: 'center', paddingTop: 10 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
        </View>
        {title ? (
          <View style={{ paddingHorizontal: spacing.xl, paddingTop: 14, paddingBottom: 6 }}>
            <T variant="heading">{title}</T>
          </View>
        ) : null}
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: 8, paddingBottom: 8 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: spacing.xl, paddingTop: 8 }}>{footer}</View> : null}
      </Animated.View>
    </Modal>
  );
}

// ---------- Sheet option row ----------
export function SheetOption({
  label,
  sub,
  onPress,
  icon,
  tone,
  selected,
}: {
  label: string;
  sub?: string;
  onPress: () => void;
  icon?: React.ReactNode;
  tone?: 'danger';
  selected?: boolean;
}) {
  const { c, rtl } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        ...rtl.row,
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: pressed || selected ? c.primarySoft : 'transparent',
      })}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong" color={tone === 'danger' ? c.danger : undefined}>
          {label}
        </T>
        {sub ? (
          <T variant="small" muted>
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

// ---------- Empty / Error / Skeleton ----------
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 32, gap: 10 }}>
      {icon ? (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: c.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 4,
          }}
        >
          {icon}
        </View>
      ) : null}
      <T variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? (
        <T variant="small" muted style={{ textAlign: 'center' }}>
          {body}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const anim = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);
  return <Animated.View style={[{ height, width, borderRadius: 10, backgroundColor: c.neutralSoft, opacity: anim }, style]} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ gap: 12, padding: spacing.lg }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i}>
          <Skeleton width="60%" />
          <Skeleton width="90%" style={{ marginTop: 10 }} height={12} />
          <Skeleton width="40%" style={{ marginTop: 8 }} height={12} />
        </Card>
      ))}
    </View>
  );
}

// ---------- Avatar ----------
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { c, font } = useTheme();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: c.primarySoftBorder,
      }}
    >
      <RNText style={[font('600'), { color: c.isDark ? c.primary : c.primaryPressed, fontSize: size * 0.38 }]}>
        {initials}
      </RNText>
    </View>
  );
}

// ---------- KV row / Section header / Divider ----------
export function KV({ label, value, onPress, trailing }: { label: string; value?: string | null; onPress?: () => void; trailing?: React.ReactNode }) {
  const { c, rtl } = useTheme();
  const inner = (
    <View style={{ ...rtl.row, alignItems: 'center', paddingVertical: 10, gap: 12 }}>
      <T variant="small" muted style={{ width: 110 }}>
        {label}
      </T>
      <T variant="body" style={{ flex: 1 }} color={onPress ? (c.isDark ? c.primary : c.primaryPressed) : undefined}>
        {value ?? '—'}
      </T>
      {trailing}
    </View>
  );
  if (!onPress) return inner;
  return <Pressable onPress={onPress}>{inner}</Pressable>;
}

export function SectionHeader({ title, action, style }: { title: string; action?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { rtl } = useTheme();
  return (
    <View
      style={[
        { ...rtl.row, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm },
        style,
      ]}
    >
      <T variant="label" muted>
        {title}
      </T>
      {action}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }, style]} />;
}

/** Horizontal row that reads in the language's direction. Use instead of ...rtl.row. */
export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  const { rtl } = useTheme();
  return <View style={[rtl.row, { alignItems: 'center', gap }, style]}>{children}</View>;
}

/** As tall as what is in it: a ScrollView otherwise gives up height to a list below it, which cuts its pills off. */
const HUG: ViewStyle = { flexGrow: 0, flexShrink: 0 };

/**
 * Horizontal scroller that starts at the leading edge in both directions.
 * In RTL the ScrollView is flipped with scaleX(-1) and each child flipped back, which is the
 * only approach that scrolls from the right on iOS, Android and web without the native RTL flag.
 */
export function HScroll({ children, contentContainerStyle, style, ...rest }: ScrollViewProps) {
  const { isRTL } = useTheme();
  const flip = isRTL ? { transform: [{ scaleX: -1 }] } : null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} {...rest} style={[HUG, style, flip]} contentContainerStyle={contentContainerStyle}>
      {isRTL ? React.Children.map(children, (child, i) => (child ? <View key={i} style={flip}>{child}</View> : null)) : children}
    </ScrollView>
  );
}

// ---------- Toast ----------
type ToastKind = 'info' | 'success' | 'error' | 'hint';
type ToastItem = { id: number; text: string; kind: ToastKind; action?: { label: string; onPress: () => void } };
const ToastContext = createContext<{ show: (text: string, kind?: ToastKind, action?: ToastItem['action']) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((text: string, kind: ToastKind = 'info', action?: ToastItem['action']) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-2), { id, text, kind, action }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), kind === 'hint' ? 1500 : action ? 4000 : 2600);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastHost items={items} />
    </ToastContext.Provider>
  );
}

function ToastHost({ items }: { items: ToastItem[] }) {
  const { c, font, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  if (!items.length) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'center', paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom + 90 }]}>
      {items.map((t) => (
        <View
          key={t.id}
          style={[
            {
              ...rtl.row,
              alignItems: 'center',
              gap: 12,
              backgroundColor: t.kind === 'error' ? c.danger : c.tooltip,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: radius.pill,
              marginTop: 8,
              maxWidth: '88%',
            },
            shadow.floating,
          ]}
        >
          <RNText style={[font('500'), { color: '#fff', fontSize: 13, flexShrink: 1 }]}>{t.text}</RNText>
          {t.action ? (
            <Pressable onPress={t.action.onPress} hitSlop={8}>
              <RNText style={[font('700'), { color: '#F6EEF5', fontSize: 13 }]}>{t.action.label}</RNText>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error('useToast outside ToastProvider');
  return v;
}

// ---------- Error state ----------
export function ErrorState({ onRetry, title, body, retryLabel }: { onRetry: () => void; title: string; body: string; retryLabel: string }) {
  return <EmptyState title={title} body={body} action={<Button title={retryLabel} variant="secondary" onPress={onRetry} />} />;
}

// ---------- Screen scaffolding ----------
/** A page. iPhone Duo puts its island, clock and tabs bar down one side, left or right: the page's colour goes under them, and what is on the page stays beside them. */
export function Screen({ children, style, edges }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; edges?: ('top' | 'bottom')[] }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const top = edges?.includes('top') ? insets.top : 0;
  return (
    <View style={[{ flex: 1, backgroundColor: c.bg, paddingTop: top }, style]}>
      {/* Margins on a page of its own, so buttons floating over the page move with it. */}
      <View style={{ flex: 1, marginLeft: insets.left, marginRight: insets.right }}>{children}</View>
    </View>
  );
}

export const press: PressableProps['style'] = ({ pressed }) => ({ opacity: pressed ? 0.7 : 1 });
