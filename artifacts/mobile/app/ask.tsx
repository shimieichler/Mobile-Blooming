import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AssistantChat } from '@/src/assistant/AssistantChat';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Screen } from '@/src/components/ui';

/** The Assistant over whatever page it was opened from: going back returns there. */
export default function AskScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <AssistantChat bottomInset={insets.bottom} header={(right) => <ScreenHeader title={t('m.tabs.assistant')} right={right} />} />
    </Screen>
  );
}
