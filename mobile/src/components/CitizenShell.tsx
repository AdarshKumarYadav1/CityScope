import { createElement, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { CommunityIcon, type CommunityIconName } from './community/CommunityIcon';
import { getUserInitials, UserProfilePanel } from './community/UserProfilePanel';
import { Screen } from './ui';

export type CitizenNavRoute =
  | 'Home'
  | 'Community'
  | 'Report'
  | 'MyReports'
  | 'Nearby'
  | 'Notifications'
  | 'IssueDetail'
  | 'Profile';

interface CitizenShellProps {
  activeRoute: CitizenNavRoute;
  onNavigate: (
    route: 'Home' | 'Community' | 'Report' | 'MyReports' | 'Nearby' | 'Notifications' | 'Profile'
  ) => void;
  title?: string;
  rightSidebar?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
}

const NAV_ITEMS: Array<{
  route: 'Home' | 'Community' | 'Report' | 'MyReports' | 'Nearby' | 'Notifications' | 'Profile';
  labelKey: string;
  icon: CommunityIconName;
}> = [
  { route: 'Community', labelKey: 'home.navCommunity', icon: 'feed' },
  { route: 'Home', labelKey: 'home.navDashboard', icon: 'dashboard' },
  { route: 'Nearby', labelKey: 'home.navNearby', icon: 'nearby' },
  { route: 'Report', labelKey: 'home.navReport', icon: 'report' },
  { route: 'MyReports', labelKey: 'home.navMyReports', icon: 'reports' },
  { route: 'Notifications', labelKey: 'home.navNotifications', icon: 'bell' },
  { route: 'Profile', labelKey: 'home.navProfile', icon: 'user' },
];

export function CitizenShell({
  activeRoute,
  onNavigate,
  title,
  rightSidebar,
  children,
  scroll = true,
}: CitizenShellProps) {
  const { t } = useTranslation();
  const { profile, session, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  if (Platform.OS !== 'web') {
    return <Screen scroll={scroll}>{children}</Screen>;
  }

  const displayName = profile?.full_name || session?.user.email || t('common.citizen');
  const emailRaw = session?.user.email || 'citizen';
  const handle = emailRaw.includes('@') ? emailRaw.split('@')[0] : emailRaw;
  const initials = getUserInitials(displayName);
  const roleLabel =
    profile?.role === 'admin'
      ? t('common.admin')
      : profile?.role === 'authority'
      ? t('common.authority')
      : t('common.citizen');

  function openExternalPath(path: string) {
    if (typeof window !== 'undefined') {
      window.location.assign(path);
    } else {
      void Linking.openURL(path);
    }
  }

  const brandBlock = (compact = false) => (
    <Pressable
      onPress={() => onNavigate('Community')}
      accessibilityRole="button"
      className={`flex-row items-center gap-2.5 py-1 active:opacity-85 ${
        compact ? 'justify-center' : ''
      }`}
    >
      {!logoImgFailed ? (
        createElement('img', {
          src: '/brand/chaukas-icon.png',
          alt: '',
          'aria-hidden': 'true',
          onError: () => setLogoImgFailed(true),
          style: { width: 32, height: 32, objectFit: 'contain' },
        })
      ) : (
        <View className="h-8 w-8 rounded-xl bg-[#286D67] items-center justify-center">
          <Text className="text-[#FFFDF8] font-bold text-sm">CC</Text>
        </View>
      )}
      {!compact ? (
        <View className="min-w-0">
          <Text
            className="text-sm font-bold text-[#FFFDF8]"
            style={{ fontFamily: "'Fraunces', serif" }}
            numberOfLines={1}
          >
            {t('common.appName')}
          </Text>
          <Text className="text-[11px] font-semibold text-[#65CFC6]" numberOfLines={1}>
            {t('home.portalTitle')}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <View className="flex-1 bg-background min-h-screen relative">
      {/* Blurred Pastel Ambient Background matching Admin & Authority Portals */}
      <View
        pointerEvents="none"
        style={{
          position: 'fixed' as unknown as 'absolute',
          inset: 0,
          zIndex: 0,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            position: 'absolute',
            top: -96,
            left: '14%',
            width: 380,
            height: 380,
            borderRadius: 9999,
            backgroundColor: 'rgba(241, 217, 149, 0.72)',
            filter: 'blur(72px)',
          } as unknown as object}
        />
        <View
          style={{
            position: 'absolute',
            top: '8%',
            right: -64,
            width: 440,
            height: 440,
            borderRadius: 9999,
            backgroundColor: 'rgba(101, 207, 198, 0.52)',
            filter: 'blur(76px)',
          } as unknown as object}
        />
        <View
          style={{
            position: 'absolute',
            top: '42%',
            left: '24%',
            width: 350,
            height: 350,
            borderRadius: 9999,
            backgroundColor: 'rgba(169, 182, 232, 0.52)',
            filter: 'blur(76px)',
          } as unknown as object}
        />
        <View
          style={{
            position: 'absolute',
            bottom: '6%',
            right: '14%',
            width: 380,
            height: 380,
            borderRadius: 9999,
            backgroundColor: 'rgba(233, 189, 180, 0.6)',
            filter: 'blur(76px)',
          } as unknown as object}
        />
        <View
          style={{
            position: 'absolute',
            bottom: -96,
            left: '6%',
            width: 440,
            height: 440,
            borderRadius: 9999,
            backgroundColor: 'rgba(201, 222, 206, 0.78)',
            filter: 'blur(72px)',
          } as unknown as object}
        />
        <View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(247, 243, 233, 0.28)',
            backdropFilter: 'blur(36px)',
          } as unknown as object}
        />
      </View>

      {/* Main Web Workspace Layout: Disconnected Dark Sidebar + Right Content Column */}
      <View className="relative z-10 flex-1 flex-col lg:flex-row items-stretch">
        {/* Mobile Header & Disconnected Drawer */}
        <View className="lg:hidden px-4 pt-3 pb-1">
          <View
            className="cs-glass-card rounded-2xl border border-border-subtle px-3.5 py-2.5 flex-row items-center justify-between gap-2"
            style={{ boxShadow: '0 4px 18px -8px rgba(48, 61, 58, 0.12)' } as unknown as object}
          >
            <Pressable
              onPress={() => setMobileMenuOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={title ?? t('home.portalTitle')}
              accessibilityState={{ expanded: mobileMenuOpen }}
              className="cs-comic-btn-sm h-9 w-9 rounded-xl border border-border-subtle bg-surface items-center justify-center"
            >
              <CommunityIcon name={mobileMenuOpen ? 'close' : 'menu'} size={18} color="#2D3532" />
            </Pressable>

            <View className="flex-row items-center gap-2">
              <LanguageSwitcher />
              <Pressable
                onPress={() => onNavigate('Profile')}
                accessibilityRole="button"
                className="cs-comic-btn-sm h-9 px-2.5 rounded-xl border border-border-subtle bg-surface flex-row items-center gap-1.5"
              >
                <View className="h-5 w-5 rounded-lg bg-[#7952A6] items-center justify-center">
                  <Text className="text-[10px] font-bold text-[#FFFDF8]">{initials}</Text>
                </View>
                <Text className="text-xs font-semibold text-foreground" numberOfLines={1}>
                  {displayName}
                </Text>
              </Pressable>
            </View>
          </View>

          {mobileMenuOpen ? (
            <View
              className="mt-2.5 rounded-3xl p-4 gap-3 border border-[#2C3E3A]"
              style={{
                backgroundColor: '#1B2624',
                boxShadow: '0 16px 36px -12px rgba(20, 38, 34, 0.45)',
              } as unknown as object}
            >
              <View className="pb-2 border-b border-[#2C3E3A]">{brandBlock(false)}</View>

              <UserProfilePanel
                displayName={displayName}
                handle={handle}
                roleLabel={roleLabel}
                onPressProfile={() => {
                  setMobileMenuOpen(false);
                  onNavigate('Profile');
                }}
              />

              <View className="gap-1">
                {NAV_ITEMS.map((item) => {
                  const isActive = activeRoute === item.route;
                  return (
                    <Pressable
                      key={item.route}
                      onPress={() => {
                        setMobileMenuOpen(false);
                        onNavigate(item.route);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      className={`min-h-[42px] px-3.5 py-2 rounded-2xl flex-row items-center gap-2.5 ${
                        isActive ? 'bg-[#FFFDF8]' : 'bg-transparent hover:bg-[#263835]'
                      }`}
                    >
                      <CommunityIcon
                        name={item.icon}
                        size={16}
                        color={isActive ? '#1B2624' : '#C9D8D3'}
                      />
                      <Text
                        className={`text-sm ${
                          isActive
                            ? 'text-[#1B2624] font-semibold'
                            : 'text-[#C9D8D3] font-medium'
                        }`}
                      >
                        {t(item.labelKey)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="pt-2 border-t border-[#2C3E3A] flex-row items-center justify-between gap-2 flex-wrap">
                <Pressable
                  onPress={() => {
                    setMobileMenuOpen(false);
                    openExternalPath('/');
                  }}
                  accessibilityRole="link"
                  className="cs-comic-btn-sm min-h-[38px] px-3 py-1.5 rounded-xl border border-[#2C3E3A] bg-[#243431] flex-row items-center gap-1.5"
                >
                  <CommunityIcon name="globe" size={14} color="#C9D8D3" />
                  <Text className="text-xs font-semibold text-[#C9D8D3]">{t('common.publicSite')}</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMobileMenuOpen(false);
                    void signOut();
                  }}
                  accessibilityRole="button"
                  className="cs-comic-btn-sm min-h-[38px] px-3 py-1.5 rounded-xl bg-danger-bg border border-danger-border flex-row items-center gap-1.5"
                >
                  <CommunityIcon name="logout" size={14} color="#963626" />
                  <Text className="text-xs font-semibold text-danger">{t('common.logout')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        {/* Desktop Disconnected Floating Dark Charcoal-Teal Sidebar Pill */}
        <View
          className="hidden lg:flex shrink-0 border border-[#2C3E3A] justify-between overflow-hidden"
          style={{
            position: 'sticky' as unknown as 'relative',
            top: 12,
            marginLeft: 14,
            marginTop: 12,
            marginBottom: 12,
            height: 'calc(100vh - 24px)' as unknown as number,
            width: collapsed ? 72 : 256,
            borderRadius: 24,
            backgroundColor: '#1B2624',
            boxShadow: '0 14px 34px -12px rgba(20, 38, 34, 0.38)',
          } as unknown as object}
        >
          <View className="flex-1">
            <View className="h-16 px-3.5 border-b border-[#2C3E3A] justify-center">
              {brandBlock(collapsed)}
            </View>

            <View className="px-2.5 py-4 gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeRoute === item.route;
                return (
                  <Pressable
                    key={item.route}
                    onPress={() => onNavigate(item.route)}
                    accessibilityRole="button"
                    accessibilityLabel={t(item.labelKey)}
                    accessibilityState={{ selected: isActive }}
                    className={`min-h-[42px] px-3 py-2.5 rounded-2xl flex-row items-center gap-3 ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      isActive ? 'bg-[#FFFDF8]' : 'bg-transparent hover:bg-[#263835]'
                    }`}
                    style={
                      isActive
                        ? ({ boxShadow: '0 4px 12px rgba(0, 0, 0, 0.22)' } as unknown as object)
                        : undefined
                    }
                  >
                    <CommunityIcon
                      name={item.icon}
                      size={16}
                      color={isActive ? '#1B2624' : '#C9D8D3'}
                    />
                    {!collapsed ? (
                      <Text
                        className={`text-[13px] ${
                          isActive
                            ? 'text-[#1B2624] font-semibold'
                            : 'text-[#C9D8D3] font-medium'
                        }`}
                        numberOfLines={1}
                      >
                        {t(item.labelKey)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Bottom Utility Cluster in Dark Pill */}
          <View className="p-2.5 border-t border-[#2C3E3A] gap-1.5">
            {profile?.role === 'admin' && !collapsed ? (
              <Pressable
                onPress={() => openExternalPath('/admin')}
                accessibilityRole="link"
                className="cs-comic-btn-sm min-h-[36px] px-3 py-1.5 rounded-2xl border border-[#2C3E3A] bg-[#243431] justify-center items-center"
              >
                <Text className="text-xs font-semibold text-[#65CFC6]">
                  {t('common.adminPortal')}
                </Text>
              </Pressable>
            ) : null}

            {profile?.role === 'authority' && !collapsed ? (
              <Pressable
                onPress={() => openExternalPath('/authority')}
                accessibilityRole="link"
                className="cs-comic-btn-sm min-h-[36px] px-3 py-1.5 rounded-2xl border border-[#2C3E3A] bg-[#243431] justify-center items-center"
              >
                <Text className="text-xs font-semibold text-[#65CFC6]">
                  {t('common.authorityPortal')}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => openExternalPath('/')}
              accessibilityRole="link"
              className={`min-h-[36px] px-2.5 py-2 rounded-2xl flex-row items-center gap-2 hover:bg-[#263835] ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              <CommunityIcon name="globe" size={14} color="#C9D8D3" />
              {!collapsed ? (
                <Text className="text-xs font-semibold text-[#C9D8D3]">
                  {t('common.publicSite')}
                </Text>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => void signOut()}
              accessibilityRole="button"
              accessibilityLabel={t('common.logout')}
              className={`min-h-[36px] px-2.5 py-2 rounded-2xl flex-row items-center gap-2 hover:bg-[#40211D] ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              <CommunityIcon name="logout" size={14} color="#F2A694" />
              {!collapsed ? (
                <Text className="text-xs font-semibold text-[#F2A694]">{t('common.logout')}</Text>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => setCollapsed((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`min-h-[36px] px-2.5 py-2 rounded-2xl flex-row items-center gap-2 hover:bg-[#263835] ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              <CommunityIcon
                name={collapsed ? 'chevronRight' : 'chevronLeft'}
                size={14}
                color="#A7B8B2"
              />
              {!collapsed ? (
                <Text className="text-xs font-semibold text-[#A7B8B2]">
                  {t('home.portalTitle')}
                </Text>
              ) : null}
            </Pressable>
          </View>
        </View>

        {/* Right Main Content Column with Floating Header Pills + Canvas */}
        <View className="flex-1 min-w-0">
          {/* Desktop Floating Header Pills matching Admin Dashboard */}
          <View
            className="hidden lg:flex flex-row items-center justify-between gap-3 px-6 xl:px-8 pt-3"
            style={{ position: 'sticky' as unknown as 'relative', top: 12, zIndex: 30 } as unknown as object}
          >
            {/* Expansive Quick Action / Search Jump Pill */}
            <Pressable
              onPress={() => onNavigate('Community')}
              accessibilityRole="button"
              className="cs-glass-card flex-1 max-w-xl h-10 rounded-2xl border border-border-subtle px-3.5 flex-row items-center gap-2.5"
              style={{ boxShadow: '0 2px 12px -6px rgba(48, 61, 58, 0.1)' } as unknown as object}
            >
              <CommunityIcon name="search" size={15} color="#78827D" />
              <Text className="text-xs text-subtle" numberOfLines={1}>
                {t('community.searchPlaceholder')}
              </Text>
            </Pressable>

            {/* Right Controls: Translate + Citizen Profile Pill */}
            <View className="flex-row items-center gap-2">
              <View
                className="cs-glass-card h-10 px-1.5 rounded-2xl border border-border-subtle justify-center"
                style={{ boxShadow: '0 2px 12px -6px rgba(48, 61, 58, 0.1)' } as unknown as object}
              >
                <LanguageSwitcher />
              </View>

              <Pressable
                onPress={() => onNavigate('Profile')}
                accessibilityRole="button"
                accessibilityLabel={displayName}
                className="cs-comic-btn cs-glass-card h-10 px-3 rounded-2xl border border-border-subtle flex-row items-center gap-2"
                style={{ boxShadow: '0 2px 12px -6px rgba(48, 61, 58, 0.1)' } as unknown as object}
              >
                <View className="h-6 w-6 rounded-xl bg-[#286D67] items-center justify-center">
                  <Text className="text-[11px] font-bold text-[#FFFDF8]">{initials}</Text>
                </View>
                <Text className="text-xs font-semibold text-foreground max-w-[140px]" numberOfLines={1}>
                  {displayName}
                </Text>
              </Pressable>
            </View>
          </View>

          <ScrollView
            className="flex-1"
            contentContainerClassName="w-full max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 py-5 lg:py-6"
          >
            <View className="flex-col lg:flex-row items-start gap-6 xl:gap-7">
              <View className="w-full lg:flex-1 min-w-0">{children}</View>

              {rightSidebar ? (
                <View className="w-full lg:w-[292px] xl:w-[312px] shrink-0">{rightSidebar}</View>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
