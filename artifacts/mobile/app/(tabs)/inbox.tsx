import { useQueryClient } from '@tanstack/react-query';
import { Phone } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { api } from '@/src/api';
import { TabHeader } from '@/src/components/TabHeader';
import { Badge, IconButton, Screen, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { NEW_BUTTON_HEIGHT, NewConversation } from '@/src/features/NewConversation';
import { keys } from '@/src/features/hooks';
import { useTabContentInset } from '@/src/features/tabBar';
import type { PlatformRow, RowsAnswer } from '@/src/platform/api';
import { ListView } from '@/src/platform/ListView';
import { toneOf } from '@/src/platform/RowItem';
import { cellOf, isBlank, refsOf, tonedOf, wordsOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { errorKey } from '@/src/utils/errorKey';
import { openUrl, telUrl } from '@/src/utils/phone';

/** One call: who it was with, its result, when and by whom, and a way to call again. */
function CallRow({ row, answer, onPress }: { row: PlatformRow; answer: RowsAnswer; onPress: (() => void) | null }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const { startCall } = useCalls();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const words = (field: string) => {
    const column = answer.columns.find((x) => x.field === field);
    const value = cellOf(row, field);
    return column && !isBlank(value) ? wordsOf(column, value, { t, lang }) : '';
  };
  const contact = refsOf(cellOf(row, 'contact')).find((r) => r.type === 'contact');
  const raw = row.cells.number;
  const number = typeof raw === 'string' ? raw : null;
  const name = contact?.title || words('number');
  const result = tonedOf(cellOf(row, 'outcome'));
  const outcome = result?.label ?? words('outcome');

  /** A known person goes through the app's own call flow, which keeps "do not contact" and asks for the result after. */
  const call = async () => {
    if (!contact) {
      if (number && !(await openUrl(telUrl(number.startsWith('+') ? number : '+' + number.replace(/\D/g, ''))))) toast.show(t('m.call.dialerFailed'), 'error');
      return;
    }
    setBusy(true);
    try {
      startCall((await qc.fetchQuery({ queryKey: keys.contact(contact.id), queryFn: () => api.getContact(contact.id) })).contact);
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ ...rtl.row, alignItems: 'center', ...rtl.padding({ end: spacing.md }) }}>
      <Pressable onPress={onPress ?? undefined} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => ({ flex: 1, gap: 4, minHeight: 64, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: 11, backgroundColor: pressed ? c.primarySoft : 'transparent' })}>
        <T variant="bodyStrong" numberOfLines={1}>
          {name || '—'}
        </T>
        <T variant="small" muted numberOfLines={1}>
          {[words('when'), words('who')].filter(Boolean).join(' · ')}
        </T>
        {outcome ? <Badge label={outcome} tone={result ? toneOf(result.tone) : 'neutral'} /> : null}
      </Pressable>
      {busy ? (
        <ActivityIndicator color={c.primary} style={{ width: 44 }} />
      ) : contact || number ? (
        <IconButton variant="soft" label={t('m.inbox.callBack', { name })} icon={<Phone size={19} color={c.primary} />} onPress={() => void call()} />
      ) : null}
    </View>
  );
}

/** The office's calls as the platform lists them: mine first, and every call this person may see. Texts and e-mails are not received yet. */
export default function InboxScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  return (
    <Screen>
      <ListView
        open="calls.mine"
        noWork
        bottomInset={tabInset + NEW_BUTTON_HEIGHT}
        emptyText={t('m.inbox.noCalls')}
        header={() => <TabHeader title={t('m.inbox.title')} />}
        renderRow={(row, answer, onPress) => <CallRow row={row} answer={answer} onPress={onPress} />}
      />
      <NewConversation bottomInset={tabInset} />
    </Screen>
  );
}
