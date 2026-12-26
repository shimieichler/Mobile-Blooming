import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CheckSquare, Phone } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/src/api';
import { TabHeader } from '@/src/components/TabHeader';
import { Screen, Sheet, SheetOption, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { keys } from '@/src/features/hooks';
import { useTabContentInset } from '@/src/features/tabBar';
import type { PlatformRow } from '@/src/platform/api';
import { ListView } from '@/src/platform/ListView';
import { useTheme } from '@/src/theme/ThemeProvider';
import { errorKey } from '@/src/utils/errorKey';

export default function ContactsScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c } = useTheme();
  const router = useRouter();
  const { startCall } = useCalls();
  const qc = useQueryClient();
  const toast = useToast();
  const [quick, setQuick] = useState<PlatformRow | null>(null);

  /** The list holds names only; the numbers come with the full contact. */
  const call = async (id: string) => {
    try {
      const { contact } = await qc.fetchQuery({ queryKey: keys.contact(id), queryFn: () => api.getContact(id) });
      startCall(contact);
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    }
  };

  return (
    <Screen>
      <ListView
        path="/contacts"
        bottomInset={tabInset}
        onLongPress={setQuick}
        header={(_title, count) => <TabHeader title={t('contacts.title')} subtitle={count === undefined ? undefined : t('m.contacts.count', { count })} />}
      />
      <Sheet visible={!!quick} onClose={() => setQuick(null)} title={quick ? String(quick.cells.full_name ?? '') : undefined}>
        <SheetOption
          label={t('contact.call')}
          icon={<Phone size={20} color={c.textMuted} />}
          onPress={() => {
            const k = quick!;
            setQuick(null);
            void call(k.id);
          }}
        />
        <SheetOption
          label={t('m.contact.newTask')}
          icon={<CheckSquare size={20} color={c.textMuted} />}
          onPress={() => {
            const k = quick!;
            setQuick(null);
            router.push({ pathname: '/task/new', params: { contactId: k.id } });
          }}
        />
      </Sheet>
    </Screen>
  );
}
