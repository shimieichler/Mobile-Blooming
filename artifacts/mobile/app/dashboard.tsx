/** The web's Dashboard: the same lists and numbers, one under the other. Everything is read as this person may see it. */
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Activity, Building2, CalendarClock, CheckCheck, CircleCheck, Clock3, Hourglass, ListPlus, RefreshCw } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View, type TextStyle } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { request } from '@/src/api/live';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Button, Card, Divider, IconButton, Screen, Skeleton, T } from '@/src/components/ui';
import { dateTime, money, relative } from '@/src/i18n/format';
import type { PlatformRow, RowsRequest } from '@/src/platform/api';
import { usePage, useRows } from '@/src/platform/hooks';
import { useOpenRow } from '@/src/platform/open';
import { isBlank, readable, wordsOf } from '@/src/platform/values';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';

type Source = ReturnType<typeof useRows>;
const rowsOf = (s: Source): PlatformRow[] => s.data?.pages.flatMap((p) => p.rows) ?? [];
const EXPIRING_DAYS = 14;
const FEED = 10;
const MEMBER = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const COMMISSION = 'commission_amount';

const DUE: RowsRequest = { list: 'tasks.today.mine', filters: [{ field: 'due_today', op: 'is_true' }], limit: 4 };
const OVERDUE: RowsRequest = { list: 'tasks.today.overdue', limit: 4 };
const MINE: RowsRequest = { list: 'tasks.mine', limit: 5 };
const TEAM: RowsRequest = { list: 'tasks.all', optionsFor: { field: 'assignee' } };
const EXPIRING: RowsRequest = { view: { entity: 'property', columns: ['street', 'city', 'days_left'], filters: [{ field: 'days_left', op: 'between', value: { min: 0, max: EXPIRING_DAYS } }], sort: [{ field: 'days_left', dir: 'asc' }] }, limit: 4 };
const dealsAsk = (commission: boolean): RowsRequest => ({
  view: {
    entity: 'record',
    filters: [
      { field: 'pipeline', op: 'in', value: ['deal'] },
      { field: 'stage_group', op: 'in', value: ['active'] },
    ],
    columns: ['title', 'stage', 'sale_price', 'offer_price', ...(commission ? [COMMISSION] : [])],
    sort: [{ field: 'title', dir: 'asc' }],
  },
  limit: 200,
});
const EVENTS = ['last_activity', 'created_at', 'completed_at'] as const;
const EVENT_ICONS = { last_activity: Activity, created_at: ListPlus, completed_at: CircleCheck };
const recent = (field: (typeof EVENTS)[number]): RowsRequest => ({
  view: {
    entity: field === 'last_activity' ? 'record' : 'task',
    columns: field === 'last_activity' ? ['title', 'pipeline', 'stage', field] : ['title', 'assignee', field],
    filters: field === 'completed_at' ? [{ field: 'status', op: 'in', value: ['done'] }] : [],
    sort: [{ field, dir: 'desc' }],
  },
  limit: FEED,
});

