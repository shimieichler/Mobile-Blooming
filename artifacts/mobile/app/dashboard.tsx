/** The web's Dashboard, calm: one row of numbers, four short charts to slide through, then four cards of lists behind tabs. Everything is served as this person may see it. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUpRight, RefreshCw } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { request } from '@/src/api/live';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Badge, Card, Divider, HScroll, Screen, Skeleton, T } from '@/src/components/ui';
import { dateTime, money, relative } from '@/src/i18n/format';
import type { PlatformRow, RowsRequest } from '@/src/platform/api';
import { usePage, useRows } from '@/src/platform/hooks';
import { useOpenRow } from '@/src/platform/open';
import { toneOf } from '@/src/platform/RowItem';
import { isBlank, levelOf, readable, tonedOf, wordsOf } from '@/src/platform/values';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';

type Source = ReturnType<typeof useRows>;
const ROWS = 4;
const rowsOf = (s: Source): PlatformRow[] => s.data?.pages.flatMap((p) => p.rows) ?? [];
const countOf = (s: Source): number | undefined => s.data?.pages[0]?.total;
const totalOf = (s: Source): string | number => (s.isError && !s.data ? '—' : (countOf(s) ?? '…'));
const MEMBER = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const COMMISSION = 'commission_amount';

// The web dashboard's own requests (lib/dashboard-requests.ts).
const byDue: { field: string; dir: 'asc' }[] = [{ field: 'due_at', dir: 'asc' }];
const listOf = (list: string, limit = ROWS): RowsRequest => ({ list, limit });
const MINE = {
  overdue: { list: 'tasks.today.overdue', sort: byDue, limit: ROWS },
  other: { list: 'tasks.mine', filters: [{ field: 'overdue', op: 'is_false' }], sort: byDue, limit: ROWS },
  today: { list: 'tasks.today.mine', filters: [{ field: 'due_today', op: 'is_true' }], limit: 1 },
} satisfies Record<string, RowsRequest>;
const OFFICE = {
  approvals: listOf('tasks.approvals'),
  sellers: listOf('records.sellers.active'),
  buyers: listOf('records.buyers.active'),
  projects: listOf('records.projects.active'),
  calls: listOf('calls.all'),
  contacts: { list: 'contacts.all', sort: [{ field: 'last_contact', dir: 'desc' }], limit: ROWS },
  website: { view: { entity: 'property', filters: [{ field: 'is_published', op: 'is_true' }], columns: ['street', 'city', 'price', 'beds'], sort: [{ field: 'price', dir: 'desc' }] }, limit: ROWS },
  teamOpen: listOf('tasks.open', 1),
  teamOverdue: listOf('tasks.overdue', 1),
} satisfies Record<string, RowsRequest>;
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
const recent = (field: (typeof EVENTS)[number]): RowsRequest => ({
  view: {
    entity: field === 'last_activity' ? 'record' : 'task',
    columns: field === 'last_activity' ? ['title', 'pipeline', 'stage', field] : ['title', 'assignee', field],
    filters: field === 'completed_at' ? [{ field: 'status', op: 'in', value: ['done'] }] : [],
    sort: [{ field, dir: 'desc' }],
  },
  limit: ROWS,
});

const amount = (v: unknown): number | null => (typeof v === 'number' || (typeof v === 'string' && v.trim()) ? (Number.isFinite(Number(v)) ? Number(v) : null) : null);
/** The commission of these deals; null when one has none: an unknown is never counted as zero. */
const feesOf = (rows: PlatformRow[]) => rows.reduce<number | null>((sum, r) => (sum === null || amount(r.cells[COMMISSION]) === null ? null : sum + amount(r.cells[COMMISSION])!), 0);
function useWords() {
  const { t } = useTranslation();
  const { lang } = useTheme();
  return (...cells: unknown[]) => cells.flatMap((v) => (Array.isArray(v) ? v : [v])).map((v) => (isBlank(v) ? '' : wordsOf({ type: 'text' }, v, { t, lang }))).filter(Boolean).join(' · ');
}
/** One plum in steps; red is kept for what is late. */
function useShares() {
  const { c } = useTheme();
  return c.isDark ? ['#DDA8D6', '#A673A0', '#7C5877', '#5A4556'] : ['#6E4069', '#A17A9E', '#BFB2C2', '#D5D1DA'];
}

