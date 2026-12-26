/** An address: suggestions as it is typed (the platform's own lookup), and every part open to type or correct. */
import { useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { MapPin } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { request } from '@/src/api/live';
import { Card, Input, SheetOption, T } from '@/src/components/ui';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { fetchOptions, type Option } from './api';
import { FieldEditor, Labelled, PickerField } from './fields';
import { useFieldOptions } from './hooks';

export type Address = { street: string | null; city: string | null; state: string | null; zip: string | null; area: string | null };
export const NO_ADDRESS: Address = { street: null, city: null, state: null, zip: null, area: null };
type Found = { suggestions: { id: string; text: string }[]; address?: { street: string; city: string; state: string; zip: string; area: string }; unavailable?: boolean };
const lookUp = (ask: { session: string; input?: string; placeId?: string }) => request<Found>('POST', '/address-lookup', ask);

const same = (s: string) => s.trim().toLowerCase().replace(/[_-]/g, ' ');
const match = (options: Option[], name: string) => (name ? options.find((o) => same(o.label) === same(name) || same(o.key) === same(name)) : undefined);

export function AddressEditor({ entity, value, onChange, error }: { entity: 'contact' | 'property'; value: Address; onChange: (a: Address) => void; error?: string }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const cities = useFieldOptions(entity, 'city');
  const areas = useQuery({ queryKey: ['options', lang, entity, 'area', ''], queryFn: () => fetchOptions({ entity }, 'area', ''), staleTime: 60_000 }).data ?? [];
  const session = useRef(randomUUID());
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const input = useDebounced(typed, 350).trim();
  const found = useQuery({ queryKey: ['addressLookup', input], queryFn: () => lookUp({ session: session.current, input }), enabled: input.length >= 3, retry: false, gcTime: 0 });
  const offered = typed.trim().length >= 3 ? (found.data?.suggestions ?? []) : [];
  const offline = input.length >= 3 && (found.isError || found.data?.unavailable === true);

  const choose = async (placeId: string) => {
    setTyped('');
    setNote(t('m.form.addressLoading'));
    try {
      const a = (await lookUp({ session: session.current, placeId })).address;
      if (!a) throw new Error('no address');
      const city = match(cities, a.city);
      const area = match(areas, a.area) ?? match(areas, a.city);
      // A town outside the office's list stays in the street line; it is never saved as a city.
      onChange({ street: [a.street, city ? '' : a.city].filter(Boolean).join(', ') || null, city: city?.key ?? null, state: a.state || null, zip: a.zip || null, area: area?.key ?? null });
      setNote(!city && a.city ? t('m.form.unknownCity') : null);
    } catch {
      setNote(t('m.form.addressOffline'));
    } finally {
      session.current = randomUUID();
    }
  };
  const set = (part: Partial<Address>) => onChange({ ...value, ...part });
  return (
    <View style={{ gap: 14 }}>
      <Labelled label={t('m.form.street')} error={error}>
        <Input
          value={value.street ?? ''}
          onChangeText={(s) => {
            set({ street: s || null });
            setTyped(s);
            setNote(null);
          }}
          autoCorrect={false}
          accessibilityLabel={t('m.form.street')}
          placeholder={t('m.form.streetHint')}
        />
        {offered.length ? (
          <Card padded={false} style={{ padding: 4 }}>
            {offered.map((s) => (
              <SheetOption key={s.id} label={s.text} icon={<MapPin size={18} color={c.textMuted} />} onPress={() => void choose(s.id)} />
            ))}
            <T variant="caption" muted style={{ padding: 8 }}>
              Google Maps
            </T>
          </Card>
        ) : null}
        {note || offline ? (
          <T variant="small" muted>
            {note ?? t('m.form.addressOffline')}
          </T>
        ) : null}
      </Labelled>
      <FieldEditor label={t('m.form.city')} type="choice" options={cities} value={value.city} onChange={(v) => set({ city: v as string | null })} />
      <View style={{ ...rtl.row, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <FieldEditor label={t('m.form.state')} type="text" maxLength={2} value={value.state} onChange={(v) => set({ state: typeof v === 'string' ? v.toUpperCase() : null })} />
        </View>
        <View style={{ flex: 1 }}>
          <FieldEditor label={t('m.form.zip')} type="text" maxLength={10} value={value.zip} onChange={(v) => set({ zip: v as string | null })} />
        </View>
      </View>
      <Labelled label={t('common.area')}>
        <PickerField label={t('common.area')} value={value.area} valueLabel={areas.find((a) => a.key === value.area)?.label} name={[entity, 'area']} load={(s) => fetchOptions({ entity }, 'area', s)} onPick={(o) => set({ area: o?.key ?? null })} />
      </Labelled>
    </View>
  );
}
