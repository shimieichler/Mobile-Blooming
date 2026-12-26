import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpDown, CheckSquare, MessageSquare, Phone, Search, Users } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import { api, USE_MOCK } from '@/src/api';
import type { ContactSummary } from '@/src/api/endpoints';
import { ContactRow } from '@/src/components/domain';
import { TabHeader } from '@/src/components/TabHeader';
import { Divider, EmptyState, ErrorState, HScroll, IconButton, Input, ListSkeleton, Pill, Screen, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { keys, useContactPages } from '@/src/features/hooks';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { ContactRole, NOT_CONTACTED } from '@/src/types';
import { errorKey } from '@/src/utils/errorKey';
import { useTabContentInset } from '@/src/features/tabBar';

type Sort = 'last' | 'name';

export default function ContactsScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const { startCall } = useCalls();
  const qc = useQueryClient();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 250).trim();
  const [role, setRole] = useState<string>('all');
  const [sort, setSort] = useState<Sort>(USE_MOCK ? 'last' : 'name');
  const [sortOpen, setSortOpen] = useState(false);
  const [quick, setQuick] = useState<ContactSummary | null>(null);
  const contacts = useContactPages({ q, role, sort });
  const list = useMemo(() => contacts.data?.pages.flatMap((p) => p.items) ?? [], [contacts.data]);

  useEffect(() => {
    if (params.role) setRole(params.role);
  }, [params.role]);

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
      <TabHeader
        title={t('contacts.title')}
        subtitle={contacts.data ? t('m.contacts.count', { count: contacts.data.pages[0]?.total ?? list.length }) : undefined}
        right={USE_MOCK ? <IconButton label={t('m.contacts.sort')} icon={<ArrowUpDown size={22} color={c.text} />} onPress={() => setSortOpen(true)} /> : undefined}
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
        {USE_MOCK ? <Pill label={t('m.contacts.notContacted')} selected={role === NOT_CONTACTED} onPress={() => setRole(NOT_CONTACTED)} /> : null}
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
          onEndReached={() => {
            if (contacts.hasNextPage && !contacts.isFetchingNextPage) void contacts.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={contacts.isRefetching && !contacts.isFetchingNextPage} onRefresh={() => void contacts.refetch()} tintColor={c.primary} />}
          ListEmptyComponent={<EmptyState icon={<Users size={24} color={c.primary} />} title={t('contacts.empty')} body={t('contacts.emptyBody')} />}
        />
      )}

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)} title={t('m.contacts.sort')}>
        <SheetOption label={t('m.contacts.sortLast')} selected={sort === 'last'} onPress={() => { setSort('last'); setSortOpen(false); }} />
        <SheetOption label={t('m.contacts.sortName')} selected={sort === 'name'} onPress={() => { setSort('name'); setSortOpen(false); }} />
      </Sheet>

      <Sheet visible={!!quick} onClose={() => setQuick(null)} title={quick ? `${quick.firstName} ${quick.lastName}` : undefined}>
        {quick?.doNotContact ? (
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
            void call(k.id);
          }}
        />
        {USE_MOCK ? (
          <SheetOption
            label={t('m.contact.sms')}
            icon={<MessageSquare size={20} color={c.textMuted} />}
            onPress={() => {
              const k = quick!;
              setQuick(null);
              router.push(`/contact/${k.id}/sms`);
            }}
          />
        ) : null}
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
