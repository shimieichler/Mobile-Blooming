/** "New" on a list: a contact, a property, or a record by the form the platform serves for it. */
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { z } from 'zod';
import { action, request } from '@/src/api/live';
import { Input, Pill, useToast } from '@/src/components/ui';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { newId } from '@/src/utils/newId';
import { normalizePhone } from '@/src/utils/phone';
import { AddressEditor, NO_ADDRESS, type Address } from './AddressEditor';
import { fetchOptions, fetchRows, type CreateField, type CreateLayout, type Link, type RowCtx, type RowsAnswer } from './api';
import { FieldEditor, Labelled, PickerField, type FormValue, type Picked } from './fields';
import { FormModal } from './FormModal';
import { useChoices, useFieldOptions, type Making } from './hooks';
import { useOpenRow } from './open';
import { useFieldErrors, useRefreshRecords, useRefusalWords } from './writes';

type Made = { id: string; label: string };
type FormProps = { onClose: () => void; onMade: (row: Made) => void };

/** Sends a new row. Its id is made once, so pressing Save again after a lost answer never makes a second one. */
function useCreate(entity: string, fieldOf: (path: string) => string | undefined, onMade: (row: Made) => void) {
  const refresh = useRefreshRecords();
  const words = useRefusalWords();
  const marks = useFieldErrors();
  const [id] = useState(newId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = async (values: Record<string, unknown>, label: (made: { title?: string }) => string, links: Link[] = []) => {
    setSaving(true);
    setError(null);
    setErrors({});
    try {
      const made = await action<{ title?: string }>('create', { entity, values: { id, ...values }, ...(links.length ? { links } : {}) });
      refresh();
      onMade({ id, label: label(made) });
    } catch (e) {
      const marked = marks(e, fieldOf);
      setErrors(marked);
      setError(words(e));
    } finally {
      setSaving(false);
    }
  };
  return { create, saving, error, errors, setErrors };
}

const Pills = ({ options, value, onChange }: { options: { key: string; label: string }[]; value: string | null; onChange: (key: string) => void }) => {
  const { rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Pill key={o.key} label={o.label} selected={o.key === value} onPress={() => onChange(o.key)} />
      ))}
    </View>
  );
};

const CONTACT_PATHS: Record<string, string> = { firstName: 'firstName', lastName: 'lastName', contactType: 'type', phones: 'phone', emails: 'email', address: 'address', source: 'source' };
type Me = { permissions: { key: string; effect: string; scope: string }[] };
function ContactForm({ onClose, onMade }: FormProps) {
  const { t } = useTranslation();
  const { user } = useMe();
  const types = useChoices('contactTypes');
  const languages = useChoices('contactLanguages');
  const sources = useChoices('sources');
  // Someone who may only assign their own contacts gets every contact they add.
  const me = useQuery({ queryKey: ['me', user.id], queryFn: () => request<Me>('GET', '/me'), staleTime: 60_000 });
  const anyone = !!me.data?.permissions.some((p) => p.key === 'contact:assign' && p.effect === 'allow' && p.scope === 'all');
  const [type, setType] = useState<string | null>(null);
  const [name, setName] = useState({ first: '', last: '' });
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState<Address>(NO_ADDRESS);
  const [language, setLanguage] = useState('en');
  const [source, setSource] = useState<FormValue>('manual');
  const [mine, setMine] = useState(false);
  const { create, saving, error, errors, setErrors } = useCreate('contact', (path) => CONTACT_PATHS[path.split('.')[0]!], onMade);
  const first = name.first.trim();
  const last = name.last.trim();
  const ready = !!type && !!first && !!last && !!source && (!!phone.trim() || !!email.trim()) && !me.isLoading;
  const save = () => {
    const number = phone.trim() ? normalizePhone(phone) : null;
    const mail = email.trim().toLowerCase();
    const wrong: Record<string, string> = {
      ...(phone.trim() && !number ? { phone: t('m.contact.error.badPhone') } : {}),
      ...(mail && !z.string().email().safeParse(mail).success ? { email: t('m.form.badEmail') } : {}),
    };
    setErrors(wrong);
    if (Object.keys(wrong).length) return;
    void create(
      {
        firstName: first,
        lastName: last,
        contactType: [type],
        source,
        language,
        phones: number ? [{ number }] : [],
        emails: mail ? [mail] : [],
        ...(Object.values(address).some(Boolean) ? { address } : {}),
        ...(!anyone || mine ? { assignTo: user.id } : {}),
      },
      () => `${first} ${last}`,
    );
  };
  return (
    <FormModal visible title={t('m.form.newContact')} error={error} saving={saving} disabled={!ready} onSave={save} onClose={onClose}>
      <Labelled label={t('m.contact.type')} error={errors.type}>
        <Pills options={types} value={type} onChange={setType} />
      </Labelled>
      <Labelled label={t('m.contact.firstName')} error={errors.firstName}>
        <Input value={name.first} onChangeText={(s) => setName((n) => ({ ...n, first: s }))} accessibilityLabel={t('m.contact.firstName')} autoCorrect={false} />
      </Labelled>
      <Labelled label={t('m.contact.lastName')} error={errors.lastName}>
        <Input value={name.last} onChangeText={(s) => setName((n) => ({ ...n, last: s }))} accessibilityLabel={t('m.contact.lastName')} autoCorrect={false} />
      </Labelled>
      <Labelled label={t('common.phone')} error={errors.phone ?? (!phone.trim() && !email.trim() && first && last ? t('m.form.phoneOrEmail') : undefined)}>
        <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="(845) 555-0100" accessibilityLabel={t('common.phone')} />
      </Labelled>
      <Labelled label={t('common.email')} error={errors.email}>
        <Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('common.email')} />
      </Labelled>
      <AddressEditor entity="contact" value={address} onChange={setAddress} error={errors.address} />
      <Labelled label={t('common.language')}>
        <Pills options={languages} value={language} onChange={setLanguage} />
      </Labelled>
      <FieldEditor label={t('common.source')} type="choice" options={sources} value={source} onChange={setSource} error={errors.source} />
      {anyone ? (
        <Labelled label={t('common.assignedAgent')}>
          <Pills options={[{ key: '', label: t('common.unassigned') }, { key: user.id, label: user.name }]} value={mine ? user.id : ''} onChange={(k) => setMine(k !== '')} />
        </Labelled>
      ) : null}
    </FormModal>
  );
}

