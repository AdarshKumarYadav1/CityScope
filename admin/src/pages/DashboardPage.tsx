import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';

export function DashboardPage() {
  const { t } = useTranslation();
  const { profile, session, signOut } = useAuth();
  const displayName = profile?.full_name || session?.user.email || t('common.admin');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold">{t('common.adminTitle')}</h1>
            <p className="text-xs text-slate-500">{t('common.appName')}</p>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.logout')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-xl font-semibold">
            {t('dashboard.welcome', { name: displayName })}
          </h2>
          <p className="mt-2 text-sm text-slate-600">{t('dashboard.placeholderNote')}</p>
        </div>
      </main>
    </div>
  );
}
