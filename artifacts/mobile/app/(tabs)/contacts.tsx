import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpDown, CheckSquare, MessageSquare, Phone, Search, Users } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import { ContactRow } from '@/src/components/domain';
import { TabHeader } from '@/src/components/TabHeader';
import { Divider, EmptyState, ErrorState, HScroll, IconButton, Input, ListSkeleton, Pill, Screen, Sheet, SheetOption, T } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useContacts } from '@/src/features/hooks';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { ContactRole, NOT_CONTACTED, type Contact } from '@/src/types';
import { digitsOnly } from '@/src/utils/phone';
import { useTabContentInset } from '@/src/features/tabBar';

type Sort = 'last' | 'name';

export default function ContactsScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const { startCall } = useCalls();
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 250).trim();
  const [role, setRole] = useState<string>('all');
  const [sort, setSort] = useState<Sort>('last');
  const [sortOpen, setSortOpen] = useState(false);
  const [quick, setQuick] = useState<Contact | null>(null);
  const contacts = useContacts('', 'all');

  useEffect(() => {
    if (params.role) setRole(params.role);
  }, [params.role]);

  const list = useMemo(() => {
    const all = contacts.data ?? [];
    const ql = q.toLowerCase();
    const qd = digitsOnly(q);
    const out = all.filter((x) => {
      if (role === NOT_CONTACTED) {
        if (x.lastContactedAt) return false;
      } else if (role !== 'all' && !x.roles.includes(role as ContactRole)) return false;
      if (!q) return true;
      const name = `${x.firstName} ${x.lastName}`.toLowerCase();
      if (name.includes(ql)) return true;
      if (x.emails.some((e) => e.toLowerCase().includes(ql))) return true;
      if (qd.length >= 3 && x.phones.some((p) => digitsOnly(p.number).includes(qd))) return true;
      return false;
    });
    out.sort((a, b) => {
      if (sort === 'name') return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
      const at = a.lastContactedAt ? new Date(a.lastContactedAt).getTime() : 0;
      const bt = b.lastContactedAt ? new Date(b.lastContactedAt).getTime() : 0;
      return bt - at;
    });
    return out;
  }, [contacts.data, q, role, sort]);

  return (
    <Screen>
      <TabHeader
        title={t('contacts.title')}
        subtitle={contacts.data ? t('m.contacts.count', { count: list.length }) : undefined}
        right={<IconButton label={t('m.contacts.sort')} icon={<ArrowUpDown size={22} color={c.text} />} onPress={() => setSortOpen(true)} />}
      />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 6 }}>
        <Input
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          placeholder={t('contacts.searchPlaceholder')}
          leading={<Search size={18} color={c.textMuted} />}
          returnKeyType="search"
          autoCorrect={false}
        />
      </View>
      <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingVertical: 8 }}>
        <Pill label={t('common.all')} selected={role === 'all'} onPress={() => setRole('all')} />
        <Pill label={t('m.contacts.notContacted')} selected={role === NOT_CONTACTED} onPress={() => setRole(NOT_CONTACTED)} />
        {ContactRole.options.map((r) => (
          <Pill key={r} label={t(`enum.contactRole.${r}`)} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </HScroll>

      {contacts.isLoading ? (
        <ListSkeleton />
      ) : contacts.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void contacts.refetch()} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(x) => x.id}
          ItemSeparatorComponent={() => <Divider style={rtl.margin({ start: 72 })} />}
          renderItem={({ item }) => <ContactRow contact={item} onPress={() => router.push(`/contact/${item.id}`)} onLongPress={() => setQuick(item)} />}
          contentContainerStyle={{ paddingBottom: tabInset + 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={contacts.isRefetching} onRefresh={() => void contacts.refetch()} tintColor={c.primary} />}
          ListEmptyComponent={<EmptyState icon={<Users size={24} color={c.primary} />} title={t('contacts.empty')} body={t('contacts.emptyBody')} />}
        />
      )}

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title={t('m.contacts.sort')}>
        <SheetOption label={t('m.contacts.sortLast')} selected={sort === 'last'} onPress={() => { setSort('last'); setSortOpen(false); }} />
        <SheetOption label={t('m.contacts.sortName')} selected={sort === 'name'} onPress={() => { setSort('name'); setSortOpen(false); }} />
      </Sheet>

      <Sheet visible={!!quick} onClose={() => setQuick(null)} title={quick ? `${quick.firstName} ${quick.lastName}` : undefined}>
        {quick?.preferences.doNotContact ? (
          <T variant="small" color={c.danger} style={{ marginBottom: 8 }}>
            {t('contact.dncBody')}
          </T>
        ) : null}
        <SheetOption
          label={t('contact.call')}
          icon={<Phone size={20} color={c.textMuted} />}
          onPress={() => {
            const k = quick!;
            setQuick(null);
            startCall(k);
          }}
        />
        <SheetOption
          label={t('m.contact.sms')}
          icon={<MessageSquare size={20} color={c.textMuted} />}
          onPress={() => {
            const k = quick!;
            setQuick(null);
            router.push(`/contact/${k.id}/sms`);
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
