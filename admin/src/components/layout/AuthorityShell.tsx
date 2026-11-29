import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Shield,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAuthorityData } from '../../context/AuthorityContext';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { ThemeSwitcher } from '../ThemeSwitcher';
import { CityScopeLogo } from '../ui/CityScopeLogo';
import { DashboardAmbientBackdrop } from '../ui/DashboardAmbientBackdrop';

export function AuthorityShell() {
  const { t } = useTranslation();
  const { profile, session, signOut } = useAuth();
  const { loading, refreshAll } = useAuthorityData();

  const displayName = profile?.full_name || session?.user.email || t('common.authority');

  const navItems = [
    { to: '/authority', labelKey: 'authority.navDashboard', icon: LayoutDashboard, end: true },
    { to: '/authority/issues', labelKey: 'authority.navIssues', icon: ClipboardList, end: false },
    { to: '/authority/profile', labelKey: 'authority.navProfile', icon: UserCheck, end: true },
  ];

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F7F2E6] dark:bg-[#141A18] text-[#303D3A] dark:text-[#F4EFE3] transition-colors">
      <DashboardAmbientBackdrop />
      <header className="sticky top-0 z-30 border-b border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/78 dark:bg-[#1B2321]/78 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/authority" className="flex items-center gap-2.5 shrink-0">
              <CityScopeLogo className="h-8 w-8" />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
                  {t('common.appName')}
                </div>
                <div className="text-[11px] font-semibold text-[#286D67] dark:text-[#65CFC6]">
                  {t('authority.portalTitle')}
                </div>
              </div>
            </Link>

            <nav aria-label="Authority navigation" className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition border ${
                        isActive
                          ? 'bg-[#DCEFE4]/70 dark:bg-[#286D67]/30 text-[#1D5C48] dark:text-[#65CFC6] border-[#9CD0B4] dark:border-[#286D67]'
                          : 'text-[#52615D] dark:text-[#CBD4CE] border-transparent hover:bg-[#EFE7D6]/70 dark:hover:bg-[#242E2B] hover:text-[#303D3A] dark:hover:text-[#F4EFE3]'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(item.labelKey)}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="cs-comic-btn hidden sm:inline-flex h-8 items-center rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36]"
            >
              {t('common.publicSite')}
            </Link>

            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading}
              aria-label={t('common.refresh')}
              className="cs-comic-btn-sm inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>

            <ThemeSwitcher />
            <LanguageSwitcher />

            <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 py-1 text-xs">
              <Shield className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
              <span className="max-w-[120px] truncate font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                {displayName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={t('common.logout')}
              className="cs-comic-btn inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E88D75] dark:border-[#8C4537] bg-[#FBE4DF] dark:bg-[#40211D] px-2.5 text-xs font-semibold text-[#963626] dark:text-[#F2A694] hover:bg-[#F6D3CB] dark:hover:bg-[#532B26] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('common.logout')}</span>
            </button>
          </div>
        </div>

        {/* Mobile sub-navigation */}
        <div className="md:hidden border-t border-[#E2D9C5] dark:border-[#2C3834] px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap border ${
                    isActive
                      ? 'bg-[#DCEFE4]/70 dark:bg-[#286D67]/30 text-[#1D5C48] dark:text-[#65CFC6] border-[#9CD0B4] dark:border-[#286D67]'
                      : 'text-[#52615D] dark:text-[#CBD4CE] border-transparent'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </div>
      </header>

      <main className="admin-surface relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>
    </div>
  );
}
