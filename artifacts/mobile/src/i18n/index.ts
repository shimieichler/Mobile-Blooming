import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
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
  syncRTL(saved);
  return saved;
}

/** Returns true when a native reload is needed to apply the new direction. */
export async function changeLanguage(lng: Lang): Promise<boolean> {
  await AsyncStorage.setItem(KEY, lng);
  await i18n.changeLanguage(lng);
  return syncRTL(lng);
}

export function isRTLLang(lng: string): boolean {
  return lng === 'yi';
}

function syncRTL(lng: Lang): boolean {
  const rtl = isRTLLang(lng);
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lng;
    }
  }
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return Platform.OS !== 'web';
}

export function currentLang(): Lang {
  return (i18n.language as Lang) === 'yi' ? 'yi' : 'en';
}

export default i18n;
