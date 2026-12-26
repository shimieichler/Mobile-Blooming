import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, ErrorState, IconButton, Input, ListSkeleton, Pill, Screen, T, useToast } from '@/src/components/ui';
import { useContact, useUpdateContact } from '@/src/features/hooks';
import { useChoices, useFieldOptions } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import type { Contact } from '@/src/types';
import { errorKey } from '@/src/utils/errorKey';
import { draftOf, readDraft, type ContactDraft, type EditError, type EditErrors, type Entry } from '@/src/utils/contactEdit';

export default function EditContactScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const q = useContact(id);
  if (q.data) return <EditForm contact={q.data.contact} />;
  return (
    <Screen>
      <ScreenHeader close title={t('m.contact.edit')} />
      {q.isError ? <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} /> : <ListSkeleton rows={3} />}
    </Screen>
  );
}

function Field({ label, error, children }: { label: string; error?: EditError; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  return (
    <View>
      <T variant="label" muted style={{ marginBottom: 8 }}>
        {label}
      </T>
      {children}
      {error ? (
        <T variant="small" color={c.danger} style={{ marginTop: 4 }}>
          {t(`m.contact.error.${error}`)}
        </T>
      ) : null}
    </View>
  );
}

function EntryList({ label, addLabel, rows, errors, onChange, input }: { label: string; addLabel: string; rows: Entry[]; errors: EditErrors; onChange: (rows: Entry[]) => void; input: TextInputProps }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" muted>
        {label}
      </T>
      {rows.map((row, i) => (
        <View key={row.key}>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 4 }}>
            <Input
              {...input}
              value={row.value}
              onChangeText={(value) => onChange(rows.map((r) => (r.key === row.key ? { ...r, value } : r)))}
              accessibilityLabel={`${label} ${i + 1}`}
              autoCorrect={false}
              autoCapitalize="none"
              autoFocus={row.was === null && !row.value}
              containerStyle={{ flex: 1 }}
              style={{ writingDirection: 'ltr' }}
            />
            <IconButton label={`${t('common.remove')} ${label} ${i + 1}`} icon={<Trash2 size={18} color={c.textMuted} />} onPress={() => onChange(rows.filter((r) => r.key !== row.key))} />
          </View>
          {errors[row.key] ? (
            <T variant="small" color={c.danger} style={{ marginTop: 4 }}>
              {t(`m.contact.error.${errors[row.key]}`)}
            </T>
          ) : null}
        </View>
      ))}
      <Button title={addLabel} variant="secondary" size="sm" icon={<Plus size={16} color={c.primary} />} onPress={() => onChange([...rows, { key: `new${Date.now()}`, was: null, value: '' }])} />
    </View>
  );
}

function EditForm({ contact }: { contact: Contact }) {
  const { t } = useTranslation();
  const contactTypes = useChoices('contactTypes');
  const languages = useChoices('contactLanguages');
  const cities = useFieldOptions('contact', 'city');
  const { c, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // The saved contact the form started from, kept even if the contact refreshes behind it.
  const [base] = useState(contact);
  const update = useUpdateContact(base);
  const [draft, setDraft] = useState(() => draftOf(base));
  const [errors, setErrors] = useState<EditErrors>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(base));
  const set = (patch: Partial<ContactDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
  };
  const setAddress = (patch: Partial<ContactDraft['address']>) => set({ address: { ...draft.address, ...patch } });

  const save = () => {
    const read = readDraft(draft, base);
    setErrors(read.errors);
    if (!read.edit) {
      toast.show(t('m.contact.error.check'), 'error');
      return;
    }
    update.mutate(read.edit, {
      onSuccess: () => {
        toast.show(t('m.contact.saved'), 'success');
        router.back();
      },
      onError: (e) => toast.show(t(errorKey(e, 'm.contact.error.save')), 'error'),
    });
  };

  const pills = { ...rtl.row, flexWrap: 'wrap' as const, gap: 8 };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader close title={t('m.contact.edit')} />
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ padding: spacing.lg, gap: 16, paddingBottom: 24 }} bottomOffset={24} style={{ flex: 1 }}>
        <Field label={t('m.contact.firstName')} error={errors.firstName}>
          <Input value={draft.firstName} onChangeText={(firstName) => set({ firstName })} accessibilityLabel={t('m.contact.firstName')} />
        </Field>
        <Field label={t('m.contact.lastName')} error={errors.lastName}>
          <Input value={draft.lastName} onChangeText={(lastName) => set({ lastName })} accessibilityLabel={t('m.contact.lastName')} />
        </Field>
        <Field label={t('m.contact.company')}>
          <Input value={draft.company} onChangeText={(company) => set({ company })} accessibilityLabel={t('m.contact.company')} />
        </Field>
        <EntryList label={t('common.phone')} addLabel={t('m.contact.addPhone')} rows={draft.phones} errors={errors} onChange={(phones) => set({ phones })} input={{ keyboardType: 'phone-pad' }} />
        <EntryList label={t('common.email')} addLabel={t('m.contact.addEmail')} rows={draft.emails} errors={errors} onChange={(emails) => set({ emails })} input={{ keyboardType: 'email-address' }} />
        <Field label={t('m.contact.type')}>
          <View style={pills}>
            {contactTypes.map(({ key: r, label: name }) => {
              const on = draft.roles.includes(r);
              return <Pill key={r} label={name} selected={on} onPress={() => set({ roles: on ? draft.roles.filter((x) => x !== r) : [...draft.roles, r] })} />;
            })}
          </View>
        </Field>
        <Field label={t('common.language')}>
          <View style={pills}>
            {languages.map(({ key: l, label: name }) => (
              <Pill key={l} label={name} selected={draft.language === l} onPress={() => set({ language: l })} />
            ))}
          </View>
        </Field>
        <Field label={t('common.street')}>
          <Input value={draft.address.street} onChangeText={(street) => setAddress({ street })} accessibilityLabel={t('common.street')} />
        </Field>
        <Field label={t('m.contact.city')}>
          <View style={pills}>
            {cities.map(({ key: x, label: name }) => (
              <Pill key={x} label={name} selected={draft.address.city === x} onPress={() => setAddress({ city: draft.address.city === x ? null : x })} />
            ))}
          </View>
        </Field>
        <View style={{ ...rtl.row, gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Field label={t('m.contact.state')}>
              <Input value={draft.address.state} onChangeText={(state) => setAddress({ state })} autoCapitalize="characters" accessibilityLabel={t('m.contact.state')} />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('m.contact.zip')}>
              <Input value={draft.address.zip} onChangeText={(zip) => setAddress({ zip })} keyboardType="numbers-and-punctuation" accessibilityLabel={t('m.contact.zip')} />
            </Field>
          </View>
        </View>
        <Field label={t('m.contact.sourceDetail')}>
          <Input value={draft.sourceDetail} onChangeText={(sourceDetail) => set({ sourceDetail })} accessibilityLabel={t('m.contact.sourceDetail')} />
        </Field>
        <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <T style={{ flex: 1 }}>{t('contact.dnc')}</T>
          <Switch value={draft.doNotContact} onValueChange={(doNotContact) => set({ doNotContact })} accessibilityLabel={t('contact.dnc')} trackColor={{ true: c.danger }} thumbColor="#fff" />
        </View>
      </KeyboardAwareScrollViewCompat>
      <View style={{ padding: spacing.lg, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button title={t('m.contact.save')} fullWidth size="lg" disabled={!dirty} loading={update.isPending} onPress={save} />
      </View>
    </View>
  );
}
