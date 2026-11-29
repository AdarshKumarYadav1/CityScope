import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCityScopeData } from '../../context/CityScopeDataContext';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { ThemeSwitcher } from '../ThemeSwitcher';
import { CityScopeLogo } from '../ui/CityScopeLogo';
import { getLocalizedName } from '../../lib/format';
import type { LanguageCode } from '../../types/database';

interface NavItem {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  badgeCount?: number;
}

export function AppShell() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const { profile, session, signOut } = useAuth();
  const {
    cities,
    activeCityId,
    setActiveCityId,
    globalSearch,
    setGlobalSearch,
    unreadCount,
    loading,
    refreshAll,
  } = useCityScopeData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const displayName = profile?.full_name || session?.user.email || t('common.admin');
  const displayEmail = session?.user.email ?? '';

  const navGroups: Array<{ titleKey: string; items: NavItem[] }> = [
    {
      titleKey: 'nav.operationsGroup',
      items: [
        { to: '/admin', labelKey: 'nav.overview', icon: LayoutDashboard },
        { to: '/admin/issues', labelKey: 'nav.issues', icon: ClipboardList },
        { to: '/admin/map', labelKey: 'nav.map', icon: MapIcon },
        { to: '/admin/resolved', labelKey: 'nav.resolved', icon: CheckCircle2 },
      ],
    },
    {
      titleKey: 'nav.intelligenceGroup',
      items: [
        { to: '/admin/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
        {
          to: '/admin/notifications',
          labelKey: 'nav.notifications',
          icon: Bell,
          badgeCount: unreadCount,
        },
      ],
    },
    {
      titleKey: 'nav.systemGroup',
      items: [
        { to: '/admin/accounts', labelKey: 'nav.accounts', icon: Users },
        { to: '/admin/settings', labelKey: 'nav.settings', icon: SettingsIcon },
      ],
    },
  ];

  const currentNavLabel = (() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (
          item.to === '/admin'
            ? location.pathname === '/admin'
            : location.pathname.startsWith(item.to)
        ) {
          return t(item.labelKey);
        }
      }
    }
    return t('nav.overview');
  })();

  const activeCities = cities.filter((c) => c.is_active);

  function renderSidebarContent(isMobile = false) {
    const isCompact = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col bg-[#FFFDF8] dark:bg-[#1B2321]">
        {/* Brand */}
        <div
          className={`flex h-16 items-center border-b border-[#E2D9C5] dark:border-[#2C3834] px-3.5 ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CityScopeLogo className="h-8 w-8 shrink-0" />
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3] truncate">
                  {t('common.appName')}
                </div>
                <div className="text-[11px] font-medium text-[#6E7D78] dark:text-[#97A6A0] truncate">
                  {t('common.platformSubtitle')}
                </div>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="rounded-xl p-1.5 text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]"
              aria-label={t('common.close')}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.titleKey}>
              {!isCompact && (
                <div className="px-2.5 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6E7D78] dark:text-[#97A6A0]">
                  {t(group.titleKey)}
                </div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/admin'}
                        onClick={() => setMobileNavOpen(false)}
                        title={isCompact ? t(item.labelKey) : undefined}
                        className={({ isActive }) =>
                          `group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-colors ${
                            isCompact ? 'justify-center' : ''
                          } ${
                            isActive
                              ? 'bg-[#C9DECE]/75 dark:bg-[#286D67]/35 text-[#286D67] dark:text-[#65CFC6] border border-[#9CD0B4] dark:border-[#286D67]'
                              : 'text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6]/70 dark:hover:bg-[#242E2B] hover:text-[#303D3A] dark:hover:text-[#F4EFE3] border border-transparent'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!isCompact && <span className="truncate flex-1">{t(item.labelKey)}</span>}
                        {!isCompact && item.badgeCount !== undefined && item.badgeCount > 0 && (
                          <span className="font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-lg bg-[#E88D75] px-1.5 text-[11px] font-bold text-[#FFFDF8]">
                            {item.badgeCount}
                          </span>
                        )}
                        {isCompact && item.badgeCount !== undefined && item.badgeCount > 0 && (
                          <span
                            className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#E88D75]"
                            aria-hidden="true"
                          />
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Collapse toggle (desktop) */}
        {!isMobile && (
          <div className="border-t border-[#E2D9C5] dark:border-[#2C3834] p-2.5">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? t('common.expandSidebar') : t('common.collapseSidebar')}
              className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6]/70 dark:hover:bg-[#242E2B] hover:text-[#303D3A] dark:hover:text-[#F4EFE3] transition ${
                isCompact ? 'justify-center' : ''
              }`}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{t('common.collapseSidebar')}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex bg-[#F7F2E6] dark:bg-[#141A18] text-[#303D3A] dark:text-[#F4EFE3] transition-colors">
      {/* Aesthetic pastel circles in background behind frosted content cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-[18%] h-80 w-80 rounded-full bg-[#F1D995]/55 dark:bg-[#6E5824]/25" />
        <div className="absolute top-[12%] -right-16 h-96 w-96 rounded-full bg-[#65CFC6]/40 dark:bg-[#286D67]/25" />
        <div className="absolute top-[42%] left-[26%] h-72 w-72 rounded-full bg-[#A9B6E8]/42 dark:bg-[#495587]/22" />
        <div className="absolute bottom-[8%] right-[16%] h-80 w-80 rounded-full bg-[#E9BDB4]/48 dark:bg-[#6B423D]/22" />
        <div className="absolute -bottom-24 left-[8%] h-96 w-96 rounded-full bg-[#C9DECE]/65 dark:bg-[#286D67]/22" />
      </div>

      {/* Desktop Sidebar */}
      <aside
        className={`relative z-20 hidden lg:block shrink-0 border-r border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] transition-[width] duration-200 ease-out sticky top-0 h-screen ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Tablet / Narrow Screen Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#303D3A]/35 dark:bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/80 dark:bg-[#1B2321]/80 backdrop-blur-xl px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label={t('common.openMenu')}
              className="lg:hidden rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] p-2 text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6E7D78] dark:text-[#97A6A0]">
                <span>{t('common.appName')}</span>
                <span aria-hidden="true">/</span>
                <span className="text-[#286D67] dark:text-[#65CFC6] truncate">
                  {currentNavLabel}
                </span>
              </div>
              <h1 className="font-display text-base font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3] truncate">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          {/* Center / Right Utility Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Global Search */}
            <div className="relative hidden md:block w-56 xl:w-72">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E7D78]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    location.pathname !== '/admin/issues' &&
                    location.pathname !== '/admin'
                  ) {
                    navigate('/admin/issues');
                  }
                }}
                placeholder={t('topbar.searchPlaceholder')}
                aria-label={t('topbar.searchPlaceholder')}
                className="h-8 w-full rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] pl-8 pr-3 text-xs text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:bg-[#FFFDF8] dark:focus:bg-[#1B2321] focus:outline-none transition"
              />
            </div>

            {/* Active City Selector */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 h-8">
              <MapPin
                className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6] shrink-0"
                aria-hidden="true"
              />
              <label htmlFor="topbar-city-select" className="sr-only">
                {t('topbar.cityLabel')}
              </label>
              <select
                id="topbar-city-select"
                value={activeCityId}
                onChange={(e) => setActiveCityId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] focus:outline-none cursor-pointer pr-1"
              >
                <option value="all">{t('common.allCities')}</option>
                {activeCities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {getLocalizedName(city, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Refresh */}
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading}
              title={t('common.refresh')}
              aria-label={t('common.refresh')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <ThemeSwitcher />
            <LanguageSwitcher />

            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => navigate('/admin/notifications')}
              title={
                unreadCount > 0
                  ? t('topbar.unreadCount', { count: unreadCount })
                  : t('topbar.noUnread')
              }
              aria-label={t('nav.notifications')}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] transition"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E88D75] px-1 text-[10px] font-bold text-[#FFFDF8]">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Admin Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                className="inline-flex h-8 items-center gap-2 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] transition"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-[#7952A6] text-[11px] font-bold text-[#FFFDF8]">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden xl:inline max-w-[130px] truncate">{displayName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#6E7D78]" aria-hidden="true" />
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProfileMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-1.5 w-60 z-50 rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-1.5 shadow-lg">
                    <div className="px-2.5 py-2 border-b border-[#EFE7D6] dark:border-[#2C3834]">
                      <div className="text-[11px] font-medium text-[#6E7D78] dark:text-[#97A6A0]">
                        {t('topbar.signedInAs')}
                      </div>
                      <div className="text-xs font-bold text-[#303D3A] dark:text-[#F4EFE3] truncate mt-0.5">
                        {displayName}
                      </div>
                      {displayEmail && (
                        <div className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0] truncate">
                          {displayEmail}
                        </div>
                      )}
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#C9DECE]/70 dark:bg-[#286D67]/40 px-2 py-0.5 text-[10px] font-bold text-[#286D67] dark:text-[#65CFC6] border border-[#9CD0B4] dark:border-[#286D67]">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {t('common.admin')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void signOut();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#963626] dark:text-[#F2A694] hover:bg-[#FBE4DF] dark:hover:bg-[#40211D] transition"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('common.logout')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Active Page Canvas */}
        <main className="admin-surface flex-1 px-4 py-5 lg:px-6 lg:py-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
