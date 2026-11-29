import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import i18n, { setStoredLanguage } from '../i18n';
import { mapAuthError } from '../lib/authErrors';
import { isMissingColumnOrTableError } from '../lib/rpcHelpers';
import type { AuthorityAssignmentRow, UserRole } from '../types/database';

export interface Profile {
  id: string;
  full_name: string | null;
  role: UserRole;
  language: 'en' | 'hi';
  phone?: string | null;
  is_active?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  authorityAssignments: AuthorityAssignmentRow[];
  loading: boolean;
  authErrorKey: string | null;
  signIn: (
    email: string,
    password: string,
    expectedRole?: 'admin' | 'authority'
  ) => Promise<boolean>;
  signOut: () => Promise<void>;
  changeLanguage: (lang: 'en' | 'hi') => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authorityAssignments, setAuthorityAssignments] = useState<AuthorityAssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [authErrorKey, setAuthErrorKey] = useState<string | null>(null);
  const isSigningInRef = useRef(false);

  async function loadAndVerifyPortalProfile(
    userId: string,
    expectedRole?: 'admin' | 'authority'
  ): Promise<{ profile: Profile; assignments: AuthorityAssignmentRow[] } | null> {
    let { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, language, phone, is_active')
      .eq('id', userId)
      .single();

    if (error && isMissingColumnOrTableError(error)) {
      const fallback = await supabase
        .from('profiles')
        .select('id, full_name, role, language')
        .eq('id', userId)
        .single();
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error || !data) {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.unknownError');
      return null;
    }

    const row = data as Profile;

    if (row.is_active === false) {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.accountDisabled');
      return null;
    }

    // Strict portal role checks; database RLS enforces true server-side authorization.
    if (expectedRole === 'admin' && row.role !== 'admin') {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.notAuthorized');
      return null;
    }

    if (expectedRole === 'authority' && row.role !== 'authority') {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.notAuthorizedAuthority');
      return null;
    }

    if (!expectedRole && row.role !== 'admin' && row.role !== 'authority') {
      await supabase.auth.signOut();
      setAuthErrorKey('auth.notAuthorized');
      return null;
    }

    let loadedAssignments: AuthorityAssignmentRow[] = [];
    if (row.role === 'authority') {
      const { data: assignData, error: assignErr } = await supabase
        .from('authority_assignments')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true);

      if (!assignErr) {
        loadedAssignments = (assignData ?? []) as AuthorityAssignmentRow[];
        if (loadedAssignments.length === 0) {
          await supabase.auth.signOut();
          setAuthErrorKey('auth.authorityNoAssignments');
          return null;
        }
      } else if (!isMissingColumnOrTableError(assignErr)) {
        await supabase.auth.signOut();
        setAuthErrorKey('auth.authorityNoAssignments');
        return null;
      }
    }

    const lang = row.language === 'hi' ? 'hi' : 'en';
    await i18n.changeLanguage(lang);
    setStoredLanguage(lang);
    return { profile: row, assignments: loadedAssignments };
  }

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      if (!mounted) return;
      if (currentSession?.user) {
        const verified = await loadAndVerifyPortalProfile(currentSession.user.id);
        if (!mounted) return;
        if (verified) {
          setSession(currentSession);
          setProfile(verified.profile);
          setAuthorityAssignments(verified.assignments);
        } else {
          setSession(null);
          setProfile(null);
          setAuthorityAssignments([]);
        }
      } else {
        setSession(null);
        setProfile(null);
        setAuthorityAssignments([]);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || isSigningInRef.current) return;
      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setSession(null);
        setProfile(null);
        setAuthorityAssignments([]);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setTimeout(() => {
          if (!mounted) return;
          void loadAndVerifyPortalProfile(nextSession.user.id).then((verified) => {
            if (!mounted) return;
            if (verified) {
              setSession(nextSession);
              setProfile(verified.profile);
              setAuthorityAssignments(verified.assignments);
            } else {
              setSession(null);
              setProfile(null);
              setAuthorityAssignments([]);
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

  async function signIn(
    email: string,
    password: string,
    expectedRole: 'admin' | 'authority' = 'admin'
  ): Promise<boolean> {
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

      const verified = await loadAndVerifyPortalProfile(data.user.id, expectedRole);
      if (!verified) {
        setSession(null);
        setProfile(null);
        setAuthorityAssignments([]);
        return false;
      }

      setSession(data.session);
      setProfile(verified.profile);
      setAuthorityAssignments(verified.assignments);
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
    setAuthorityAssignments([]);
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
        authorityAssignments,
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
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
