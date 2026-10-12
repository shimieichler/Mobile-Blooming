import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AssistantMessage } from '@/src/types';
import { buildSeed, SEED_VERSION, type SeedData } from './seed';

export type MockState = SeedData & {
  assistantHistory: Record<string, AssistantMessage[]>;
  appliedProposals: string[];
};

const KEY = `br.mock.${SEED_VERSION}`;

let state: MockState | null = null;
let loading: Promise<MockState> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function fresh(): MockState {
  return { ...buildSeed(Date.now()), assistantHistory: {}, appliedProposals: [] };
}

export async function getState(): Promise<MockState> {
  if (state) return state;
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MockState;
          if (parsed.version === SEED_VERSION) {
            state = parsed;
            return parsed;
          }
        }
      } catch {
        // fall through to fresh seed
      }
      state = fresh();
      await persistNow();
      return state;
    })();
  }
  return loading;
}

async function persistNow() {
  if (!state) return;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // ignore persistence failures in the mock layer
  }
}

/** Debounced persistence after a mutation. */
export function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistNow();
  }, 150);
}

export async function resetState(): Promise<MockState> {
  state = fresh();
  loading = Promise.resolve(state);
  await persistNow();
  return state;
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