// ---------- the pieces ----------
function Go({ label, onPress, icon }: { label: string; onPress: () => void; icon?: React.ReactNode }) {
  const { c, mirror } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={({ pressed }) => ({ padding: 5, opacity: pressed ? 0.5 : 1 })}>
      {icon ?? <ArrowUpRight size={18} color={c.textMuted} style={mirror} />}
    </Pressable>
  );
}
function Chart({ title, onOpen, children }: { title: string; onOpen?: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  return (
    <Card style={{ width: 286, height: 178, padding: 14 }}>
      <View style={{ ...rtl.row, alignItems: 'center', minHeight: 28, marginBottom: 6 }}>
        <T variant="bodyStrong" numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
          {title}
        </T>
        {onOpen ? <Go label={`${t('m.common.open')}: ${title}`} onPress={onOpen} /> : null}
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>{children}</View>
    </Card>
  );
}

type Slice = { key: string; label: string; value: number; color: string; open?: (() => void) | null };
const SIZE = 104;
const THICK = 7;
/** Shares of one whole: a thin ring with its total in the middle, and each share by name. */
function RingChart({ title, onOpen, source, slices, centre, caption, empty, shown }: { title: string; onOpen: () => void; source: Source[]; slices: Slice[]; centre: string | number; caption: string; empty: string; shown?: (n: number) => string }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const failed = source.find((s) => s.isError && !s.data);
  const whole = slices.reduce((sum, s) => sum + s.value, 0);
  const r = (SIZE - THICK) / 2;
  const round = 2 * Math.PI * r;
  const drawn = slices.filter((s) => s.value > 0);
  const gap = drawn.length > 1 ? 5 : 0;
  let from = 0;
  return (
    <Chart title={title} onOpen={onOpen}>
      {failed ? (
        <Retry source={failed} />
      ) : !source.every((s) => s.data) ? (
        <Skeleton height={80} />
      ) : !whole ? (
        <T variant="small" muted>
          {empty}
        </T>
      ) : (
        <View style={{ ...rtl.row, alignItems: 'center', gap: 14 }}>
          <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }} accessibilityLabel={title}>
              {drawn.map((s) => {
                const length = (s.value / whole) * round;
                const start = from;
                from += length;
                return <Circle key={s.key} cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke={s.color} strokeWidth={THICK} strokeLinecap="butt" strokeDasharray={[Math.max(1, length - gap), round]} strokeDashoffset={-start} />;
              })}
            </Svg>
            <T variant="heading" tabular numberOfLines={1} adjustsFontSizeToFit style={{ maxWidth: SIZE - 24, textAlign: 'center' }}>
              {centre}
            </T>
            <T variant="caption" muted numberOfLines={1} style={{ maxWidth: SIZE - 24, textAlign: 'center' }}>
              {caption}
            </T>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            {slices.map((s) => (
              <Pressable key={s.key} disabled={!s.open} onPress={s.open ?? undefined} accessibilityRole={s.open ? 'button' : undefined}>
                <View style={{ ...rtl.row, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                  <T variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
                    {s.label}
                  </T>
                </View>
                <T variant="small" tabular style={{ fontWeight: '600', ...rtl.padding({ start: 14 }), lineHeight: 16 }} color={s.color === c.danger && s.value ? c.danger : undefined}>
                  {shown ? shown(s.value) : s.value}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </Chart>
  );
}
function Bar({ value, late = 0, max, color }: { value: number; late?: number; max: number; color: string }) {
  const { c, rtl } = useTheme();
  const part = (n: number) => `${max > 0 ? Math.min(100, (n / max) * 100) : 0}%` as const;
  return (
    <View style={{ ...rtl.row, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.neutralSoft }}>
      {late > 0 ? <View style={{ width: part(late), backgroundColor: c.danger }} /> : null}
      <View style={{ width: part(Math.max(0, value - late)), backgroundColor: color }} />
    </View>
  );
}

function Retry({ source }: { source: { refetch: () => unknown } }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  return (
    <Pressable onPress={() => void source.refetch()} accessibilityRole="button" style={{ paddingHorizontal: spacing.lg, paddingVertical: 12 }}>
      <T variant="small" muted>
        {t('dashboard.unavailable')}{' '}
        <T variant="small" color={c.primary}>
          {t('common.retry')}
        </T>
      </T>
    </Pressable>
  );
}
/** One line of a card: a title over its details, and one value at the end. */
function Line({ title, detail, end, late, lead, below, onPress }: { title: string; detail?: string; end?: React.ReactNode; late?: boolean; lead?: React.ReactNode; below?: React.ReactNode; onPress: (() => void) | null }) {
  const { c, rtl } = useTheme();
  return (
    <Pressable onPress={onPress ?? undefined} disabled={!onPress} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: spacing.lg, paddingVertical: 7, backgroundColor: pressed ? c.primarySoft : 'transparent' })}>
      {lead}
      <View style={{ flex: 1, gap: 1 }}>
        <T numberOfLines={1} style={{ fontSize: 14, lineHeight: 19, fontWeight: '500' }}>
          {title}
        </T>
        {detail ? (
          <T variant="small" numberOfLines={1} color={late ? c.danger : c.textMuted} style={{ fontSize: 12, lineHeight: 16 }}>
            {detail}
          </T>
        ) : null}
        {below}
      </View>
      {typeof end === 'string' ? (
        <T variant="small" tabular style={{ fontWeight: '600' }}>
          {end}
        </T>
      ) : (
        end
      )}
    </Pressable>
  );
}
/** A list's lines: still reading, could not be read, empty, or its rows with a hair between them. */
function Lines({ source, empty, children }: { source: Source; empty?: string; children: React.ReactNode[] }) {
  const { t } = useTranslation();
  if (source.isError && !source.data) return <Retry source={source} />;
  if (!source.data) return <Skeleton height={90} width="90%" style={{ alignSelf: 'center', marginVertical: 8 }} />;
  if (!children.length)
    return (
      <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingVertical: 12 }}>
        {empty ?? t('m.list.empty')}
      </T>
    );
  return <Hairs>{children}</Hairs>;
}
function Hairs({ children }: { children: React.ReactNode[] }) {
  return (
    <>
      {children.map((child, i) => (
        <View key={i}>
          {i ? <Divider style={{ marginHorizontal: spacing.lg }} /> : null}
          {child}
        </View>
      ))}
    </>
  );
}
/** How pressing a row is; only what presses is marked. */
function Level({ why }: { why: unknown }) {
  const { lang } = useTheme();
  const level = levelOf(why, lang);
  return level && ['warning', 'danger'].includes(level.tone) ? <Badge label={level.words} tone={toneOf(level.tone)} /> : null;
}

type Tab = { key: string; label: string; count?: number; open?: () => void; action?: React.ReactNode; body: React.ReactNode };
/** Lists of one subject in one card, one shown at a time. */
function TabsCard({ title, tabs }: { title: string; tabs: Tab[] }) {
  const { t } = useTranslation();
  const { c, font, rtl } = useTheme();
  const [picked, setPicked] = useState(tabs[0]!.key);
  const at = tabs.find((x) => x.key === picked) ?? tabs[0]!;
  return (
    <Card padded={false} style={{ marginHorizontal: spacing.lg, paddingBottom: 6 }}>
      <View accessibilityLabel={title} style={{ ...rtl.row, alignItems: 'center', ...rtl.padding({ end: 10 }), paddingVertical: 8 }}>
        <HScroll style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 2 }}>
          <View style={{ ...rtl.row, gap: 2 }}>
            {tabs.map((x) => {
              const on = x === at;
              return (
                <Pressable key={x.key} onPress={() => setPicked(x.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: radius.pill }, on ? c.depth.well : null]}>
                  <T variant="small" color={on ? c.text : c.textMuted} style={font(on ? '600' : '500')}>
                    {x.label}
                    {on && x.count !== undefined ? <T variant="small" muted tabular>{`  ${x.count}`}</T> : null}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </HScroll>
        {at.action ?? (at.open ? <Go label={`${t('m.common.open')}: ${at.label}`} onPress={at.open} /> : null)}
      </View>
      {at.body}
    </Card>
  );
}

// ---------- the page ----------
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
  const words = useWords();
  const shares = useShares();
  const calm = shares[1]!;
  const [pulling, setPulling] = useState(false);
  // In turns, as on the web: this person's own work first, then the office's lists, then the feed.
  const overdue = useRows(MINE.overdue);
  const other = useRows(MINE.other);
  const today = useRows(MINE.today);
  const deals = useRows(known ? dealsAsk(commission) : null);
  const settled = (...s: Source[]) => s.every((q) => q.data || q.isError);
  const next = settled(overdue, other, deals);
  const approvals = useRows(next ? OFFICE.approvals : null);
  const sellers = useRows(next ? OFFICE.sellers : null);
  const buyers = useRows(next ? OFFICE.buyers : null);
  const projects = useRows(next ? OFFICE.projects : null);
  const calls = useRows(next ? OFFICE.calls : null);
  const contacts = useRows(next ? OFFICE.contacts : null);
  const website = useRows(next ? OFFICE.website : null);
  const teamOpen = useRows(next ? OFFICE.teamOpen : null);
  const teamOverdue = useRows(next ? OFFICE.teamOverdue : null);
  const feed = useFeed(next && settled(approvals, sellers, buyers, projects, calls, contacts, website, teamOpen, teamOverdue));

  const page = usePage({ path: '/dashboard' });
  const part = (key: string) => page.data?.view.children.find((n) => n.key === key);
  const served = (id: string | undefined) => page.data?.counts.answer.nodes.find((x) => x.id === id);
  const expiring = part('part.home.tile_expiring');
  const expiringCount = served(expiring?.id)?.value;
  const team = served(part('part.home.tile_team')?.id);
  const load = team?.groups?.filter((g) => MEMBER.test(g.key) && g.count > 0).sort((a, b) => b.count - a.count);

  const go = (to: string) => () => router.push(to as never);
  /** The menu page that holds a list, opened on that list. */
  const listAt = (path: string, s: Source) => {
    const id = s.data?.pages[0]?.view.id;
    return go(`/list${path}${id ? `?list=${id}` : ''}`);
  };
  const refresh = async () => {
    setPulling(true);
    await Promise.all([qc.invalidateQueries({ queryKey: ['rows', lang] }), qc.invalidateQueries({ queryKey: ['page', lang] })]).finally(() => setPulling(false));
  };
  const counted = (s: Source) => (countOf(s) === undefined ? {} : { count: countOf(s)! });

  const dealRows = [...rowsOf(deals)].sort((a, b) => (amount(b.cells[COMMISSION]) ?? -1) - (amount(a.cells[COMMISSION]) ?? -1));
  // A sum is shown only over every open deal, never over a part of them.
  const whole = !!deals.data && !deals.hasNextPage && (countOf(deals) ?? 0) <= dealRows.length;
  const fees = whole ? feesOf(dealRows) : null;
  const named = dealRows.length > shares.length ? shares.length - 1 : dealRows.length;
  const feeSlices: Slice[] = fees === null ? [] : [
    ...dealRows.slice(0, named).map((d, i) => ({ key: d.id, label: words(d.cells.title), value: amount(d.cells[COMMISSION]) ?? 0, color: shares[i]!, open: openRow({ type: 'record', id: d.id }) })),
    ...(dealRows.length > named ? [{ key: 'rest', label: t('dashboard.w.otherDeals', { n: dealRows.length - named }), value: feesOf(dealRows.slice(named)) ?? 0, color: shares[named]!, open: go('/list/deals') }] : []),
  ];
  const lateOf = (late: Source, rest: number, all: () => void): Slice[] => [
    { key: 'late', label: t('dashboard.col.overdue'), value: countOf(late) ?? 0, color: c.danger, open: listAt('/tasks', late) },
    { key: 'on-time', label: t('dashboard.w.onTime'), value: rest, color: calm, open: all },
  ];
  const office = [
    { key: 'sellers', label: t('dashboard.w.sellers'), source: sellers, open: listAt('/sellers', sellers) },
    { key: 'buyers', label: t('dashboard.w.buyers'), source: buyers, open: listAt('/buyers', buyers) },
    { key: 'deals', label: t('dashboard.openDeals'), source: deals, open: go('/list/deals') },
    { key: 'projects', label: t('dashboard.w.projects'), source: projects, open: listAt('/projects', projects) },
  ];
  const most = Math.max(0, ...office.map((o) => countOf(o.source) ?? 0));
  const stats = [
    { key: 'today', label: t('dashboard.kpi.today'), value: totalOf(today), open: go('/calendar') },
    { key: 'overdue', label: t('dashboard.w.overdue'), value: totalOf(overdue), open: listAt('/tasks', overdue) },
    { key: 'approvals', label: t('dashboard.w.approvals'), value: totalOf(approvals), open: listAt('/tasks', approvals) },
    ...(expiring && typeof expiringCount === 'number' ? [{ key: 'expiring', label: t('dashboard.kpi.expiring'), value: expiringCount, open: go(`/list/dashboard?list=${expiring.viewId}`) }] : []),
    { key: 'website', label: t('dashboard.w.website'), value: totalOf(website), open: go('/list/properties') },
  ];

  const tasks = (s: Source, empty: string) => (
    <Lines source={s} empty={empty}>
      {rowsOf(s).slice(0, ROWS).map(({ id, cells, extras }) => (
        <Line key={id} title={words(cells.title)} late={extras?.overdue === true} detail={words(typeof cells.due_at === 'string' ? dateTime(readable(cells.due_at), lang) : '', cells.parent)} end={<Level why={cells.why_now} />} onPress={openRow({ type: 'task', id })} />
      ))}
    </Lines>
  );
  const records = (s: Source) => (
    <Lines source={s}>
      {rowsOf(s).slice(0, ROWS).map(({ id, cells }) => (
        <Line key={id} title={words(cells.title)} detail={words(cells.stage, cells.source)} end={<Level why={cells.why_now} />} onPress={openRow({ type: 'record', id })} />
      ))}
    </Lines>
  );

  return (
    <Screen>
      <ScreenHeader title={t('nav.dashboard')} />
      <ScrollView contentContainerStyle={{ gap: 14, paddingTop: 2, paddingBottom: insets.bottom + 28 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} tintColor={c.primary} />}>
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: 2, paddingBottom: 8 }}>
          <View style={{ ...rtl.row, gap: 8 }}>
            {stats.map((s) => (
              <Pressable key={s.key} onPress={s.open} accessibilityRole="button" accessibilityLabel={`${s.label}: ${s.value}`} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 14, ...c.depth.row, transform: pressed ? [{ translateY: 1 }] : [] })}>
                <T variant="small">{s.label}</T>
                <T variant="bodyStrong" tabular color={s.key === 'overdue' && Number(s.value) > 0 ? c.danger : undefined}>
                  {s.value}
                </T>
              </Pressable>
            ))}
          </View>
        </HScroll>

        <HScroll snapToInterval={298} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 14 }}>
          <View style={{ ...rtl.row, gap: 12 }}>
            <RingChart title={t('dashboard.myTasks')} onOpen={go('/list/tasks')} source={[other, overdue]} empty={t('team.noTasks')} slices={lateOf(overdue, countOf(other) ?? 0, go('/list/tasks'))} centre={(countOf(overdue) ?? 0) + (countOf(other) ?? 0)} caption={t('dashboard.col.open')} />
            <RingChart title={t('dashboard.w.teamOpen')} onOpen={listAt('/tasks', teamOpen)} source={[teamOpen, teamOverdue]} empty={t('team.noTasks')} slices={lateOf(teamOverdue, Math.max(0, (countOf(teamOpen) ?? 0) - (countOf(teamOverdue) ?? 0)), listAt('/tasks', teamOpen))} centre={totalOf(teamOpen)} caption={t('dashboard.col.open')} />
            <Chart title={t('dashboard.w.office')}>
              {office.map((o) => (
                <Pressable key={o.key} onPress={o.open} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 10, paddingVertical: 5, opacity: pressed ? 0.6 : 1 })}>
                  <T variant="small" numberOfLines={1} style={{ flex: 1 }}>
                    {o.label}
                  </T>
                  <View style={{ width: 84 }}>
                    <Bar value={countOf(o.source) ?? 0} max={most} color={calm} />
                  </View>
                  <T variant="small" tabular style={{ width: 26, fontWeight: '600', textAlign: rtl.textEnd }}>
                    {totalOf(o.source)}
                  </T>
                </Pressable>
              ))}
            </Chart>
            {commission ? <RingChart title={t('dashboard.kpi.pipeline')} onOpen={go('/list/deals')} source={[deals]} empty={dealRows.length ? t('dashboard.w.noCommission') : t('dashboard.noDeals')} slices={feeSlices} centre={money(fees)} caption={t('dashboard.openDeals')} shown={(n) => money(n)} /> : null}
          </View>
        </HScroll>

        <TabsCard
          title={t('dashboard.myTasks')}
          tabs={[
            { key: 'overdue', label: t('dashboard.tab.overdue'), open: listAt('/tasks', overdue), ...counted(overdue), body: tasks(overdue, t('dashboard.w.noOverdue')) },
            { key: 'other', label: t('dashboard.tab.other'), open: go('/list/tasks'), ...counted(other), body: tasks(other, t('team.noTasks')) },
            { key: 'approvals', label: t('dashboard.tab.approvals'), open: listAt('/tasks', approvals), ...counted(approvals), body: tasks(approvals, t('dashboard.w.noApprovals')) },
          ]}
        />
        <TabsCard
          title={t('dashboard.w.office')}
          tabs={[
            {
              key: 'deals', label: t('dashboard.tab.deals'), open: go('/list/deals'), ...counted(deals),
              body: (
                <Lines source={deals} empty={t('dashboard.noDeals')}>
                  {dealRows.slice(0, ROWS).map(({ id, cells }) => {
                    const price = amount(cells.sale_price) ?? amount(cells.offer_price);
                    const fee = commission ? amount(cells[COMMISSION]) : null;
                    return <Line key={id} title={words(cells.title)} detail={words(tonedOf(cells.stage)?.label ?? cells.stage, price === null ? '' : money(price))} end={fee === null ? undefined : money(fee)} onPress={openRow({ type: 'record', id })} />;
                  })}
                </Lines>
              ),
            },
            { key: 'sellers', label: t('dashboard.tab.sellers'), open: listAt('/sellers', sellers), ...counted(sellers), body: records(sellers) },
            { key: 'buyers', label: t('dashboard.tab.buyers'), open: listAt('/buyers', buyers), ...counted(buyers), body: records(buyers) },
            { key: 'projects', label: t('dashboard.tab.projects'), open: listAt('/projects', projects), ...counted(projects), body: records(projects) },
          ]}
        />
        <TabsCard
          title={t('dashboard.liveFeed')}
          tabs={[
            { key: 'feed', label: t('dashboard.tab.feed'), ...feed },
            {
              key: 'calls', label: t('dashboard.tab.calls'),
              body: (
                <Lines source={calls}>
                  {rowsOf(calls).slice(0, ROWS).map(({ id, cells }) => {
                    const contact = (cells.contact as { id?: string } | null)?.id;
                    return <Line key={id} title={words(cells.contact) || words(cells.number)} detail={words(cells.outcome, typeof cells.when === 'string' ? dateTime(readable(cells.when), lang) : '')} onPress={contact ? openRow({ type: 'contact', id: contact }) : null} />;
                  })}
                </Lines>
              ),
            },
            { key: 'contacts', label: t('dashboard.tab.contacts'), open: go('/list/contacts'), body: <Lines source={contacts}>{rowsOf(contacts).slice(0, ROWS).map(({ id, cells }) => <Line key={id} title={words(cells.full_name)} detail={words(cells.contact_type, cells.phone_status)} onPress={openRow({ type: 'contact', id })} />)}</Lines> },
            { key: 'website', label: t('dashboard.tab.website'), open: go('/list/properties'), ...counted(website), body: <Lines source={website}>{rowsOf(website).slice(0, ROWS).map(({ id, cells }) => <Line key={id} title={words(cells.street)} detail={words(cells.city)} end={amount(cells.price) === null ? undefined : money(amount(cells.price))} onPress={openRow({ type: 'property', id })} />)}</Lines> },
          ]}
        />
        <TabsCard
          title={t('dashboard.team')}
          tabs={[
            {
              key: 'team', label: t('dashboard.team'), open: go('/team'),
              body: page.isError && !page.data ? (
                <Retry source={page} />
              ) : !load ? (
                page.data ? <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingVertical: 12 }}>{t('team.noTasks')}</T> : <Skeleton height={90} width="90%" style={{ alignSelf: 'center', marginVertical: 8 }} />
              ) : (
                <Hairs>
                  {load.slice(0, 6).map((p) => (
                    <Line key={p.key} title={p.label} lead={<Avatar name={p.label} size={32} />} detail={[t('team.openN', { n: p.count }), p.flagged > 0 ? t('team.overdueN', { count: p.flagged }) : ''].filter(Boolean).join(' · ')} below={<View style={{ marginTop: 4 }}><Bar value={p.count} late={p.flagged} max={load[0]!.count} color={calm} /></View>} onPress={go(`/team/${p.key}`)} />
                  ))}
                </Hairs>
              ),
            },
          ]}
        />
      </ScrollView>
    </Screen>
  );
}

