import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminRedirectUrl, isAdminEmail, isSupabaseConfigured, supabase } from './supabase';

export type AuthStatus = 'unconfigured' | 'loading' | 'signedOut' | 'forbidden' | 'ready';

export interface AuthState {
  status: AuthStatus;
  email: string | null;
}

interface UseAuthResult {
  state: AuthState;
  error: string | null;
  busy: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

/** URL에 남은 OAuth 오류(예: ?error=access_denied)를 읽는다. */
function readOAuthError(): string | null {
  const params = new URLSearchParams(window.location.search + '&' + window.location.hash.replace(/^#/, ''));
  const code = params.get('error');
  if (!code) return null;
  const description = params.get('error_description');
  if (code === 'access_denied') return 'Google 로그인이 취소되었습니다.';
  return description ? description.replace(/\+/g, ' ') : `Google 로그인에 실패했습니다. (${code})`;
}

/** 로그인 후 주소창에 남는 ?code=… 같은 인증 파라미터를 지운다. */
function cleanAuthParams() {
  const url = new URL(window.location.href);
  const authKeys = ['code', 'state', 'error', 'error_code', 'error_description'];
  let touched = false;
  for (const key of authKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      touched = true;
    }
  }
  if (touched) window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

export function useAuth(): UseAuthResult {
  const [state, setState] = useState<AuthState>(() => ({
    status: isSupabaseConfigured ? 'loading' : 'unconfigured',
    email: null,
  }));
  const [error, setError] = useState<string | null>(() => (isSupabaseConfigured ? readOAuthError() : null));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;

    const applySession = (session: Session | null) => {
      const email = session?.user?.email ?? null;
      if (!session) {
        setState({ status: 'signedOut', email: null });
        return;
      }
      cleanAuthParams();
      setState({ status: isAdminEmail(email) ? 'ready' : 'forbidden', email });
    };

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError(sessionError.message);
          setState({ status: 'signedOut', email: null });
          return;
        }
        applySession(data.session);
      })
      .catch(() => {
        if (active) setState({ status: 'signedOut', email: null });
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) applySession(session);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: adminRedirectUrl,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (signInError) {
      setError(`Google 로그인을 시작하지 못했습니다. ${signInError.message}`);
      setBusy(false);
    }
    // 성공하면 브라우저가 Google 동의 화면으로 이동하므로 busy를 되돌리지 않는다.
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    await supabase.auth.signOut();
    setBusy(false);
    setError(null);
    setState({ status: 'signedOut', email: null });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { state, error, busy, signIn, signOut, clearError };
}
