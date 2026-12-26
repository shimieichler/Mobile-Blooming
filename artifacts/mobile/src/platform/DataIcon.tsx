import * as lucide from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import React from 'react';

/** An icon the platform names ("user-round"). A name this version does not have draws nothing. */
export function DataIcon({ name, size, color }: { name: string | null | undefined; size: number; color: string }) {
  const key = (name ?? '').replace(/(^|-)([a-z0-9])/g, (_m, _d, ch: string) => ch.toUpperCase());
  const Icon = (lucide as unknown as Record<string, LucideIcon | undefined>)[key];
  return key && Icon ? <Icon size={size} color={color} /> : null;
}
