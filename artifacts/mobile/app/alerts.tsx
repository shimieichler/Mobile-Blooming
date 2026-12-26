import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { SoonScreen } from '@/src/components/SoonScreen';

export default function AlertsScreen() {
  const { t } = useTranslation();
  return <SoonScreen header={<ScreenHeader title={t('m.alerts.title')} />} />;
}
