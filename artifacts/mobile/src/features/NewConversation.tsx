/** The Inbox's "+": a call, a message or an email to a contact. Messages and emails open in the phone's own apps; only calls come back to the Inbox. */
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { Mail, MessageCircle, Phone, Plus, Search } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, BackHandler, Easing, FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/src/api';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, EmptyState, ErrorState, Input, ListSkeleton, Screen, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { keys, useContactPages } from '@/src/features/hooks';
import { useDebounced } from '@/src/features/useDebounced';
import { afterSheet } from '@/src/platform/FormModal';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import { errorKey } from '@/src/utils/errorKey';
import { formatPhone, mailtoUrl, openUrl, smsUrl } from '@/src/utils/phone';
import { GAP, ROUND, RoundButton } from '@/src/work/WorkBar';

type Way = 'call' | 'message' | 'email';
/** From the top one down to the one nearest the button. */
const WAYS = [
  { way: 'call', Icon: Phone },
  { way: 'message', Icon: MessageCircle },
  { way: 'email', Icon: Mail },
] as const;
/** The room the button takes over the end of the list. */
export const NEW_BUTTON_HEIGHT = ROUND + GAP;

/** Who to talk to: any contact, searched where they are kept. One who asked not to be contacted cannot be picked. */
function PickContact({ way, onPick, onClose }: { way: Way; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState('');
  const found = useContactPages({ q: useDebounced(typed, 250).trim() });
  const items = found.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen>
      <ScreenHeader title={t(`m.inbox.${way}`)} onBack={onClose} />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 8, gap: 8 }}>
        {way === 'call' ? null : (
          <T variant="small" muted style={{ textAlign: 'center' }}>
            {t('m.inbox.notSaved')}
          </T>
        )}
        <Input value={typed} onChangeText={setTyped} onClear={() => setTyped('')} placeholder={t('contacts.searchPlaceholder')} leading={<Search size={18} color={c.textMuted} />} autoCorrect={false} autoFocus />
      </View>
      <FlatList
        data={items}
        keyExtractor={(x) => x.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        onEndReached={() => {
          if (found.hasNextPage && !found.isFetchingNextPage) void found.fetchNextPage();
        }}
        ListEmptyComponent={
          found.isError ? (
            <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void found.refetch()} />
          ) : found.isLoading ? (
            <ListSkeleton />
          ) : (
            <EmptyState title={t('m.list.noMatch')} />
          )
        }
        ListFooterComponent={found.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: 16 }} /> : undefined}
        renderItem={({ item }) => {
          const name = `${item.firstName} ${item.lastName}`.trim();
          return (
            <Pressable
              onPress={() => onPick(item.id)}
              disabled={item.doNotContact}
              accessibilityRole="button"
              accessibilityState={{ disabled: item.doNotContact }}
              style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: spacing.lg, opacity: item.doNotContact ? 0.5 : 1, backgroundColor: pressed ? c.primarySoft : 'transparent' })}
            >
              <Avatar name={name} size={40} />
              <View style={{ flex: 1 }}>
                <T variant="bodyStrong" numberOfLines={1}>
                  {name}
                </T>
                {item.doNotContact ? (
                  <T variant="small" color={c.danger}>
                    {t('m.contact.dncHint')}
                  </T>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

export function NewConversation({ bottomInset }: { bottomInset: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const { startCall } = useCalls();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [way, setWay] = useState<Way | null>(null);
  const [busy, setBusy] = useState(false);
  // Several numbers or addresses: which one.
  const [choice, setChoice] = useState<{ way: 'message' | 'email'; name: string; to: string[] } | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const ink = c.isDark ? c.primary : c.primaryPressed;

  useEffect(() => {
    Animated.timing(anim, { toValue: open ? 1 : 0, duration: open ? 320 : 160, easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true }).start();
    if (!open || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => back.remove();
  }, [open, anim]);
  useFocusEffect(useCallback(() => () => setOpen(false), []));

  const send = async (by: 'message' | 'email', to: string) => {
    setChoice(null);
    if (!(await openUrl(by === 'message' ? smsUrl(to) : mailtoUrl(to)))) toast.show(t('m.inbox.openFailed'), 'error');
  };
  const pick = async (id: string) => {
    const by = way!;
    setWay(null);
    setBusy(true);
    try {
      const { contact } = await qc.fetchQuery({ queryKey: keys.contact(id), queryFn: () => api.getContact(id) });
      if (by === 'call') return void afterSheet(() => startCall(contact));
      if (contact.preferences.doNotContact) return toast.show(t('m.contact.dncHint'), 'error');
      const to = by === 'message' ? contact.phones.map((p) => p.number) : contact.emails;
      if (!to.length) return toast.show(t(by === 'message' ? 'm.call.noPhone' : 'm.inbox.noEmail'), 'error');
      afterSheet(() => (to.length === 1 ? void send(by, to[0]!) : setChoice({ way: by, name: `${contact.firstName} ${contact.lastName}`, to })));
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { left: -insets.left, right: -insets.right, backgroundColor: 'rgba(20,8,19,0.6)', opacity: anim }]}>
        <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} accessible={false} />
      </Animated.View>
      <View pointerEvents="box-none" style={{ position: 'absolute', bottom: bottomInset + GAP, ...rtl.position({ end: spacing.lg }), alignItems: rtl.alignEnd, gap: GAP }}>
        <View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} aria-hidden={!open} style={{ alignItems: rtl.alignEnd, gap: GAP }}>
          {WAYS.map(({ way: w, Icon }, i) => {
            // The nearest one rises first.
            const from = (WAYS.length - 1 - i) * 0.2;
            const range = { inputRange: [from, from + 0.6], extrapolate: 'clamp' as const };
            const label = t(`m.inbox.${w}`);
            const go = () => {
              setOpen(false);
              setWay(w);
            };
            return (
              <Animated.View key={w} style={{ ...rtl.row, alignItems: 'center', gap: 10, opacity: anim.interpolate({ ...range, outputRange: [0, 1] }), transform: [{ translateY: anim.interpolate({ ...range, outputRange: [28, 0] }) }, { scale: anim.interpolate({ ...range, outputRange: [0.8, 1] }) }] }}>
                <Pressable onPress={go} accessible={false} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.card, backgroundColor: c.card, ...shadow.raised }}>
                  <T variant="bodyStrong">{label}</T>
                  {w === 'call' ? null : (
                    <T variant="caption" muted>
                      {t('m.inbox.opensPhone')}
                    </T>
                  )}
                </Pressable>
                <RoundButton label={label} color={c.isDark ? c.primarySoft : c.card} onPress={go}>
                  <Icon size={22} color={ink} />
                </RoundButton>
              </Animated.View>
            );
          })}
        </View>
        <RoundButton label={t(open ? 'm.common.back' : 'm.inbox.new')} onPress={() => !busy && setOpen((x) => !x)}>
          {busy ? (
            <ActivityIndicator color={ink} />
          ) : (
            <Animated.View style={{ transform: [{ rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>
              <Plus size={26} color={ink} />
            </Animated.View>
          )}
        </RoundButton>
      </View>

      <Modal visible={!!way} animationType="slide" onRequestClose={() => setWay(null)} backdropColor={c.bg} statusBarTranslucent navigationBarTranslucent>
        {way ? <PickContact way={way} onPick={(id) => void pick(id)} onClose={() => setWay(null)} /> : null}
      </Modal>
      <Sheet visible={!!choice} onClose={() => setChoice(null)} title={choice?.name}>
        {choice?.to.map((to) => (
          <SheetOption key={to} label={choice.way === 'message' ? formatPhone(to) : to} icon={choice.way === 'message' ? <MessageCircle size={20} color={c.textMuted} /> : <Mail size={20} color={c.textMuted} />} onPress={() => void send(choice.way, to)} />
        ))}
      </Sheet>
    </>
  );
}