const PROPERTY_FIELDS = [
  { key: 'price', type: 'money' },
  { key: 'propertyType', type: 'choice' },
  { key: 'beds', type: 'number' },
  { key: 'baths', type: 'number' },
  { key: 'sqft', type: 'number' },
  { key: 'yearBuilt', type: 'number' },
] as const;
function PropertyForm({ onClose, onMade }: FormProps) {
  const { t } = useTranslation();
  const types = useFieldOptions('property', 'property_type');
  const [address, setAddress] = useState<Address>(NO_ADDRESS);
  const [values, setValues] = useState<Record<string, FormValue>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const { create, saving, error, errors } = useCreate('property', (path) => path.split('.')[0], onMade);
  const street = address.street?.trim();
  const save = () => {
    const { baths, ...rest } = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== ''));
    void create({ kind: 'house', address: { ...address, street }, ...rest, ...(baths === undefined ? {} : { baths: String(baths) }) }, () => street!);
  };
  return (
    <FormModal visible title={t('m.form.newProperty')} error={error} saving={saving} disabled={!street || Object.values(bad).some(Boolean)} onSave={save} onClose={onClose}>
      <AddressEditor entity="property" value={address} onChange={setAddress} error={errors.address} />
      {PROPERTY_FIELDS.map(({ key, type }) => (
        <FieldEditor key={key} label={t(`field.${key}`)} type={type} options={types} value={values[key] ?? null} onChange={(v) => setValues((s) => ({ ...s, [key]: v }))} onInvalid={(b) => setBad((s) => ({ ...s, [key]: b }))} error={errors[key]} />
      ))}
    </FormModal>
  );
}

function setAt(into: Record<string, unknown>, path: string[], value: unknown) {
  let at = into;
  for (const key of path.slice(0, -1)) at = (at[key] ??= {}) as Record<string, unknown>;
  at[path[path.length - 1]!] = value;
}
const words = (cell: unknown): string => (typeof cell === 'string' ? cell : ((cell as { label?: string; title?: string } | null)?.label ?? (cell as { title?: string } | null)?.title ?? ''));

