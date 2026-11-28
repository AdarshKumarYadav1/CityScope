import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import i18n, { loadStoredLanguage, setStoredLanguage } from '../i18n';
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
  signUp: (params: {
    fullName: string;
    email: string;
    password: string;
    language: 'en' | 'hi';
  }) => Promise<boolean>;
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

  async function loadProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, language')
      .eq('id', userId)
      .single();

    if (error || !data) {
      return null;
    }

    const lang = data.language === 'hi' ? 'hi' : 'en';
    await i18n.changeLanguage(lang);
    await setStoredLanguage(lang);
    return data as Profile;
  }

  useEffect(() => {
    let mounted = true;

    async function init() {
      await loadStoredLanguage();
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!mounted) return;

      if (currentSession?.user) {
        const loaded = await loadProfile(currentSession.user.id);
        if (!mounted) return;
        setSession(currentSession);
        setProfile(loaded);
      } else {
        setSession(null);
        setProfile(null);
      }
      setLoading(false);
    }

    void init();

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
          void loadProfile(nextSession.user.id).then((loaded) => {
            if (!mounted) return;
            setSession(nextSession);
            setProfile(loaded);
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

      const loaded = await loadProfile(data.user.id);
      setSession(data.session);
      setProfile(loaded);
      return true;
    } finally {
      isSigningInRef.current = false;
    }
  }

  async function signUp(params: {
    fullName: string;
    email: string;
    password: string;
    language: 'en' | 'hi';
  }): Promise<boolean> {
    setAuthErrorKey(null);
    isSigningInRef.current = true;
    try {
      const { data, error } = await supabase.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: {
          data: {
            full_name: params.fullName.trim(),
            language: params.language,
          },
        },
      });

      if (error || !data.user) {
        setAuthErrorKey(mapAuthError(error));
        return false;
      }

      if (data.session) {
        const loaded = await loadProfile(data.user.id);
        setSession(data.session);
        setProfile(loaded);
      }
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
        signIn,
        signUp,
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
