import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import en from './en.json';
import yi from './yi.json';

export type Lang = 'en' | 'yi';
const KEY = 'br.lang';

let initialized = false;

export async function setupI18n(): Promise<Lang> {
  const saved = ((await AsyncStorage.getItem(KEY)) as Lang | null) ?? 'en';
  if (!initialized) {
    await i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, yi: { translation: yi } },
      lng: saved,
      fallbackLng: 'en',
      keySeparator: false,
      nsSeparator: false,
      interpolation: { escapeValue: false },
      returnNull: false,
      // Yiddish is not in i18next's built-in plural tables; it shares English's two forms.
      pluralSeparator: '_',
    });
    initialized = true;
  }
  lockNativeDirection();
  return saved;
}

export async function changeLanguage(lng: Lang): Promise<void> {
  await AsyncStorage.setItem(KEY, lng);
  await i18n.changeLanguage(lng);
}

export function isRTLLang(lng: string): boolean {
  return lng === 'yi';
}

/**
 * Layout direction is controlled by the app (see useTheme().isRTL / rtl helpers), not by the
 * native I18nManager flag: that flag only applies after a full process restart, is unreliable in
 * Expo Go and absent on web. Keep it pinned to LTR so the native side never mirrors a second time.
 */
function lockNativeDirection(): void {
  if (I18nManager.isRTL) {
    I18nManager.allowRTL(false);
    I18nManager.forceRTL(false);
  }
}

export function currentLang(): Lang {
  return (i18n.language as Lang) === 'yi' ? 'yi' : 'en';
}

export default i18n;
