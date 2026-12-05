import {useSyncExternalStore} from 'react';

// A count of mounted payment dialogs, independent of routes and notification data.
// Tokens make nested dialogs and StrictMode effect cleanup idempotent.
const active = new Set<symbol>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => active.size > 0;
export function registerPaymentModalActivity(): () => void {
  const token=Symbol('payment-modal');
  active.add(token); emit();
  return () => { if(active.delete(token))emit(); };
}
export const usePaymentModalActive = () => useSyncExternalStore(subscribe,snapshot,()=>false);
