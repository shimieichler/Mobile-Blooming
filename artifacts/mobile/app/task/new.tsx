import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { taskTypeIcon } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, Input, Pill, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useContact, useContactPages, useTaskMutations } from '@/src/features/hooks';
import { useDebounced } from '@/src/features/useDebounced';
import { dateTime } from '@/src/i18n/format';
import { useChoices } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { TaskType } from '@/src/types';
import { WhenPicker } from '@/src/work/WhenPicker';
import { errorKey } from '@/src/utils/errorKey';

type DuePreset = 'today' | 'tomorrow' | 'in3days' | 'nextWeek';

function dueFor(preset: DuePreset): Date {
  const d = new Date();
  const days = preset === 'today' ? 0 : preset === 'tomorrow' ? 1 : preset === 'in3days' ? 3 : 7;
  d.setDate(d.getDate() + days);
  if (days === 0) {
    // Today: next full hour, at least one hour from now.
    d.setHours(d.getHours() + 1, 0, 0, 0);
  } else {
    d.setHours(10, 0, 0, 0);
  }
  return d;
}

export default function NewTaskScreen() {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ contactId?: string; at?: string }>();
  // Opened from a time on the calendar: the task starts then.
  const [at, setAt] = useState<string | null>(params.at ?? null);
  const { create } = useTaskMutations();
  const taskTypes = useChoices('taskTypes');

  const [title, setTitle] = useState('');
  const [type, setType] = useState<TaskType>('follow_up');
  const [due, setDue] = useState<DuePreset>('tomorrow');
  const [note, setNote] = useState('');
  const [contactId, setContactId] = useState<string | null>(params.contactId ?? null);
  const [picking, setPicking] = useState(false);

  const dueDate = useMemo(() => dueFor(due), [due]);
  const contact = useContact(contactId ?? '').data?.contact;
  const contactName = contact && `${contact.firstName} ${contact.lastName}`;
  const [search, setSearch] = useState('');
  const found = useContactPages({ q: useDebounced(search, 250).trim() });

  const submit = () => {
    if (!title.trim() || (params.at && !at)) return;
    create.mutate(
      { title: title.trim(), type, ...(params.at ? { dueAt: at!, startAt: at! } : { dueAt: dueDate.toISOString() }), relatedContactId: contactId, description: note.trim() || null },
      {
        onSuccess: (task) => {
          toast.show(t('tasks.createdToast'), 'success', { label: t('m.common.open'), onPress: () => router.push(`/task/${task.id}`) });
          router.back();
        },
        onError: (e) => toast.show(t(errorKey(e)), 'error'),
      },
    );
  };

  const Picker = ({ label, value, onPress }: { label: string; value?: string | null; onPress: () => void }) => (
    <Pressable onPress={onPress} style={{ ...rtl.row, alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flex: 1 }}>
        <T variant="caption" muted>
          {label}
        </T>
        <T variant="body" numberOfLines={1}>
          {value ?? '—'}
        </T>
      </View>
      <ChevronDown size={18} color={c.textMuted} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader close title={t('m.newTask.title')} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: 16, paddingBottom: insets.bottom + 100 }} keyboardShouldPersistTaps="handled">
        <View>
          <T variant="label" muted style={{ marginBottom: 8 }}>
            {t('m.newTask.titleField')}
          </T>
          <Input value={title} onChangeText={setTitle} placeholder={t('m.newTask.titlePlaceholder')} autoFocus returnKeyType="done" />
        </View>
        <View>
          <T variant="label" muted style={{ marginBottom: 8 }}>
            {t('common.type')}
          </T>
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {taskTypes.map(({ key: ty, label: name }) => (
              <Pill key={ty} label={name} icon={taskTypeIcon(ty, type === ty ? c.onPrimary : c.textMuted, 14)} selected={type === ty} onPress={() => setType(ty)} size="sm" />
            ))}
          </View>
        </View>
        {params.at ? <WhenPicker label={t('m.newTask.due')} value={at} onChange={setAt} presets={[]} /> : <View>
          <T variant="label" muted style={{ marginBottom: 8 }}>
            {t('m.newTask.due')}
          </T>
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {(['today', 'tomorrow', 'in3days', 'nextWeek'] as DuePreset[]).map((p) => (
              <Pill key={p} label={t(`m.newTask.${p}`)} selected={due === p} onPress={() => setDue(p)} />
            ))}
          </View>
          <T variant="small" muted style={{ marginTop: 8 }}>
            {dateTime(dueDate, lang)}
          </T>
        </View>}
        <Picker label={t('m.tasks.relatedContact')} value={contactName} onPress={() => setPicking(true)} />
        <View>
          <T variant="label" muted style={{ marginBottom: 8 }}>
            {t('m.newTask.note')} · {t('m.common.optional')}
          </T>
          <Input value={note} onChangeText={setNote} multiline placeholder={t('m.newTask.note')} />
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button title={t('m.newTask.create')} fullWidth size="lg" disabled={!title.trim() || (!!params.at && !at)} loading={create.isPending} onPress={submit} />
      </View>

      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('m.tasks.relatedContact')}>
        <SheetOption label={t('m.tasks.relatedAny')} selected={!contactId} onPress={() => { setContactId(null); setPicking(false); }} />
        <Input value={search} onChangeText={setSearch} onClear={() => setSearch('')} placeholder={t('contacts.searchPlaceholder')} autoCorrect={false} containerStyle={{ marginBottom: 8 }} />
        {found.data?.pages[0]?.items.map((x) => (
          <SheetOption key={x.id} label={`${x.firstName} ${x.lastName}`} selected={contactId === x.id} onPress={() => { setContactId(x.id); setPicking(false); }} />
        ))}
      </Sheet>
    </View>
  );
}
