import { Tabs } from 'expo-router';
import { CheckSquare, Home, MessageCircle, Sparkles, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useUnreadCounts } from '@/src/features/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';

function TabIcon({ focused, color, children }: { focused: boolean; color: string; children: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      {children}
      <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: focused ? color : 'transparent' }} />
    </View>
  );
}

export default function TabLayout() {
  const { t } = useTranslation();
  const { c, font } = useTheme();
  const { inbox } = useUnreadCounts();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarLabelStyle: { ...font('600'), fontSize: 11, marginTop: -2 },
        tabBarStyle: {
          backgroundColor: c.card,
          borderTopColor: c.border,
          borderTopWidth: 1,
          elevation: 0,
          ...(Platform.OS === 'web' ? { height: 72, paddingBottom: 10, paddingTop: 6 } : {}),
        },
        tabBarBadgeStyle: { backgroundColor: c.danger, color: '#fff', ...font('700'), fontSize: 10 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('m.tabs.today'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={String(color)}>
              <Home size={22} color={color} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: t('m.tabs.tasks'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={String(color)}>
              <CheckSquare size={22} color={color} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: t('m.tabs.contacts'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={String(color)}>
              <Users size={22} color={color} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: t('m.tabs.inbox'),
          tabBarBadge: inbox > 0 ? (inbox > 99 ? '99+' : inbox) : undefined,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={String(color)}>
              <MessageCircle size={22} color={color} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: t('m.tabs.assistant'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={String(color)}>
              <Sparkles size={22} color={color} />
            </TabIcon>
          ),
        }}
      />
    </Tabs>
  );
}
