/** What else can be done to an opened record: tag it, delete it. Only what the platform offers on this row. */
import { useRouter } from 'expo-router';
import { MoreHorizontal, Tag, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { action } from '@/src/api/live';
import { IconButton, Input, Sheet, SheetOption, useToast } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import type { Page, PlatformRow } from './api';
import { afterSheet, FormModal } from './FormModal';
import { useShell } from './hooks';
import { useHeaderWords } from './RecordParts';
import { useRefreshRecords, useRefusalWords } from './writes';

export function RecordMenu({ page, row, type }: { page: Page; row: PlatformRow; type: string }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const actions = useShell().data?.catalogue.actions;
  const name = useHeaderWords(page, row.id)('title', ' ') || page.view.label;
  const refresh = useRefreshRecords();
  const words = useRefusalWords();
  const [open, setOpen] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [typed, setTyped] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offered = (key: string) => (page.view.list?.actions?.single?.includes(key) && !row.refused?.[key] ? actions?.[key] : undefined);
  const tag = offered('add_tags');
  const remove = offered('delete');
  if (!tag && !remove) return null;

  const labels = typed.split(',').map((s) => s.trim()).filter(Boolean);
  const saveTags = async () => {
    setSaving(true);
    setError(null);
    try {
      await action('add_tags', { entity: type, id: row.id, labels });
      refresh();
      setTagging(false);
      setTyped('');
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      setError(words(e));
    } finally {
      setSaving(false);
    }
  };
  const restore = async (version: number) => {
    try {
      await action('restore', { entity: type, id: row.id, version });
      refresh();
      toast.show(t('m.form.restored'), 'success');
    } catch (e) {
      toast.show(words(e), 'error');
    }
  };
  const runDelete = async () => {
    try {
      const gone = await action<{ version?: number }>('delete', { entity: type, id: row.id, version: row.version });
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
      refresh();
      toast.show(t('m.form.deleted'), 'success', gone.version ? { label: t('common.undo'), onPress: () => void restore(gone.version!) } : undefined);
    } catch (e) {
      toast.show(words(e), 'error');
    }
  };
  return (
    <>
      <IconButton label={t('m.form.more')} icon={<MoreHorizontal size={22} color={c.text} />} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={name}>
        {tag ? (
          <SheetOption
            label={tag.label}
            icon={<Tag size={20} color={c.textMuted} />}
            onPress={() => {
              setOpen(false);
              afterSheet(() => setTagging(true));
            }}
          />
        ) : null}
        {remove ? (
          <SheetOption
            label={remove.label}
            tone="danger"
            icon={<Trash2 size={20} color={c.danger} />}
            onPress={() => {
              setOpen(false);
              afterSheet(() =>
                Alert.alert(remove.label, remove.confirm?.replace('{{name}}', name), [
                  { text: t('common.cancel'), style: 'cancel' },
                  { text: remove.label, style: 'destructive', onPress: () => void runDelete() },
                ]),
              );
            }}
          />
        ) : null}
      </Sheet>
      <FormModal visible={tagging} title={tag?.label ?? ''} hint={t('m.form.tagsHint')} error={error} saving={saving} disabled={!labels.length} onSave={() => void saveTags()} onClose={() => setTagging(false)}>
        <Input value={typed} onChangeText={setTyped} accessibilityLabel={tag?.label} autoFocus />
      </FormModal>
    </>
  );
}
