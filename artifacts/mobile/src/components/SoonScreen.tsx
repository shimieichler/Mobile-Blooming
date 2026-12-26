import { Clock } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from './ui';
import { useTheme } from '@/src/theme/ThemeProvider';

/** A screen that does not read the web platform yet. It says so, instead of showing sample or empty data as real. */
export function SoonScreen({ header }: { header: React.ReactElement }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  return (
    <Screen>
      {header}
      <EmptyState icon={<Clock size={24} color={c.primary} />} title={t('m.menu.group.coming_soon')} body={t('m.soon.body')} />
    </Screen>
  );
}
