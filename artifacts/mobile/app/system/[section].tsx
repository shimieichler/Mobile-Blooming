import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { SoonScreen } from '@/src/components/SoonScreen';
import { Screen } from '@/src/components/ui';
import { useShell } from '@/src/platform/hooks';
import { Company } from '@/src/system/Company';
import { Score } from '@/src/system/Score';
import { Users } from '@/src/system/Users';

const SCREENS: Record<string, React.ComponentType> = { company: Company, users: Users, score: Score };

/** One page of the platform's settings that is not a list. */
export default function SystemSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const title = useShell().data?.nav.settings?.sections.flatMap((s) => s.items).find((i) => i.path === '/settings/' + section)?.label;
  const header = <ScreenHeader title={title} />;
  const Body = SCREENS[section];
  if (!Body) return <SoonScreen header={header} />;
  return (
    <Screen>
      {header}
      <Body />
    </Screen>
  );
}