/** What changed last, read again every minute while the app is open. */
function useFeed(ready: boolean): Pick<Tab, 'action' | 'body'> {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const openRow = useOpenRow();
  const words = useWords();
  const records = useRows(ready ? recent('last_activity') : null, undefined, { every: 60_000 });
  const created = useRows(ready ? recent('created_at') : null, undefined, { every: 60_000 });
  const completed = useRows(ready ? recent('completed_at') : null, undefined, { every: 60_000 });
  const sources = [records, created, completed];
  const loading = !ready || sources.some((s) => s.isFetching);
  const failed = sources.some((s) => s.isError);
  const entries = EVENTS.flatMap((field, i) =>
    rowsOf(sources[i]!).flatMap(({ id, cells }) => {
      const at = readable(words(cells[field]));
      if (!Number.isFinite(Date.parse(at))) return [];
      const record = field === 'last_activity';
      return [{ key: field + id, id, field, at, type: record ? 'record' : 'task', title: words(cells.title), detail: record ? words(cells.pipeline, cells.stage) : words(cells.assignee) }];
    }),
  )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, ROWS);
  return {
    action: <Go label={t('common.retry')} onPress={() => sources.forEach((s) => void s.refetch())} icon={<RefreshCw size={16} color={loading ? c.border : c.textMuted} />} />,
    body: !entries.length ? (
      <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingVertical: 12 }}>
        {failed ? t('dashboard.partialFeed') : loading ? '…' : t('dashboard.quiet')}
      </T>
    ) : (
      <Hairs>
        {entries.map((e) => (
          <Line key={e.key} title={e.title} detail={[relative(e.at, lang), t(`dashboard.${e.field}`), e.detail].filter(Boolean).join(' · ')} onPress={openRow({ type: e.type, id: e.id })} />
        ))}
      </Hairs>
    ),
  };
}
