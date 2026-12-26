import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Building2, CheckSquare, Handshake, Mail, MessageSquare, Pencil, Phone, Plus, Sparkles } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { USE_MOCK } from '@/src/api';
import { DayHeader, TaskCard, TimelineItem } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, IconButton, KV, ListSkeleton, Screen, SectionHeader, SegmentedControl, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useCommunications, useContact, useDirectory } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dateShort, dayKey, money, relative } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import type { Communication, Contact } from '@/src/types';
import { formatPhone, mailtoUrl, openUrl } from '@/src/utils/phone';
import { effectiveStatus, sortTasks } from '@/src/utils/priority';

type Tab = 'overview' | 'timeline' | 'tasks' | 'profile';
// The profile (notes, investor details, channels) is not read from the platform yet.
const TABS: Tab[] = USE_MOCK ? ['overview', 'timeline', 'tasks', 'profile'] : ['overview', 'timeline', 'tasks'];

function ActionButton({ icon, label, onPress, disabled }: { icon: React.ReactNode; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      <View style={[{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', borderWidth: c.isDark ? 1 : 0, borderColor: c.border }, shadow.raised]}>{icon}</View>
      <T variant="caption" muted>
        {label}
      </T>
    </Pressable>
  );
}

export default function ContactDetailScreen() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { startCall } = useCalls();
  const q = useContact(id);
  const comms = useCommunications(id);
  const directory = useDirectory();
  const actions = useTaskActions();
  const [tab, setTab] = useState<Tab>('overview');
  const [emailPick, setEmailPick] = useState(false);

  useEffect(() => {
    if (tabParam && (TABS as string[]).includes(tabParam)) setTab(tabParam as Tab);
  }, [tabParam]);

  const contact: Contact | undefined = q.data?.contact;
  const openTasks = useMemo(() => sortTasks((q.data?.tasks ?? []).filter((x) => effectiveStatus(x) !== 'done')), [q.data?.tasks]);
  const doneTasks = useMemo(() => (q.data?.tasks ?? []).filter((x) => effectiveStatus(x) === 'done'), [q.data?.tasks]);

  const timeline = useMemo(() => {
    const out: ({ kind: 'day'; key: string; at: string } | { kind: 'item'; key: string; item: Communication })[] = [];
    let last = '';
    for (const item of comms.data ?? []) {
      const k = dayKey(item.at);
      if (k !== last) {
        out.push({ kind: 'day', key: `d_${k}`, at: item.at });
        last = k;
      }
      out.push({ kind: 'item', key: item.id, item });
    }
    return out;
  }, [comms.data]);

  if (q.isLoading) {
    return (
      <Screen>
        <ScreenHeader />
        <ListSkeleton rows={3} />
      </Screen>
    );
  }
  if (q.isError || !contact) {
    const notFound = (q.error as { code?: string } | null)?.code === 'not_found' || (q.error as { code?: string } | null)?.code === 'forbidden';
    return (
      <Screen>
        <ScreenHeader />
        {notFound ? <EmptyState title={t('contact.notFound')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />}
      </Screen>
    );
  }

  const name = `${contact.firstName} ${contact.lastName}`;
  const dnc = contact.preferences.doNotContact;
  const agentName = directory.data?.users.find((u) => u.id === contact.assignedAgentId)?.name;
  const address = contact.address
    ? [contact.address.street, contact.address.city ? t(`m.contact.cities.${contact.address.city}`) : null, [contact.address.state, contact.address.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
    : null;
  const editButton = <IconButton label={t('m.contact.edit')} icon={<Pencil size={20} color={c.text} />} onPress={() => router.push(`/contact/${contact.id}/edit`)} />;

  const copy = async (v: string) => {
    await Clipboard.setStringAsync(v);
    toast.show(t('m.contact.copied'), 'success');
  };
  const email = () => {
    if (contact.emails.length === 1) void openUrl(mailtoUrl(contact.emails[0]!));
    else if (contact.emails.length > 1) setEmailPick(true);
  };

  const header = (
    <View>
      <View style={{ alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: 12, gap: 8 }}>
        <Avatar name={name} size={72} />
        <T variant="title" style={{ textAlign: 'center' }}>
          {name}
        </T>
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {contact.roles.map((r) => (
            <Badge key={r} label={t(`enum.contactRole.${r}`)} tone="primary" />
          ))}
          {dnc ? <Badge label={t('contact.dnc')} tone="danger" /> : null}
        </View>
        <T variant="small" muted>
          {contact.lastContactedAt ? `${t(USE_MOCK ? 'm.contacts.sortLast' : 'm.contacts.lastCalled')}: ${relative(contact.lastContactedAt, lang)}` : t('contacts.never')}
        </T>
      </View>
      {dnc ? (
        <View style={{ marginHorizontal: spacing.lg, marginBottom: 12, padding: 12, borderRadius: radius.card, backgroundColor: c.dangerSoft }}>
          <T variant="small" color={c.danger}>
            {t('contact.dncBody')}
          </T>
        </View>
      ) : null}
      <View style={{ ...rtl.row, paddingHorizontal: spacing.lg, marginBottom: 14 }}>
        <ActionButton icon={<Phone size={22} color={c.primary} />} label={t('contact.call')} disabled={dnc || !contact.phones.length} onPress={() => startCall(contact)} />
        {USE_MOCK ? <ActionButton icon={<MessageSquare size={22} color={c.primary} />} label={t('m.contact.sms')} disabled={dnc || !contact.phones.length} onPress={() => router.push(`/contact/${contact.id}/sms`)} /> : null}
        <ActionButton icon={<Mail size={22} color={c.primary} />} label={t('m.contact.email')} disabled={dnc || !contact.emails.length} onPress={email} />
        <ActionButton icon={<CheckSquare size={22} color={c.primary} />} label={t('m.contact.newTask')} onPress={() => router.push({ pathname: '/task/new', params: { contactId: contact.id } })} />
      </View>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 8 }}>
        <SegmentedControl value={tab} onChange={setTab} options={TABS.map((x) => ({ value: x, label: t(x === 'profile' ? 'm.contact.tab.profile' : `contact.tab.${x}`), count: x === 'tasks' ? openTasks.length : undefined }))} />
      </View>
    </View>
  );

  const overview = (
    <View style={{ paddingHorizontal: spacing.lg, gap: 14, paddingBottom: insets.bottom + 40 }}>
      <Card>
        {contact.phones.map((p) => (
          <KV key={p.number} label={`${t('common.phone')} · ${p.label}`} value={formatPhone(p.number)} onPress={() => void copy(p.number)} />
        ))}
        {contact.emails.map((e) => (
          <KV key={e} label={t('common.email')} value={e} onPress={() => void copy(e)} />
        ))}
        <KV label={t('m.contact.company')} value={contact.company} />
        <KV label={t('common.address')} value={address} />
        <KV label={t('common.language')} value={t(`m.contact.lang.${contact.language}`)} />
        <KV label={t('common.source')} value={t(`enum.source.${contact.source}`)} />
        <KV label={t('m.contact.sourceDetail')} value={contact.sourceDetail} />
        <KV label={t('common.assignedAgent')} value={agentName ?? t('common.unassigned')} />
        {contact.tags.length ? (
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {contact.tags.map((tag) => (
              <Badge key={tag} label={tag} />
            ))}
          </View>
        ) : null}
      </Card>

      {(q.data?.properties.length ?? 0) > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('m.contact.linkedProperties')} style={{ paddingHorizontal: 0 }} />
          {q.data!.properties.map((p) => (
            <Card key={p.id} onPress={() => router.push(`/property/${p.id}`)}>
              <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
                <Building2 size={20} color={c.primary} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong">{p.address.street}</T>
                  <T variant="small" muted>
                    {p.ownerContactId === contact.id ? t('contact.owner') : t('contact.tenant')} · {p.status ? `${t(`enum.propertyStatus.${p.status}`)} · ` : ''}{money(p.verifiedData.price ?? p.mlsData.price)}
                  </T>
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {(q.data?.deals.length ?? 0) > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionHeader title={t('m.contact.openDeals')} style={{ paddingHorizontal: 0 }} />
          {q.data!.deals.map((d) => (
            <Card key={d.id}>
              <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
                <Handshake size={20} color={c.primary} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong">
                    {t('m.task.deal')} · {money(d.price)}
                  </T>
                  <T variant="small" muted>
                    {t(`stages.${d.stage}`)} · {directory.data?.properties.find((p) => p.id === d.propertyId)?.street ?? ''}
                  </T>
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}
    </View>
  );

  const tasksTab = (
    <View style={{ gap: 10, paddingBottom: insets.bottom + 40 }}>
      {openTasks.length === 0 ? (
        <EmptyState title={t('m.contact.noOpenTasks')} action={<Button title={t('m.contact.newTask')} variant="secondary" icon={<Plus size={16} color={c.primary} />} onPress={() => router.push({ pathname: '/task/new', params: { contactId: contact.id } })} />} />
      ) : (
        openTasks.map((task) => <TaskCard key={task.id} task={task} propertyStreet={directory.data?.properties.find((p) => p.id === task.relatedPropertyId)?.street} onComplete={actions.doComplete} onSnooze={actions.openSnooze} />)
      )}
      {doneTasks.length ? (
        <>
          <SectionHeader title={t('tasks.state.done')} />
          {doneTasks.map((task) => (
            <TaskCard key={task.id} task={task} compact />
          ))}
        </>
      ) : null}
    </View>
  );

  const inv = contact.investorProfile;
  const profile = (
    <View style={{ paddingHorizontal: spacing.lg, gap: 14, paddingBottom: insets.bottom + 40 }}>
      <Card>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Sparkles size={16} color={c.primary} />
          <T variant="bodyStrong">{t('m.profile.aiNotes')}</T>
        </View>
        {contact.aiNotes.length === 0 ? (
          <T variant="small" muted>
            {t('m.profile.noNotes')}
          </T>
        ) : (
          contact.aiNotes.map((n) => (
            <View key={n.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border }}>
              <T variant="body">{n.text}</T>
              <T variant="caption" muted style={{ marginTop: 4 }}>
                {t(`m.profile.learnedFrom.${n.source}`)} · {dateShort(n.createdAt, lang)}
              </T>
            </View>
          ))
        )}
      </Card>
      <Card>
        <T variant="bodyStrong" style={{ marginBottom: 6 }}>
          {t('contact.investorProfile')}
        </T>
        {!inv ? (
          <T variant="small" muted>
            {t('m.profile.noInvestor')}
          </T>
        ) : (
          <>
            <KV label={t('m.profile.budget')} value={inv.budgetMin == null && inv.budgetMax == null ? null : `${money(inv.budgetMin)} – ${money(inv.budgetMax)}`} />
            <KV label={t('m.profile.strategy')} value={inv.strategy} />
            <KV label={t('m.profile.financing')} value={inv.financing} />
            <KV label={t('m.profile.locations')} value={inv.locations.join(', ') || null} />
            <KV label={t('m.profile.propertyTypes')} value={inv.propertyTypes.map((x) => t(`enum.propertyType.${x}`)).join(', ') || null} />
            <KV label={t('m.profile.timing')} value={inv.timing} />
            <KV label={t('m.profile.pastPurchases')} value={inv.pastPurchases.join(', ') || null} />
          </>
        )}
      </Card>
      <Card>
        <T variant="bodyStrong" style={{ marginBottom: 6 }}>
          {t('contact.channels')}
        </T>
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 6 }}>
          {contact.preferences.channels.map((ch) => (
            <Badge key={ch} label={t(`contact.channel.${ch}`)} tone="primary" />
          ))}
        </View>
        {contact.preferences.topics.length ? (
          <>
            <T variant="label" muted style={{ marginTop: 12, marginBottom: 6 }}>
              {t('contact.topics')}
            </T>
            <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 6 }}>
              {contact.preferences.topics.map((tp) => (
                <Badge key={tp} label={t(`enum.topic.${tp}`, { defaultValue: tp })} />
              ))}
            </View>
          </>
        ) : null}
      </Card>
      {contact.portalLink ? (
        <Card>
          <T variant="bodyStrong">{t('contact.portal')}</T>
          <T variant="small" muted style={{ marginTop: 4 }}>
            {contact.portalLink.active ? t('contact.portalActive') : t('contact.portalBody')}
            {contact.portalLink.lastVisitAt ? ` · ${t('contact.lastVisit')}: ${relative(contact.portalLink.lastVisitAt, lang)}` : ` · ${t('contact.neverVisited')}`}
          </T>
        </Card>
      ) : null}
    </View>
  );

  if (tab === 'timeline') {
    return (
      <Screen>
        <ScreenHeader title={name} right={editButton} />
        <FlatList
          data={timeline}
          keyExtractor={(x) => x.key}
          ListHeaderComponent={header}
          renderItem={({ item }) => (item.kind === 'day' ? <DayHeader at={item.at} /> : <TimelineItem item={item.item} onCallBack={() => startCall(contact, { returnsCommunicationId: item.item.id })} onOpenThread={() => router.push(`/contact/${contact.id}/sms`)} />)}
          ListEmptyComponent={comms.isLoading ? <ListSkeleton rows={3} /> : <EmptyState title={t('contact.noComms')} />}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={name} right={editButton} />
      <ScrollView>
        {header}
        {tab === 'overview' ? overview : tab === 'tasks' ? tasksTab : profile}
      </ScrollView>
      <Sheet visible={emailPick} onClose={() => setEmailPick(false)} title={t('m.contact.email')}>
        {contact.emails.map((e) => (
          <SheetOption key={e} label={e} icon={<Mail size={20} color={c.textMuted} />} onPress={() => { setEmailPick(false); void openUrl(mailtoUrl(e)); }} />
        ))}
      </Sheet>
      {actions.snoozeSheet}
    </Screen>
  );
}