const amount = (v: unknown): number | null => (typeof v === 'number' || (typeof v === 'string' && v.trim()) ? (Number.isFinite(Number(v)) ? Number(v) : null) : null);
/** A sum is only shown when every part of it is known. */
const plus = (sum: number | null, n: number | null) => (sum === null || n === null ? null : sum + n);
function useText() {
  const { t } = useTranslation();
  const { lang } = useTheme();
  return (v: unknown) => (isBlank(v) ? '' : wordsOf({ type: 'text' }, v, { t, lang }));
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const { rtl } = useTheme();
  return (
    <Card padded={false} style={{ marginHorizontal: spacing.lg, paddingVertical: 8 }}>
      <View style={{ ...rtl.row, alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, minHeight: 40 }}>
        <T variant="bodyStrong" style={{ flex: 1 }}>
          {title}
        </T>
        {action}
      </View>
      {children}
    </Card>
  );
}
function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <T variant="small" color={c.primary} style={{ fontWeight: '600' }}>
        {label}
      </T>
    </Pressable>
  );
}
function Line({ icon, title, sub, right, onPress }: { icon: React.ReactNode; title: string; sub?: string; right?: string; onPress: (() => void) | null }) {
  const { c, rtl } = useTheme();
  return (
    <Pressable onPress={onPress ?? undefined} disabled={!onPress} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: 8, backgroundColor: pressed ? c.primarySoft : 'transparent' })}>
      {icon}
      <View style={{ flex: 1 }}>
        <T numberOfLines={1}>{title}</T>
        {sub ? (
          <T variant="small" muted numberOfLines={1}>
            {sub}
          </T>
        ) : null}
      </View>
      {right ? (
        <T variant="small" muted tabular>
          {right}
        </T>
      ) : null}
    </Pressable>
  );
}
/** What a list says before its rows: still reading, could not be read, or nothing in it. */
function Results({ source, empty, children }: { source: Source; empty?: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const box = { paddingHorizontal: spacing.lg, paddingVertical: 10 };
  if (source.isError && !source.data)
    return (
      <View style={{ ...rtl.row, ...box, gap: 10 }}>
        <T variant="small" muted style={{ flex: 1 }}>
          {t('dashboard.unavailable')}
        </T>
        <TextLink label={t('common.retry')} onPress={() => void source.refetch()} />
      </View>
    );
  if (!source.data) return <Skeleton height={40} width="90%" style={{ alignSelf: 'center', marginVertical: 8 }} />;
  if (!rowsOf(source).length)
    return (
      <T variant="small" muted style={box}>
        {empty ?? t('m.list.empty')}
      </T>
    );
  return <>{children}</>;
}

export default function DashboardScreen() {
  const { user } = useMe();
  const me = useQuery({ queryKey: ['me', user.id, 'commission'], queryFn: () => request<{ permissions: { key: string; effect: string }[] }>('GET', '/me'), staleTime: 60_000 });
  const commission = !!me.data?.permissions.some((p) => p.key === 'field.commission:read' && p.effect === 'allow');
  return <Dashboard commission={commission} known={!me.isLoading} />;
}

function Dashboard({ commission, known }: { commission: boolean; /** Whether it is known yet who may see the commissions. */ known: boolean }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const openRow = useOpenRow();
  const text = useText();
  const [pulling, setPulling] = useState(false);
  const due = useRows(DUE);
  const mine = useRows(MINE);
  const overdue = useRows(OVERDUE);
  const expiring = useRows(EXPIRING);
  const deals = useRows(known ? dealsAsk(commission) : null);
  const expiringTile = usePage({ path: '/dashboard' }).data?.view.children.find((n) => n.key === 'part.home.tile_expiring');

  const rows = rowsOf(deals);
  const total = (s: Source): string | number => (s.isError && !s.data ? '—' : (s.data?.pages[0]?.total ?? (s.data && !s.hasNextPage ? rowsOf(s).length : '…')));
  const partial = deals.hasNextPage || (deals.data?.pages[0]?.total ?? 0) > rows.length;
  const groups = new Map<string, { count: number; volume: number | null; fees: number | null }>();
  for (const { cells } of rows) {
    const label = text(cells.stage) || '—';
    const g = groups.get(label) ?? { count: 0, volume: 0, fees: 0 };
    groups.set(label, { count: g.count + 1, volume: plus(g.volume, amount(cells.sale_price) ?? amount(cells.offer_price)), fees: plus(g.fees, amount(cells[COMMISSION])) });
  }
  const stages = [...groups].sort((a, b) => b[1].count - a[1].count);
  const fees = stages.reduce<number | null>((sum, [, g]) => plus(sum, g.fees), 0);
  const ranked = commission && !partial ? rows.filter((d) => amount(d.cells[COMMISSION]) !== null).sort((a, b) => amount(b.cells[COMMISSION])! - amount(a.cells[COMMISSION])!).slice(0, 5) : [];

  const refresh = async () => {
    setPulling(true);
    await Promise.all([qc.invalidateQueries({ queryKey: ['rows', lang] }), qc.invalidateQueries({ queryKey: ['page', lang] })]).finally(() => setPulling(false));
  };
  const go = (to: string) => () => router.push(to as never);
  const taskLines = (s: Source) =>
    rowsOf(s).map(({ id, cells }) => {
      const at = text(cells.due_at);
      return <Line key={id} icon={<Clock3 size={18} color={c.primary} />} title={text(cells.title)} sub={at ? dateTime(readable(at), lang) : undefined} onPress={openRow({ type: 'task', id })} />;
    });
  const cards = [
    { label: t('dashboard.kpi.today'), value: total(due), to: '/calendar', icon: CalendarClock },
    { label: t('dashboard.openDeals'), value: total(deals), to: '/list/deals', icon: Building2 },
    { label: t('dashboard.myTasks'), value: total(mine), to: '/list/tasks', icon: CheckCheck },
  ];

  return (
    <Screen>
      <ScreenHeader title={t('nav.dashboard')} />
      <ScrollView contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: insets.bottom + 28 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} tintColor={c.primary} />}>
        <View style={{ ...rtl.row, gap: 10, paddingHorizontal: spacing.lg }}>
          {cards.map(({ label, value, to, icon: Icon }) => (
            <Pressable key={to} onPress={go(to)} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={({ pressed }) => [{ flex: 1, minHeight: 96, padding: 12, gap: 6, borderRadius: radius.card, backgroundColor: c.card, transform: [{ scale: pressed ? 0.97 : 1 }] }, shadow.raised]}>
              <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between' }}>
                <T variant="title" tabular>
                  {value}
                </T>
                <Icon size={18} color={c.primary} />
              </View>
              <T variant="small" muted numberOfLines={2}>
                {label}
              </T>
            </Pressable>
          ))}
        </View>

        <Panel title={t('dashboard.attention')} action={<TextLink label={t('common.workMode')} onPress={() => router.dismissTo('/work')} />}>
          <Results source={overdue} empty={t('dashboard.noOverdue')}>
            {taskLines(overdue)}
          </Results>
          <Divider />
          <View style={{ ...rtl.row, alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 4 }}>
            <T variant="small" muted style={{ flex: 1 }}>
              {t('dashboard.kpi.expiring')} · {t('dashboard.kpi.expiringSub', { days: EXPIRING_DAYS })}
            </T>
            <TextLink label={t('dashboard.openList')} onPress={go(expiringTile ? `/list/dashboard?list=${expiringTile.viewId}` : '/list/properties')} />
          </View>
          <Results source={expiring} empty={t('dashboard.noExpiring')}>
            {rowsOf(expiring).map(({ id, cells }) => (
              <Line key={id} icon={<Hourglass size={18} color={c.primary} />} title={[text(cells.street), text(cells.city)].filter(Boolean).join(', ')} right={t('common.daysLeft', { count: amount(cells.days_left) ?? 0 })} onPress={openRow({ type: 'property', id })} />
            ))}
          </Results>
        </Panel>

        <Panel title={t('dashboard.priorities')} action={<TextLink label={t('nav.tasks')} onPress={go('/list/tasks')} />}>
          <Results source={mine}>{taskLines(mine)}</Results>
        </Panel>

        <Panel title={t('dashboard.pipeline')} action={<TextLink label={t('dashboard.openPipeline')} onPress={go('/list/deals')} />}>
          <Results source={deals} empty={t('dashboard.noDeals')}>
            {partial ? (
              <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingBottom: 6 }}>
                {t('views.capped', { count: rows.length })}
              </T>
            ) : null}
            {stages.map(([label, g], i) => (
              <View key={label}>
                {i ? <Divider style={{ marginHorizontal: spacing.lg }} /> : null}
                <View style={{ paddingHorizontal: spacing.lg, paddingVertical: 10, gap: 6 }}>
                  <View style={{ ...rtl.row, alignItems: 'center', gap: 10 }}>
                    <T variant="bodyStrong" style={{ flex: 1 }}>
                      {label}
                    </T>
                    <T variant="small" muted tabular>
                      {t('nav.deals')}: {g.count}
                    </T>
                  </View>
                  <View style={{ ...rtl.row, gap: 10 }}>
                    <T variant="small" tabular style={{ flex: 1 }}>
                      <T variant="small" muted>
                        {t('dashboard.volume')}{' '}
                      </T>
                      {money(g.volume)}
                    </T>
                    {commission ? (
                      <T variant="small" tabular color={c.primary}>
                        <T variant="small" muted>
                          {t('dashboard.fees')}{' '}
                        </T>
                        {money(g.fees)}
                      </T>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
            {commission && !partial ? (
              <View style={{ ...rtl.row, alignItems: 'center', gap: 10, margin: spacing.md, padding: 12, borderRadius: 14, backgroundColor: c.primarySoft }}>
                <T variant="small" style={{ flex: 1 }}>
                  {t('dashboard.kpi.pipeline')}
                </T>
                <T variant="bodyStrong" tabular>
                  {money(fees)}
                </T>
              </View>
            ) : null}
            {deals.hasNextPage ? <Button title={t('dashboard.loadMore')} variant="ghost" size="sm" loading={deals.isFetchingNextPage} onPress={() => void deals.fetchNextPage()} /> : null}
          </Results>
        </Panel>

        {ranked.length ? (
          <Panel title={t('dashboard.byCommission')} action={<TextLink label={t('nav.deals')} onPress={go('/list/deals')} />}>
            {ranked.map(({ id, cells }) => (
              <Line key={id} icon={<Building2 size={18} color={c.primary} />} title={text(cells.title)} sub={text(cells.stage)} right={money(amount(cells[COMMISSION]))} onPress={openRow({ type: 'record', id })} />
            ))}
          </Panel>
        ) : null}

        <Team />
        <Feed />
      </ScrollView>
    </Screen>
  );
}

function Team() {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const members = useRows(TEAM);
  const options = members.data?.pages[0]?.options;
  // The list also offers "Me" and the shared groups, which are not people.
  const people = options?.items.filter((o) => MEMBER.test(o.key)) ?? [];
  const more = options?.capped ? '+' : '';
  return (
    <Panel title={t('dashboard.team')} action={people.length ? <T variant="small" muted>{people.length + more}</T> : undefined}>
      <View style={{ ...rtl.row, alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 8 }}>
        {members.isError && !members.data ? (
          <TextLink label={t('common.retry')} onPress={() => void members.refetch()} />
        ) : people.length ? (
          <>
            {people.slice(0, 7).map((p, i) => (
              <View key={p.key} accessibilityLabel={p.label} style={{ borderRadius: 20, borderWidth: 2, borderColor: c.card, ...rtl.margin({ start: i ? -8 : 0 }) }}>
                <Avatar name={p.label} size={36} />
              </View>
            ))}
            {people.length > 7 ? (
              <T variant="small" muted style={rtl.margin({ start: 8 }) as TextStyle}>
                +{people.length - 7}
                {more}
              </T>
            ) : null}
          </>
        ) : (
          <T variant="small" muted>
            {members.data ? t('m.list.empty') : '…'}
          </T>
        )}
      </View>
    </Panel>
  );
}

function Feed() {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const openRow = useOpenRow();
  const text = useText();
  // Read again every minute while the app is open.
  const records = useRows(recent('last_activity'), undefined, { every: 60_000 });
  const created = useRows(recent('created_at'), undefined, { every: 60_000 });
  const completed = useRows(recent('completed_at'), undefined, { every: 60_000 });
  const sources = [records, created, completed];
  const loading = sources.some((s) => s.isFetching);
  const failed = sources.some((s) => s.isError);
  const entries = EVENTS.flatMap((field, i) =>
    rowsOf(sources[i]!).flatMap(({ id, cells }) => {
      const at = readable(text(cells[field]));
      if (!Number.isFinite(Date.parse(at))) return [];
      const record = field === 'last_activity';
      return [{ key: field + id, id, field, at, type: record ? 'record' : 'task', title: text(cells.title), detail: record ? [text(cells.pipeline), text(cells.stage)].filter(Boolean).join(' · ') : text(cells.assignee) }];
    }),
  )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, FEED);
  return (
    <Panel title={t('dashboard.liveFeed')} action={<IconButton label={t('common.retry')} icon={<RefreshCw size={18} color={loading ? c.border : c.textMuted} />} disabled={loading} onPress={() => sources.forEach((s) => void s.refetch())} />}>
      {failed || !entries.length ? (
        <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingVertical: 8 }}>
          {failed ? t('dashboard.partialFeed') : loading ? '…' : t('dashboard.quiet')}
        </T>
      ) : null}
      {entries.map((e) => {
        const Icon = EVENT_ICONS[e.field];
        return <Line key={e.key} icon={<Icon size={18} color={c.primary} />} title={e.title} sub={[t(`dashboard.${e.field}`), e.detail].filter(Boolean).join(' · ')} right={relative(e.at, lang)} onPress={openRow({ type: e.type, id: e.id })} />;
      })}
    </Panel>
  );
}
