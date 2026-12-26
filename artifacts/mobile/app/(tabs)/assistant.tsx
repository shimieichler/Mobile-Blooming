import React from 'react';
import { useTranslation } from 'react-i18next';
import { AssistantChat } from '@/src/assistant/AssistantChat';
import { TabHeader } from '@/src/components/TabHeader';
import { useTabContentInset } from '@/src/features/tabBar';

export default function AssistantTab() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  return <AssistantChat bottomInset={tabInset} header={(right) => <TabHeader title={t('m.tabs.assistant')} right={right} />} />;
}
