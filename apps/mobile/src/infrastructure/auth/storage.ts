import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK_SIZE = 1800;

const memory = new Map<string, string>();

const webStorage = {
  getItem: async (key: string) => {
    if (typeof window === 'undefined') return memory.get(key) ?? null;
    return window.localStorage.getItem(key);
  },
  setItem: async (key: string, value: string) => {
    if (typeof window === 'undefined') {
      memory.set(key, value);
      return;
    }
    window.localStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof window === 'undefined') {
      memory.delete(key);
      return;
    }
    window.localStorage.removeItem(key);
  },
};

async function nativeGet(key: string) {
  const chunkCount = await SecureStore.getItemAsync(`${key}_chunks`);
  if (!chunkCount) return SecureStore.getItemAsync(key);
  const count = Number(chunkCount);
  const parts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const part = await SecureStore.getItemAsync(`${key}_${index}`);
    if (part == null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function nativeSet(key: string, value: string) {
  await nativeRemove(key);
  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const count = Math.ceil(value.length / CHUNK_SIZE);
  await SecureStore.setItemAsync(`${key}_chunks`, String(count));
  for (let index = 0; index < count; index += 1) {
    await SecureStore.setItemAsync(`${key}_${index}`, value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE));
  }
}

async function nativeRemove(key: string) {
  const chunkCount = await SecureStore.getItemAsync(`${key}_chunks`);
  await SecureStore.deleteItemAsync(key);
  if (!chunkCount) return;
  const count = Number(chunkCount);
  await SecureStore.deleteItemAsync(`${key}_chunks`);
  for (let index = 0; index < count; index += 1) {
    await SecureStore.deleteItemAsync(`${key}_${index}`);
  }
}

export const authStorage = Platform.OS === 'web' ? webStorage : {
  getItem: nativeGet,
  setItem: nativeSet,
  removeItem: nativeRemove,
};
