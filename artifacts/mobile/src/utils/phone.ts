import { Linking, Platform } from 'react-native';

export function digitsOnly(s: string): string {
  return s.replace(/\D+/g, '');
}

/** +18453210011 → (845) 321-0011; anything else is returned as-is. */
export function formatPhone(e164: string): string {
  const d = digitsOnly(e164);
  if (d.length === 11 && d.startsWith('1')) {
    return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return e164;
}

/**
 * A typed number as E.164, or null when it is not one. Same rules as the web platform:
 * US numbers have 10 digits (or 11 starting with 1); "+" numbers keep their country code.
 */
export function normalizePhone(input: string): string | null {
  const typed = input.trim();
  if (/[^\d\s()+.-]/.test(typed)) return null;
  const digits = digitsOnly(typed);
  if (typed.startsWith('+')) return digits.length >= 7 && digits.length <= 15 && !digits.startsWith('0') ? `+${digits}` : null;
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return national.length === 10 && !/^[01]/.test(national) ? `+1${national}` : null;
}

export function telUrl(e164: string): string {
  return `tel:${e164}`;
}

export function smsUrl(e164: string, body?: string): string {
  if (!body) return `sms:${e164}`;
  const sep = Platform.OS === 'ios' ? '&' : '?';
  return `sms:${e164}${sep}body=${encodeURIComponent(body)}`;
}

export function mailtoUrl(email: string): string {
  return `mailto:${email}`;
}

export function mapsUrl(address: string): string {
  const q = encodeURIComponent(address);
  return Platform.OS === 'ios' ? `maps:0,0?q=${q}` : `geo:0,0?q=${q}`;
}

export async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
