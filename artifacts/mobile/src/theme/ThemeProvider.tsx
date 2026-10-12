import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme, type TextStyle, type ViewStyle } from 'react-native';
import { changeLanguage, isRTLLang, type Lang } from '@/src/i18n';
import { createRtl, type Rtl } from './rtl';
import { darkPalette, lightPalette, type Palette } from './tokens';

export type ThemePref = 'system' | 'light' | 'dark';
const THEME_KEY = 'br.theme';

type FontWeight = '400' | '500' | '600' | '700';

type ThemeContextValue = {
  c: Palette;
  lang: Lang;
  isRTL: boolean;
  themePref: ThemePref;
  setThemePref: (p: ThemePref) => Promise<void>;
  setLang: (l: Lang) => Promise<void>;
  font: (weight?: FontWeight) => TextStyle;
  /** Small uppercase label style (English) / plain (Yiddish). */
  label: TextStyle;
  /** Mirror transform for directional icons (chevrons, arrows, send). */
  mirror: ViewStyle;
  /** Direction-aware style helpers; use instead of physical left/right or native start/end. */
  rtl: Rtl;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const INTER: Record<FontWeight, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
};
const NOTO: Record<FontWeight, string> = {
  '400': 'NotoSansHebrew_400Regular',
  '500': 'NotoSansHebrew_500Medium',
  '600': 'NotoSansHebrew_600SemiBold',
  '700': 'NotoSansHebrew_700Bold',
};

export function ThemeProvider({ children, initialTheme }: { children: React.ReactNode; initialTheme: ThemePref }) {
  const scheme = useColorScheme();
  const { i18n } = useTranslation();
  const [themePref, setThemePrefState] = useState<ThemePref>(initialTheme);
  const lang: Lang = i18n.language === 'yi' ? 'yi' : 'en';

  // App-controlled direction: follows the language instantly on every platform.
  const isRTL = isRTLLang(lang);

  const setThemePref = useCallback(async (p: ThemePref) => {
    setThemePrefState(p);
    await AsyncStorage.setItem(THEME_KEY, p);
  }, []);

  const setLang = useCallback(async (l: Lang) => changeLanguage(l), []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = themePref === 'dark' || (themePref === 'system' && scheme === 'dark');
    const c = isDark ? darkPalette : lightPalette;
    const fonts = lang === 'yi' ? NOTO : INTER;
    const font = (weight: FontWeight = '400'): TextStyle => ({ fontFamily: fonts[weight] });
    const label: TextStyle =
      lang === 'yi'
        ? { ...font('600'), fontSize: 11.5, letterSpacing: 0.2 }
        : { ...font('600'), fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' };
    return {
      c,
      lang,
      isRTL,
      themePref,
      setThemePref,
      setLang,
      font,
      label,
      mirror: { transform: [{ scaleX: isRTL ? -1 : 1 }] },
      rtl: createRtl(isRTL),
    };
  }, [themePref, scheme, lang, isRTL, setThemePref, setLang]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme outside ThemeProvider');
  return v;
}

export async function loadThemePref(): Promise<ThemePref> {
  const v = (await AsyncStorage.getItem(THEME_KEY)) as ThemePref | null;
  return v ?? 'system';
}

export function useLang(): Lang {
  return useTheme().lang;
}
