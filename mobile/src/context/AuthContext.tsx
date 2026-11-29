import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import i18n, { loadStoredLanguage, setStoredLanguage } from '../i18n';
import { mapAuthError } from '../lib/authErrors';

export interface Profile {
  id: string;
  full_name: string | null;
  role: 'citizen' | 'admin' | 'authority';
  language: 'en' | 'hi';
  phone?: string | null;
  is_active?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  authErrorKey: string | null;
  passwordRecoveryMode: boolean;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (params: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    language: 'en' | 'hi';
  }) => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; errorKey?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; errorKey?: string }>;
  updateProfileDetails: (params: {
    fullName: string;
    phone: string;
    language: 'en' | 'hi';
  }) => Promise<{ ok: boolean; errorKey?: string }>;
  changeLanguage: (lang: 'en' | 'hi') => Promise<void>;
  clearAuthError: () => void;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  const msg = (err?.message ?? '').toLowerCase();
  return err?.code === '42703' || msg.includes('column') && msg.includes('does not exist');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authErrorKey, setAuthErrorKey] = useState<string | null>(null);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const isSigningInRef = useRef(false);

  async function loadProfile(userId: string): Promise<{ profile: Profile | null; disabled?: boolean }> {
    let { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, language, phone, is_active')
      .eq('id', userId)
      .single();

    // Backward compatibility when migration 00013 has not yet been applied
    if (error && isMissingColumnError(error)) {
      const fallback = await supabase
        .from('profiles')
        .select('id, full_name, role, language')
        .eq('id', userId)
        .single();
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error || !data) {
      return { profile: null };
    }

    const row = data as Profile;
    if (row.is_active === false) {
      return { profile: null, disabled: true };
    }

    const lang = row.language === 'hi' ? 'hi' : 'en';
    await i18n.changeLanguage(lang);
    await setStoredLanguage(lang);
    return { profile: row };
  }

  useEffect(() => {
    let mounted = true;

    async function init() {
      await loadStoredLanguage();
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!mounted) return;

      if (currentSession?.user) {
        const res = await loadProfile(currentSession.user.id);
        if (!mounted) return;
        if (res.disabled) {
          await supabase.auth.signOut();
          setAuthErrorKey('auth.accountDisabled');
          setSession(null);
          setProfile(null);
        } else {
          setSession(currentSession);
          setProfile(res.profile);
        }
      } else {
        setSession(null);
        setProfile(null);
      }
      setLoading(false);
    }

    void init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }

      if (isSigningInRef.current) return;

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        // Defer Supabase API calls until after the onAuthStateChange callback returns
        // to avoid GoTrue internal lock deadlocks documented by supabase-js.
        setTimeout(() => {
          if (!mounted) return;
          void loadProfile(nextSession.user.id).then(async (res) => {
            if (!mounted) return;
            if (res.disabled) {
              await supabase.auth.signOut();
              setAuthErrorKey('auth.accountDisabled');
              setSession(null);
              setProfile(null);
            } else {
              setSession(nextSession);
              setProfile(res.profile);
            }
            setLoading(false);
          });
        }, 0);
        return;
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string): Promise<boolean> {
    setAuthErrorKey(null);
    isSigningInRef.current = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        setAuthErrorKey(mapAuthError(error));
        return false;
      }

      const res = await loadProfile(data.user.id);
      if (res.disabled) {
        await supabase.auth.signOut();
        setAuthErrorKey('auth.accountDisabled');
        setSession(null);
        setProfile(null);
        return false;
      }

      setSession(data.session);
      setProfile(res.profile);
      return true;
    } finally {
      isSigningInRef.current = false;
    }
  }

  async function signUp(params: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    language: 'en' | 'hi';
  }): Promise<boolean> {
    setAuthErrorKey(null);
    isSigningInRef.current = true;
    try {
      const trimmedPhone = params.phone?.trim();
      const { data, error } = await supabase.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: {
          data: {
            full_name: params.fullName.trim(),
            language: params.language,
            ...(trimmedPhone ? { phone: trimmedPhone } : {}),
          },
        },
      });

      if (error || !data.user) {
        setAuthErrorKey(mapAuthError(error));
        return false;
      }

      if (trimmedPhone && data.session) {
        await supabase
          .from('profiles')
          .update({ phone: trimmedPhone })
          .eq('id', data.user.id);
      }

      if (data.session) {
        const res = await loadProfile(data.user.id);
        setSession(data.session);
        setProfile(res.profile);
      }
      return true;
    } finally {
      isSigningInRef.current = false;
    }
  }

  async function signOut(): Promise<void> {
    setAuthErrorKey(null);
    setPasswordRecoveryMode(false);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }

  async function sendPasswordReset(email: string): Promise<{ ok: boolean; errorKey?: string }> {
    const redirectTo =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/portal/forgot-password`
        : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      redirectTo ? { redirectTo } : undefined
    );
    if (error) {
      return { ok: false, errorKey: mapAuthError(error) };
    }
    return { ok: true };
  }

  async function updatePassword(newPassword: string): Promise<{ ok: boolean; errorKey?: string }> {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, errorKey: mapAuthError(error) };
    }
    setPasswordRecoveryMode(false);
    return { ok: true };
  }

  async function updateProfileDetails(params: {
    fullName: string;
    phone: string;
    language: 'en' | 'hi';
  }): Promise<{ ok: boolean; errorKey?: string }> {
    if (!profile) return { ok: false, errorKey: 'auth.unknownError' };

    const trimmedName = params.fullName.trim() || null;
    const trimmedPhone = params.phone.trim() || null;

    let { error } = await supabase
      .from('profiles')
      .update({
        full_name: trimmedName,
        phone: trimmedPhone,
        language: params.language,
      })
      .eq('id', profile.id);

    if (error && isMissingColumnError(error)) {
      const fallback = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          language: params.language,
        })
        .eq('id', profile.id);
      error = fallback.error;
    }

    if (error) {
      return { ok: false, errorKey: mapAuthError(error) };
    }

    await i18n.changeLanguage(params.language);
    await setStoredLanguage(params.language);
    setProfile({
      ...profile,
      full_name: trimmedName,
      phone: trimmedPhone,
      language: params.language,
    });
    return { ok: true };
  }

  async function changeLanguage(lang: 'en' | 'hi'): Promise<void> {
    await i18n.changeLanguage(lang);
    await setStoredLanguage(lang);
    if (profile) {
      const { error } = await supabase
        .from('profiles')
        .update({ language: lang })
        .eq('id', profile.id);
      if (!error) {
        setProfile({ ...profile, language: lang });
      }
    }
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        authErrorKey,
        passwordRecoveryMode,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        updatePassword,
        updateProfileDetails,
        changeLanguage,
        clearAuthError: () => setAuthErrorKey(null),
        clearPasswordRecovery: () => setPasswordRecoveryMode(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
