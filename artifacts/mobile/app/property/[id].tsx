import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, ExternalLink, ImageOff, MapPin, Plus, User } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TaskCard } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, KV, ListSkeleton, SectionHeader, T } from '@/src/components/ui';
import { useProperty } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dateShort, dayDiff, money, number } from '@/src/i18n/format';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { Property } from '@/src/types';
import { mapsUrl, openUrl } from '@/src/utils/phone';

function pick<K extends keyof Property['verifiedData']>(p: Property, k: K): { value: Property['verifiedData'][K]; verified: boolean } {
  const v = p.verifiedData[k];
  if (v != null && v !== '') return { value: v, verified: true };
  return { value: p.mlsData[k], verified: false };
}

export default function PropertySheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, settings } = useMe();
  const q = useProperty(id);
  const actions = useTaskActions();
  const [photoIdx, setPhotoIdx] = useState(0);

  if (q.isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader close />
        <ListSkeleton rows={3} />
      </View>
    );
  }
  if (q.isError || !q.data) {
    const notFound = (q.error as { code?: string } | null)?.code === 'not_found';
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader close />
        {notFound ? <EmptyState title={t('m.property.notFound')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />}
      </View>
    );
  }

  const { property: p, owner, tenants, tasks, deals } = q.data;
  const price = pick(p, 'price');
  const beds = pick(p, 'beds');
  const baths = pick(p, 'baths');
  const sqft = pick(p, 'sqft');
  const year = pick(p, 'yearBuilt');
  const lot = pick(p, 'lotSize');
  const taxes = pick(p, 'taxes');
  const ptype = pick(p, 'propertyType');
  const desc = pick(p, 'description');
  const fullAddress = `${p.address.street}, ${p.address.city}, ${p.address.state} ${p.address.zip}`;
  const mine = deals.some((d) => d.ownerUserId === user.id) || tasks.length > 0;
  const exclDays = p.exclusivityEndsAt ? dayDiff(p.exclusivityEndsAt) : null;
  const photoW = width;

  const Verified = ({ on }: { on: boolean }) => (on ? <BadgeCheck size={14} color={c.success} /> : null);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader close title={p.address.street} subtitle={`${p.address.city}, ${p.address.state}`} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {p.photos.length ? (
          <View>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPhotoIdx(Math.round(e.nativeEvent.contentOffset.x / photoW))}>
              {p.photos.map((src) => (
                <Image key={src} source={{ uri: src }} style={{ width: photoW, height: photoW * 0.62 }} contentFit="cover" transition={200} />
              ))}
            </ScrollView>
            {p.photos.length > 1 ? (
              <View style={{ position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 5 }}>
                {p.photos.map((_, i) => (
                  <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === photoIdx ? '#fff' : 'rgba(255,255,255,0.5)' }} />
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ height: 160, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, gap: 6 }}>
            <ImageOff size={24} color={c.textMuted} />
            <T variant="small" muted>
              {t('m.property.noPhotos')}
            </T>
          </View>
        )}

        <View style={{ padding: spacing.lg, gap: 14 }}>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Badge label={t(`enum.propertyStatus.${p.status}`)} tone={p.status === 'active' ? 'success' : p.status === 'pending' ? 'warning' : 'neutral'} />
              <Badge label={t(`stages.${p.stage}`, { defaultValue: p.stage })} />
              {p.mlsNumber ? <Badge label={`${t('m.property.mls')} ${p.mlsNumber}`} /> : null}
              {!mine ? <Badge label={t('m.property.notMine')} tone="info" /> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <T variant="display" tabular>
                {money(price.value)}
              </T>
              <Verified on={price.verified} />
            </View>
            <Pressable onPress={() => void openUrl(mapsUrl(fullAddress))} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} color={c.primary} />
              <T variant="small" color={c.primary}>
                {fullAddress}
              </T>
            </Pressable>
          </View>

          {exclDays != null ? (
            <View style={{ padding: 12, borderRadius: radius.card, backgroundColor: exclDays <= settings.followUpTimeframes.exclusivityWarningDays ? c.warningSoft : c.card, borderWidth: 1, borderColor: c.border }}>
              <T variant="small">
                {t('m.property.exclusivityEnds')} {dateShort(p.exclusivityEndsAt!, lang)} · {exclDays < 0 ? t('m.property.ended') : t('m.property.daysLeft', { count: exclDays })}
              </T>
            </View>
          ) : null}

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.border, marginBottom: 6 }}>
              {[
                [t('m.property.beds'), beds],
                [t('m.property.baths'), baths],
                [t('m.property.sqft'), { value: sqft.value != null ? number(sqft.value as number) : null, verified: sqft.verified }],
              ].map(([label, v], i) => (
                <View key={i} style={{ alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <T variant="heading" tabular>
                      {(v as { value: unknown }).value != null ? String((v as { value: unknown }).value) : '—'}
                    </T>
                    <Verified on={(v as { verified: boolean }).verified} />
                  </View>
                  <T variant="caption" muted>
                    {label as string}
                  </T>
                </View>
              ))}
            </View>
            <KV label={t('m.property.type')} value={ptype.value ?? null} trailing={<Verified on={ptype.verified} />} />
            <KV label={t('m.property.yearBuilt')} value={year.value != null ? String(year.value) : null} trailing={<Verified on={year.verified} />} />
            <KV label={t('m.property.lotSize')} value={lot.value ?? null} trailing={<Verified on={lot.verified} />} />
            <KV label={t('m.property.taxes')} value={taxes.value != null ? money(taxes.value) : null} trailing={<Verified on={taxes.verified} />} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <BadgeCheck size={14} color={c.success} />
              <T variant="caption" muted>
                {t('m.property.verified')}
              </T>
            </View>
          </Card>

          {desc.value ? <T variant="small">{desc.value}</T> : null}

          <SectionHeader title={t('m.property.people')} style={{ paddingHorizontal: 0 }} />
          {owner ? (
            <Card onPress={() => router.push(`/contact/${owner.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={`${owner.firstName} ${owner.lastName}`} size={40} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong">
                    {owner.firstName} {owner.lastName}
                  </T>
                  <T variant="small" muted>
                    {t('m.property.owner')}
                  </T>
                </View>
              </View>
            </Card>
          ) : (
            <T variant="small" muted>
              {t('property.noOwner')}
            </T>
          )}
          {tenants.map((tn) => (
            <Card key={tn.id} onPress={() => router.push(`/contact/${tn.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={`${tn.firstName} ${tn.lastName}`} size={40} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong">
                    {tn.firstName} {tn.lastName}
                  </T>
                  <T variant="small" muted>
                    {t('contact.tenant')}
                  </T>
                </View>
                <User size={16} color={c.textMuted} />
              </View>
            </Card>
          ))}

          {deals.length ? (
            <>
              <SectionHeader title={t('m.property.deals')} style={{ paddingHorizontal: 0 }} />
              {deals.map((d) => (
                <Card key={d.id} onPress={() => void openUrl(`${settings.webUrl}/deals/${d.id}`)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <T variant="bodyStrong">
                        {t(`enum.dealType.${d.type}`)} · {money(d.price)}
                      </T>
                      <T variant="small" muted>
                        {t(`stages.${d.stage}`, { defaultValue: d.stage })} · {t('m.deal.commission')} {money(d.commissionOverride ?? d.commissionExpected)}
                      </T>
                    </View>
                    <ExternalLink size={16} color={c.textMuted} />
                  </View>
                </Card>
              ))}
              <T variant="caption" muted>
                {t('m.deal.openWeb')}
              </T>
            </>
          ) : null}

          <SectionHeader
            title={t('m.property.myTasks')}
            style={{ paddingHorizontal: 0 }}
            action={<Button title={t('tasks.newTask')} size="sm" variant="ghost" icon={<Plus size={14} color={c.primary} />} onPress={() => router.push({ pathname: '/task/new', params: { propertyId: p.id } })} />}
          />
          {tasks.length === 0 ? (
            <T variant="small" muted>
              {t('m.contact.noOpenTasks')}
            </T>
          ) : (
            <View style={{ gap: 10, marginHorizontal: -spacing.lg }}>
              {tasks.map((task) => (
                <TaskCard key={task.id} task={task} contactName={owner && task.relatedContactId === owner.id ? `${owner.firstName} ${owner.lastName}` : null} onComplete={actions.doComplete} onSnooze={actions.openSnooze} />
              ))}
            </View>
          )}

          <Button title={t('m.property.openWeb')} variant="outline" icon={<ExternalLink size={16} color={c.text} />} onPress={() => void openUrl(`${settings.webUrl}/properties/${p.id}`)} />
          <T variant="caption" muted style={{ textAlign: 'center' }}>
            {t('m.property.webOnly')}
          </T>
        </View>
      </ScrollView>
      {actions.snoozeSheet}
    </View>
  );
}
