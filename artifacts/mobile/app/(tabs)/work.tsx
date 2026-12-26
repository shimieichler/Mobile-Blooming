import React from 'react';
import { useTranslation } from 'react-i18next';
import { TabHeader } from '@/src/components/TabHeader';
import { Screen } from '@/src/components/ui';
import { useTabContentInset } from '@/src/features/tabBar';
import { useShell } from '@/src/platform/hooks';
import { ListView } from '@/src/platform/ListView';

/** The platform's Work Mode page ("/today" there), under the name its menu gives it. */
export default function WorkTab() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const name = useShell().data?.nav.sidebar.sections.flatMap((s) => s.items).find((i) => i.path === '/today')?.label;
  return (
    <Screen>
      <ListView path="/today" bottomInset={tabInset} header={() => <TabHeader title={name ?? t('m.menu.today')} />} />
    </Screen>
  );
}
