import AsyncStorage from '@react-native-async-storage/async-storage';

/** Small JSON values kept on the device, one set for each company and user. */
export async function load<T>(key: string, fallback: T): Promise<T> {
  const text = await AsyncStorage.getItem(key);
  return text ? (JSON.parse(text) as T) : fallback;
}

export const save = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));
