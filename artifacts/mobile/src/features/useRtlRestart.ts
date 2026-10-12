import { reloadAppAsync } from 'expo';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';
import type { Lang } from '@/src/i18n';
import { useTheme } from '@/src/theme/ThemeProvider';

/**
 * Switch language; when the layout direction changes on native, explain and
 * offer a reload (Expo Go cannot force-restart, so "Later" is allowed).
 */
export function useRtlRestart() {
  const { t } = useTranslation();
  const { setLang } = useTheme();
  return useCallback(
    async (lng: Lang) => {
      const needsReload = await setLang(lng);
      if (!needsReload || Platform.OS === 'web') return;
      Alert.alert(t('m.settings.rtlTitle'), t('m.settings.rtlBody'), [
        { text: t('m.settings.later'), style: 'cancel' },
        {
          text: t('m.settings.restartNow'),
          onPress: () => {
            reloadAppAsync().catch(() => {
              // Expo Go without reload support: the dialog text already explains to reopen.
            });
          },
        },
      ]);
    },
    [setLang, t],
  );
}
