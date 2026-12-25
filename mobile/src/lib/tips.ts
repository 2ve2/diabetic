import { router } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';

// Whether the photo tips were shown once. Kept on the phone, like the history.
const KEY = 'tipsSeen';

export function tipsSeen(): boolean {
  try {
    return Storage.getItemSync(KEY) === '1';
  } catch {
    return true; // never block a check on a storage error
  }
}

export function markTipsSeen() {
  try {
    Storage.setItemSync(KEY, '1');
  } catch {
    // shown again next time; harmless
  }
}

/** Start a new check. The first time, the photo tips come before the camera. */
export function startCheck() {
  if (tipsSeen()) router.push('/capture');
  else router.push({ pathname: '/tips', params: { next: 'capture' } });
}