function RecordForm({ create: layout, answer, ctx, onClose, onMade }: FormProps & { create: CreateLayout; answer: RowsAnswer; ctx?: RowCtx }) {
  const { t } = useTranslation();
  const { view, fixed } = answer;
  // A record opened from another one is already tied to it.
  const asked = layout.fields.filter((f) => !(f.link && f.link.role === fixed?.link?.role));
  const [values, setValues] = useState<Record<string, FormValue>>({});
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [making, setMaking] = useState<CreateField | null>(null);
  const { create, saving, error, errors } = useCreate(view.entity, (path) => layout.fields.find((f) => f.input?.join('.') === path)?.key, onMade);
  const has = (f: CreateField) => values[f.key] !== undefined && values[f.key] !== null && values[f.key] !== '';
  const put = (f: CreateField, option: Picked | null) => {
    const own = [{ key: f.key, value: option?.key ?? null, label: option?.label ?? '' }];
    // A field that starts from this pick (a deal's source from its buyer) takes the picked row's value.
    for (const to of asked) {
      const cell = to.defaultFrom?.from === f.key ? option?.cells?.[to.defaultFrom.column] : undefined;
      const from = typeof cell === 'object' ? ((cell as { key?: string; id?: string } | null)?.key ?? (cell as { id?: string } | null)?.id) : cell;
      if (from !== undefined && from !== null) own.push({ key: to.key, value: String(from), label: words(cell) });
    }
    setValues((s) => ({ ...s, ...Object.fromEntries(own.map((o) => [o.key, o.value])) }));
    setLabels((s) => ({ ...s, ...Object.fromEntries(own.map((o) => [o.key, o.label])) }));
  };
  const load = (f: CreateField) => async (search: string): Promise<Picked[]> => {
    if (!f.pick) return fetchOptions({ list: view.id, entity: view.entity, ctx }, f.key, search);
    const { rows } = await fetchRows({ list: f.pick.view.id, limit: 20, ...(search ? { search } : {}) });
    return rows.map((r) => ({ key: r.id, label: words(r.cells[f.pick!.label]) || '—', cells: r.cells }));
  };
  const save = () => {
    const sent = JSON.parse(JSON.stringify(fixed?.values ?? {})) as Record<string, unknown>;
    const links: Link[] = fixed?.link ? [fixed.link] : [];
    for (const f of asked.filter(has)) {
      if (f.link) {
        const far = { type: f.link.target, id: values[f.key] as string };
        links.push(f.link.direction === 'from' ? { role: f.link.role, to: far } : { role: f.link.role, from: far });
      } else if (f.input) setAt(sent, f.input, values[f.key]);
    }
    void create(sent, (made) => made.title ?? layout.singular, links);
  };
  return (
    <FormModal visible title={t('m.form.newOf', { label: layout.singular })} error={error} saving={saving} disabled={!asked.every((f) => !f.required || has(f)) || Object.values(bad).some(Boolean)} onSave={save} onClose={onClose}>
      {asked.map((f) =>
        f.link || f.type === 'choice' ? (
          <Labelled key={f.key} label={f.label} error={errors[f.key]}>
            <PickerField
              label={f.label}
              value={(values[f.key] as string | undefined) ?? null}
              valueLabel={labels[f.key]}
              name={['create', view.id, ctx?.id, f.key]}
              load={load(f)}
              onPick={(o) => put(f, o)}
              makeNew={f.allowNew && (f.link?.target === 'contact' || f.link?.target === 'property') ? { label: t('m.form.newPart', { label: f.label }), onPress: () => setMaking(f) } : undefined}
            />
          </Labelled>
        ) : (
          <FieldEditor key={f.key} label={f.label} type={f.type} value={values[f.key] ?? null} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} onInvalid={(b) => setBad((s) => ({ ...s, [f.key]: b }))} error={errors[f.key]} />
        ),
      )}
      {making ? (
        <PartForm
          target={making.link!.target}
          onClose={() => setMaking(null)}
          onMade={(row) => {
            put(making, { key: row.id, label: row.label });
            setMaking(null);
          }}
        />
      ) : null}
    </FormModal>
  );
}
const PartForm = ({ target, ...rest }: FormProps & { target: string }) => (target === 'property' ? <PropertyForm {...rest} /> : <ContactForm {...rest} />);

export function CreateModal({ visible, making, answer, ctx, onClose }: { visible: boolean; making: Making; answer: RowsAnswer; ctx?: RowCtx; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const openRow = useOpenRow();
  if (!visible) return null;
  const onMade = ({ id, label }: Made) => {
    onClose();
    const open = openRow({ type: answer.view.entity, id });
    toast.show(`${t('m.form.created')}: ${label}`, 'success', open ? { label: t('m.common.open'), onPress: open } : undefined);
  };
  return making.entity === 'record' ? <RecordForm create={making.create} answer={answer} ctx={ctx} onClose={onClose} onMade={onMade} /> : <PartForm target={making.entity} onClose={onClose} onMade={onMade} />;
}
