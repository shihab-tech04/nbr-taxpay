import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import {isPersistentAuthChange} from './taxpayAuthStorage';
import {TAXPAY_PUBLIC_ENDPOINT} from '../config/publicBackend';
import {flushAccountViewPreferences} from './accountViewPreferences';

const authConfigured = Boolean(TAXPAY_PUBLIC_ENDPOINT.url && TAXPAY_PUBLIC_ENDPOINT.publishableKey);

/**
 * Application Auth identity ONLY. Never infer eTIN ownership, NBR taxpayer
 * privileges, payment/ledger rights or financial entitlements from this user.
 */
function useResolvedAccountIdentity() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(authConfigured);

  useEffect(() => {
    if (!authConfigured) { setLoading(false); return; }
    let active = true;
    let revision = 0;
    let unsubscribe: (() => void) | null = null;
    let removeStorageListener: (() => void) | null = null;
    void import('./supabaseClient').then(({ supabase: client }) => {
      if (!active) return;
      if (!client) { setLoading(false); return; }
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (_event==='SIGNED_IN' && session?.user?.id) {
          // Session-level welcome only. This never claims the Auth user owns a TIN.
          try{sessionStorage.setItem('sohojkor.verified-auth-welcome.v1',session.user.id);}
          catch{/* Never depend on local storage for authentication. */}
        }
        revision++;
        if (active) { setUser(session?.user ?? null); setLoading(false); }
      });
      unsubscribe = () => data.subscription.unsubscribe();
      const resolveUser = () => {
        const current=++revision;
        void client.auth.getUser().then(({data:result,error})=>{
          if(!active || current!==revision)return;
          setUser(error ? null : result.user);
          setLoading(false);
        }).catch(()=>{
          if(!active || current!==revision)return;
          setUser(null);
          setLoading(false);
        });
      };
      const revalidate = (event:StorageEvent) => {
        if (!isPersistentAuthChange(event)) return;
        setLoading(true);
        resolveUser();
      };
      window.addEventListener('storage',revalidate);
      removeStorageListener = () => window.removeEventListener('storage',revalidate);
      resolveUser();
    }).catch(() => {
      if (active) { setUser(null); setLoading(false); }
    });
    return () => {
      active = false;
      removeStorageListener?.();
      unsubscribe?.();
    };
  }, []);

  return { user, loading };
}

/** One authoritative Auth subscription for the entire TaxPay app.
 * Independent per-screen subscriptions could briefly disagree after sign-in,
 * showing account navigation without a working Sign out control.
 */
type ApplicationIdentity = ReturnType<typeof useResolvedAccountIdentity>;
const IdentityContext = createContext<ApplicationIdentity | null>(null);

export function AccountIdentityProvider({children}:{children:ReactNode}) {
  const identity = useResolvedAccountIdentity();
  return createElement(IdentityContext.Provider,{value:identity},children);
}

export function useAccountIdentity():ApplicationIdentity {
  const identity = useContext(IdentityContext);
  if (!identity) throw new Error('Account identity must be read within AccountIdentityProvider');
  return identity;
}

/** Logout is a local-session Auth operation, not a demo role-switch. */
export async function signOutApplicationAccount(): Promise<{ ok: boolean; error?: string }> {
  if (!authConfigured) return { ok: false, error: 'Authentication is not configured.' };
  const { supabase } = await import('./supabaseClient');
  if (!supabase) return { ok: false, error: 'Authentication is not configured.' };
  // Do not silently lose the last language/list update when a user signs out
  // immediately. Keep the verified session until the owner-scoped preference
  // flush has succeeded (including retries after a failed save).
  try {
    const {data:current,error:identityError}=await supabase.auth.getUser();
    if(identityError)throw identityError;
    const signingOutUid=current.user?.id??null;
    if(signingOutUid)await flushAccountViewPreferences(signingOutUid);
    // A delayed preference flush must not sign out a different account that
    // became active in this browser while the first account was exiting.
    const {data:beforeSignOut,error:sessionError}=await supabase.auth.getUser();
    if(sessionError)throw sessionError;
    if((beforeSignOut.user?.id??null)!==signingOutUid)
      return {ok:false,error:'The signed-in account changed. Please retry sign-out from the current account.'};
    const {error}=await supabase.auth.signOut({scope:'local'});
    return error ? {ok:false,error:error.message} : {ok:true};
  } catch {
    return {ok:false,error:'Your account settings could not be saved. Please retry signing out.'};
  }
}
