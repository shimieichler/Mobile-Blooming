import React from 'react';
import { useTranslation } from 'react-i18next';
import { TabHeader } from '@/src/components/TabHeader';
import { SoonScreen } from '@/src/components/SoonScreen';

export default function AssistantScreen() {
  const { t } = useTranslation();
  return <SoonScreen header={<TabHeader title={t('m.tabs.assistant')} />} />;
}
