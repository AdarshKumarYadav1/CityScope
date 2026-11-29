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
  Menu,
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
import { DashboardAmbientBackdrop } from '../ui/DashboardAmbientBackdrop';

interface NavItem {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  badgeCount?: number;
}

export function AppShell() {
  const { t } = useTranslation();
  const { profile, session, signOut } = useAuth();
  const {
    globalSearch,
    setGlobalSearch,
    unreadCount,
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

  function renderSidebarContent(isMobile = false) {
    const isCompact = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col bg-[#1B2624] dark:bg-[#0F1716] text-[#F4EFE3]">
        {/* Brand */}
        <div
          className={`flex h-16 items-center border-b border-[#2C3E3A] dark:border-[#22302D] px-3.5 ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CityScopeLogo className="h-8 w-8 shrink-0" />
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-[#FFFDF8] truncate">
                  {t('common.appName')}
                </div>
                <div className="text-[11px] font-medium text-[#98ABA5] truncate">
                  {t('common.platformSubtitle')}
                </div>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="rounded-xl p-1.5 text-[#C9D8D3] hover:bg-[#263835] hover:text-[#FFFDF8] cursor-pointer"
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
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7F948E]">
                  {t(group.titleKey)}
                </div>
              )}
              <ul className="space-y-1">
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
                          `group relative flex items-center gap-2.5 rounded-2xl px-2.5 py-2.5 text-[13px] font-semibold transition-all duration-150 ${
                            isCompact ? 'justify-center' : ''
                          } ${
                            isActive
                              ? 'bg-[#FFFDF8] text-[#1B2624] shadow-[0_4px_12px_rgba(0,0,0,0.22)] border border-transparent'
                              : 'text-[#C9D8D3] hover:bg-[#263835] hover:text-[#FFFDF8] border border-transparent'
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
          <div className="border-t border-[#2C3E3A] dark:border-[#22302D] p-2.5">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? t('common.expandSidebar') : t('common.collapseSidebar')}
              className={`flex w-full items-center gap-2 rounded-2xl px-2.5 py-2 text-xs font-semibold text-[#A7B8B2] hover:bg-[#263835] hover:text-[#FFFDF8] transition cursor-pointer ${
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
      <DashboardAmbientBackdrop />

      {/* Desktop Disconnected Floating Sidebar Pill */}
      <aside
        className={`relative z-20 hidden lg:block shrink-0 sticky top-3 my-3 ml-3.5 h-[calc(100vh-1.5rem)] rounded-3xl border border-[#2C3E3A] dark:border-[#22302D] bg-[#1B2624] dark:bg-[#0F1716] overflow-hidden shadow-[0_14px_34px_-12px_rgba(20,38,34,0.38)] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Tablet / Narrow Screen Disconnected Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden p-3">
          <div
            className="fixed inset-0 bg-[#303D3A]/35 dark:bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] rounded-3xl border border-[#2C3E3A] dark:border-[#22302D] bg-[#1B2624] dark:bg-[#0F1716] overflow-hidden shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Debloated Floating Header Pills matching Dribbble reference */}
        <header className="sticky top-3 z-30 mx-4 lg:mx-6 mt-3 flex items-center justify-between gap-3">
          {/* Left: Mobile Menu + Expansive Floating Search Bar */}
          <div className="flex flex-1 items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label={t('common.openMenu')}
              className="cs-comic-btn-sm lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/88 dark:bg-[#1B2321]/88 backdrop-blur-xl text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B] shadow-[0_2px_12px_-6px_rgba(48,61,58,0.12)] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative flex-1 max-w-2xl">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7D78]"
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
                className="h-10 w-full rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/88 dark:bg-[#1B2321]/88 backdrop-blur-xl pl-10 pr-4 text-xs sm:text-sm text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] shadow-[0_2px_12px_-6px_rgba(48,61,58,0.1)] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:bg-[#FFFDF8] dark:focus:bg-[#1B2321] focus:outline-none transition"
              />
            </div>
          </div>

          {/* Right: Dark Switch, Translate, Profile Window */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher className="h-10 rounded-2xl px-3 bg-[#FFFDF8]/88 dark:bg-[#1B2321]/88 backdrop-blur-xl shadow-[0_2px_12px_-6px_rgba(48,61,58,0.1)]" />
            <LanguageSwitcher className="h-10 rounded-2xl px-1.5 bg-[#EFE7D6]/80 dark:bg-[#1B2321]/88 backdrop-blur-xl shadow-[0_2px_12px_-6px_rgba(48,61,58,0.1)]" />

            {/* Admin Profile Window */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                className="cs-comic-btn inline-flex h-10 items-center gap-2 rounded-2xl border border-[#E2D9C5]/90 dark:border-[#2C3834] bg-[#FFFDF8]/88 dark:bg-[#1B2321]/88 backdrop-blur-xl px-3 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] shadow-[0_2px_12px_-6px_rgba(48,61,58,0.1)] cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-[#7952A6] text-[11px] font-bold text-[#FFFDF8]">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[130px] truncate">{displayName}</span>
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
