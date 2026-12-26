import { Briefcase, Home, MessageCircle, Sparkles, Users } from 'lucide-react-native';
import type React from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/src/theme/ThemeProvider';

export type TabDef = { name: string; label: string; sf: { default: string; selected: string }; lucide: React.ComponentType<{ size: number; color: string }>; /** Opens a full page over the tabs, with a way back, in place of a tab of its own. */ page?: '/ask' };

/** The tabs, in the order the bars draw them. */
export function useTabDefs(): TabDef[] {
  const { t } = useTranslation();
  const { isRTL } = useTheme();
  const tabs: TabDef[] = [
    { name: 'index', label: t('m.tabs.today'), sf: { default: 'house', selected: 'house.fill' }, lucide: Home },
    { name: 'work', label: t('m.tabs.work'), sf: { default: 'briefcase', selected: 'briefcase.fill' }, lucide: Briefcase },
    { name: 'contacts', label: t('m.tabs.contacts'), sf: { default: 'person.2', selected: 'person.2.fill' }, lucide: Users },
    { name: 'inbox', label: t('m.tabs.inbox'), sf: { default: 'bubble.left', selected: 'bubble.left.fill' }, lucide: MessageCircle },
    { name: 'assistant', label: t('m.tabs.assistant'), sf: { default: 'sparkles', selected: 'sparkles' }, lucide: Sparkles, page: '/ask' },
  ];
  // Both tab bars lay triggers out physically left→right, so in Yiddish the first tab must be listed last.
  return isRTL ? tabs.reverse() : tabs;
}
