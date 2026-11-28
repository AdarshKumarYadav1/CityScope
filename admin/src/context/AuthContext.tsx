import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import i18n, { setStoredLanguage } from '../i18n';
import { mapAuthError } from '../lib/authErrors';

export interface Profile {
  id: string;
  full_name: string | null;
  role: 'citizen' | 'admin';
  language: 'en' | 'hi';
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  authErrorKey: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  changeLanguage: (lang: 'en' | 'hi') => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authErrorKey, setAuthErrorKey] = useState<string | null>(null);
  const isSigningInRef = useRef(false);

  async function loadAndVerifyAdminProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, language')
      .eq('id', userId)
      .single();

    if (error || !data) {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.unknownError');
      return null;
    }

    // UI guard only: real authorization is enforced by PostgreSQL RLS policies.
    if (data.role !== 'admin') {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.notAuthorized');
      return null;
    }

    const lang = data.language === 'hi' ? 'hi' : 'en';
    await i18n.changeLanguage(lang);
    setStoredLanguage(lang);
    return data as Profile;
  }

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      if (!mounted) return;
      if (currentSession?.user) {
        const verified = await loadAndVerifyAdminProfile(currentSession.user.id);
        if (!mounted) return;
        if (verified) {
          setSession(currentSession);
          setProfile(verified);
        } else {
          setSession(null);
          setProfile(null);
        }
      } else {
        setSession(null);
        setProfile(null);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || isSigningInRef.current) return;
      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        // Defer Supabase API calls until after the onAuthStateChange callback returns
        // to avoid GoTrue internal lock deadlocks documented by supabase-js.
        setTimeout(() => {
          if (!mounted) return;
          void loadAndVerifyAdminProfile(nextSession.user.id).then((verified) => {
            if (!mounted) return;
            if (verified) {
              setSession(nextSession);
              setProfile(verified);
            } else {
              setSession(null);
              setProfile(null);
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

      const verified = await loadAndVerifyAdminProfile(data.user.id);
      if (!verified) {
        setSession(null);
        setProfile(null);
        return false;
      }

      setSession(data.session);
      setProfile(verified);
      return true;
    } finally {
      isSigningInRef.current = false;
    }
  }

  async function signOut(): Promise<void> {
    setAuthErrorKey(null);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }

  async function changeLanguage(lang: 'en' | 'hi'): Promise<void> {
    await i18n.changeLanguage(lang);
    setStoredLanguage(lang);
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
        signIn,
        signOut,
        changeLanguage,
        clearAuthError: () => setAuthErrorKey(null),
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
