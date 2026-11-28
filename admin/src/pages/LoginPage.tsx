import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/authErrors';
import { supabase } from '../lib/supabase';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { CityScopeLogo } from '../components/ui/CityScopeLogo';

export function LoginPage() {
  const { t } = useTranslation();
  const { session, profile, loading: authLoading, authErrorKey, signIn, clearAuthError } =
    useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrorKey, setValidationErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && session && profile?.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    clearAuthError();
    setValidationErrorKey(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setValidationErrorKey(emailErr);
      return;
    }
    if (!password) {
      setValidationErrorKey('auth.passwordRequired');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
    } finally {
      setSubmitting(false);
    }
  }

  const displayedErrorKey = validationErrorKey ?? authErrorKey;
  const isSupabaseMissingEnv =
    (supabase as unknown as { supabaseUrl?: string }).supabaseUrl ===
    'https://unconfigured.supabase.co';

  return (
    <main className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 flex flex-col justify-center p-6 transition-colors">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        {/* Left Brand Context Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <CityScopeLogo className="h-9 w-9" />
              <div>
                <div className="text-base font-semibold tracking-tight">{t('common.appName')}</div>
                <div className="text-xs text-slate-400">{t('common.platformSubtitle')}</div>
              </div>
            </div>

            <h2 className="mt-10 text-xl font-semibold tracking-tight text-white">
              {t('auth.loginHeroTitle')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {t('auth.loginHeroBody')}
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 flex items-start gap-2.5 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" aria-hidden="true" />
            <span>{t('auth.securityNotice')}</span>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-8">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('landing.backToHome')}</span>
              </Link>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                {t('common.adminTitle')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <LanguageSwitcher />
            </div>
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t('auth.loginTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('auth.loginSubtitle')}</p>

          {isSupabaseMissingEnv && (
            <div className="mt-4 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              {t('auth.missingEnvConfig')}
            </div>
          )}

          {displayedErrorKey && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
            >
              {t(displayedErrorKey)}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('auth.email')}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.emailPlaceholder')}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15 transition"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('auth.password')}
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15 transition"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D625B] disabled:opacity-60 transition cursor-pointer"
            >
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
