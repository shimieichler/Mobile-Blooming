import { randomUUID } from 'expo-crypto';

/** An id for a new row, made on the phone as the web makes its own (uuid v7: time first), so a repeated save never makes a second row. */
export function newId(): string {
  const time = Date.now().toString(16).padStart(12, '0');
  return `${time.slice(0, 8)}-${time.slice(8)}-7${randomUUID().slice(15)}`;
}
