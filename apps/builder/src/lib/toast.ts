import { useSyncExternalStore } from 'react';

export interface Toast {
  message: string;
  tone?: 'neutral' | 'danger';
  onUndo?: () => void;
}

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  current = next;
  listeners.forEach((l) => l());
}

/** Shows one message at the bottom of the admin; a new one replaces it. */
export function showToast(toast: Toast) {
  clearTimeout(timer);
  timer = setTimeout(() => set(null), 8000);
  set(toast);
}

export function dismissToast() {
  clearTimeout(timer);
  set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useToast(): Toast | null {
  return useSyncExternalStore(subscribe, () => current);
}
