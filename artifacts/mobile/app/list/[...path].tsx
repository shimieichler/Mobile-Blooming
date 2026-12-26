import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Screen, T } from '@/src/components/ui';
import { useShell } from '@/src/platform/hooks';
import { ListView } from '@/src/platform/ListView';

/** Any list page of the platform's menu, by its address there ("/list/sellers" is the platform's "/sellers"). */
export default function PlatformListScreen() {
  const params = useLocalSearchParams<{ path: string[]; list?: string }>();
  const path = '/' + (Array.isArray(params.path) ? params.path : [params.path]).join('/');
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const nav = useShell().data?.nav;
  const name = [...(nav?.sidebar.sections ?? []), ...(nav?.settings?.sections ?? [])].flatMap((s) => s.items).find((i) => i.path === path)?.label;
  return (
    <Screen>
      <ListView
        key={path + (params.list ?? '')}
        path={path}
        open={params.list}
        bottomInset={insets.bottom}
        header={(title, count) => (
          <ScreenHeader
            title={(params.list ? title : name) ?? title ?? ''}
            right={count === undefined ? undefined : <T variant="small" muted tabular accessibilityLabel={t('m.list.count', { count })}>{count}</T>}
          />
        )}
      />
    </Screen>
  );
}
