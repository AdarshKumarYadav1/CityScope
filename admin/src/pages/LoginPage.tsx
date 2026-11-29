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
  if (!authLoading && session && profile?.role === 'authority') {
    return <Navigate to="/authority" replace />;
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
      await signIn(email, password, 'admin');
    } finally {
      setSubmitting(false);
    }
  }

  const displayedErrorKey = validationErrorKey ?? authErrorKey;
  const isSupabaseMissingEnv =
    (supabase as unknown as { supabaseUrl?: string }).supabaseUrl ===
    'https://unconfigured.supabase.co';

  return (
    <main className="min-h-screen bg-[#F7F2E6] dark:bg-[#141A18] flex flex-col justify-center p-6 transition-colors">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl border-2 border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] shadow-[0_24px_60px_-20px_rgba(48,61,58,0.16)] overflow-hidden">
        {/* Left Illustrated Brand Panel */}
        <div className="lg:col-span-5 bg-[#286D67] dark:bg-[#163B38] text-[#FFFDF8] p-8 flex flex-col justify-between relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#65CFC6]/20"
          />
          <div className="relative z-10 space-y-5">
            <div className="flex items-center gap-2.5">
              <CityScopeLogo className="h-9 w-9" />
              <div>
                <div className="font-display text-base font-bold tracking-tight text-[#FFFDF8]">
                  {t('common.appName')}
                </div>
                <div className="text-xs text-[#C9DECE]">{t('common.platformSubtitle')}</div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFDF8]/12 border border-[#65CFC6]/30 p-3 flex items-center justify-center">
              <img
                src="/illustrations/community-cityscape.png"
                alt=""
                aria-hidden="true"
                className="w-full max-h-40 object-contain"
              />
            </div>

            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#FFFDF8]">
                {t('auth.loginHeroTitle')}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#DCEFE4]">
                {t('auth.loginHeroBody')}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-6 pt-5 border-t border-[#65CFC6]/25 flex items-start gap-2.5 text-xs text-[#C9DECE]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#F1D995] mt-0.5" aria-hidden="true" />
            <span>{t('auth.securityNotice')}</span>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-8">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:text-[#286D67] dark:hover:text-[#65CFC6] transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('landing.backToHome')}</span>
              </Link>
              <span className="text-[#CFC2A8] dark:text-[#364440]" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E7D78] dark:text-[#97A6A0]">
                <Lock className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
                {t('common.adminTitle')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <LanguageSwitcher />
            </div>
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
            {t('auth.loginTitle')}
          </h1>
          <p className="mt-1 text-sm text-[#52615D] dark:text-[#CBD4CE]">
            {t('auth.loginSubtitle')}
          </p>

          {isSupabaseMissingEnv && (
            <div className="mt-4 rounded-xl border border-[#F1D995] dark:border-[#6E5824] bg-[#FAF0CE] dark:bg-[#3A2F16] px-3.5 py-2.5 text-xs font-medium text-[#7A5714] dark:text-[#F1D995]">
              {t('auth.missingEnvConfig')}
            </div>
          )}

          {displayedErrorKey && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#E88D75] dark:border-[#8C4537] bg-[#FBE4DF] dark:bg-[#40211D] px-3.5 py-2.5 text-sm font-medium text-[#963626] dark:text-[#F2A694]"
            >
              {t(displayedErrorKey)}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE]"
              >
                {t('auth.email')}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.emailPlaceholder')}
                className="mt-1.5 block w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/50 dark:bg-[#242E2B] px-3.5 py-2.5 text-sm text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:bg-[#FFFDF8] dark:focus:bg-[#1B2321] focus:outline-none focus:ring-2 focus:ring-[#286D67]/15 transition"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE]"
              >
                {t('auth.password')}
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="mt-1.5 block w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/50 dark:bg-[#242E2B] px-3.5 py-2.5 text-sm text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:bg-[#FFFDF8] dark:focus:bg-[#1B2321] focus:outline-none focus:ring-2 focus:ring-[#286D67]/15 transition"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-xl bg-[#286D67] px-4 py-2.5 text-sm font-bold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-60 transition cursor-pointer"
            >
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#EFE7D6] dark:border-[#2C3834] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE]">
            <a href="/portal" className="hover:text-[#286D67] dark:hover:text-[#65CFC6] underline">
              {t('common.citizenPortal')}
            </a>
            <Link to="/authority/login" className="hover:text-[#286D67] dark:hover:text-[#65CFC6] underline">
              {t('common.authorityPortal')}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
