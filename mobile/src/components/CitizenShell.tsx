import { createElement, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { CommunityIcon, type CommunityIconName } from './community/CommunityIcon';
import { UserProfilePanel } from './community/UserProfilePanel';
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
  { route: 'Home', labelKey: 'home.navDashboard', icon: 'dashboard' },
  { route: 'Community', labelKey: 'home.navCommunity', icon: 'feed' },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  if (Platform.OS !== 'web') {
    return <Screen scroll={scroll}>{children}</Screen>;
  }

  const displayName = profile?.full_name || session?.user.email || t('common.citizen');
  const emailRaw = session?.user.email || 'citizen';
  const handle = emailRaw.includes('@') ? emailRaw.split('@')[0] : emailRaw;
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

  const brandBlock = (
    <Pressable
      onPress={() => onNavigate('Community')}
      accessibilityRole="button"
      className="flex-row items-center gap-2.5 py-1 active:opacity-85"
    >
      {!logoImgFailed ? (
        createElement('img', {
          src: '/brand/chaukas-icon.png',
          alt: '',
          'aria-hidden': 'true',
          onError: () => setLogoImgFailed(true),
          style: { width: 34, height: 34, objectFit: 'contain' },
        })
      ) : (
        <View className="h-8 w-8 rounded-lg bg-primary items-center justify-center">
          <Text className="text-primary-foreground font-bold text-sm">CC</Text>
        </View>
      )}
      <View className="min-w-0">
        <Text
          className="text-base font-bold text-foreground"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          {t('common.appName')}
        </Text>
        <Text className="text-[11px] font-semibold text-primary">{t('home.portalTitle')}</Text>
      </View>
    </Pressable>
  );

  return (
    <View className="flex-1 bg-background min-h-screen">
      {/* Compact Tablet & Mobile Header + Collapsible Navigation Drawer */}
      <View className="lg:hidden bg-surface border-b border-border-subtle px-4 py-3">
        <View className="w-full max-w-6xl mx-auto flex-row items-center justify-between gap-2">
          {brandBlock}

          <View className="flex-row items-center gap-2">
            <LanguageSwitcher />
            <Pressable
              onPress={() => setMobileMenuOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={title ?? t('home.portalTitle')}
              accessibilityState={{ expanded: mobileMenuOpen }}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-border-subtle bg-background items-center justify-center"
            >
              <CommunityIcon name={mobileMenuOpen ? 'close' : 'menu'} size={18} color="#2D3532" />
            </Pressable>
          </View>
        </View>

        {mobileMenuOpen ? (
          <View className="mt-3 pt-3 border-t border-border-subtle gap-3">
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
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl flex-row items-center gap-2.5 ${
                      isActive ? 'bg-olive' : 'bg-transparent hover:bg-surface-subtle/70'
                    }`}
                  >
                    <CommunityIcon
                      name={item.icon}
                      size={16}
                      color={isActive ? '#FFFDF9' : '#5A6661'}
                    />
                    <Text
                      className={`text-sm ${
                        isActive
                          ? 'text-primary-foreground font-semibold'
                          : 'text-foreground font-medium'
                      }`}
                    >
                      {t(item.labelKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="pt-2 border-t border-border-subtle flex-row items-center justify-between gap-2 flex-wrap">
              <Pressable
                onPress={() => {
                  setMobileMenuOpen(false);
                  openExternalPath('/');
                }}
                accessibilityRole="link"
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-border-subtle bg-surface flex-row items-center gap-1.5"
              >
                <CommunityIcon name="globe" size={14} color="#5A6661" />
                <Text className="text-xs font-semibold text-muted">{t('common.publicSite')}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMobileMenuOpen(false);
                  void signOut();
                }}
                accessibilityRole="button"
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-danger-bg border border-danger-border flex-row items-center gap-1.5"
              >
                <CommunityIcon name="logout" size={14} color="#963626" />
                <Text className="text-xs font-semibold text-danger">{t('common.logout')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* Main Responsive Shell Body (3-Column on Desktop when rightSidebar is provided) */}
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7"
      >
        <View className="flex-col lg:flex-row items-start gap-6 xl:gap-7">
          {/* Desktop Sticky Left Sidebar (Dribbble + LinkedIn Structure) */}
          <View
            className="hidden lg:flex w-[252px] xl:w-[268px] shrink-0 rounded-2xl bg-surface border border-border-subtle p-4 justify-between"
            style={{ position: 'sticky' as unknown as undefined, top: 24 }}
          >
            <View className="gap-4">
              <View className="px-1">{brandBlock}</View>

              <UserProfilePanel
                displayName={displayName}
                handle={handle}
                roleLabel={roleLabel}
                onPressProfile={() => onNavigate('Profile')}
              />

              <View className="gap-1">
                {NAV_ITEMS.map((item) => {
                  const isActive = activeRoute === item.route;
                  return (
                    <Pressable
                      key={item.route}
                      onPress={() => onNavigate(item.route)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      className={`min-h-[42px] px-3.5 py-2 rounded-xl flex-row items-center gap-3 ${
                        isActive ? 'bg-olive' : 'bg-transparent hover:bg-surface-subtle/75'
                      }`}
                    >
                      <CommunityIcon
                        name={item.icon}
                        size={16}
                        color={isActive ? '#FFFDF9' : '#5A6661'}
                      />
                      <Text
                        className={`text-sm ${
                          isActive
                            ? 'text-primary-foreground font-semibold'
                            : 'text-foreground font-medium'
                        }`}
                      >
                        {t(item.labelKey)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Bottom Utility Cluster */}
            <View className="mt-6 pt-4 border-t border-border-subtle gap-2.5">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-[11px] font-medium text-subtle">{t('common.language')}</Text>
                <LanguageSwitcher />
              </View>

              {profile?.role === 'admin' ? (
                <Pressable
                  onPress={() => openExternalPath('/admin')}
                  accessibilityRole="link"
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-success-border bg-success-bg justify-center items-center"
                >
                  <Text className="text-xs font-semibold text-success">
                    {t('common.adminPortal')}
                  </Text>
                </Pressable>
              ) : null}

              {profile?.role === 'authority' ? (
                <Pressable
                  onPress={() => openExternalPath('/authority')}
                  accessibilityRole="link"
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-success-border bg-success-bg justify-center items-center"
                >
                  <Text className="text-xs font-semibold text-success">
                    {t('common.authorityPortal')}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => openExternalPath('/')}
                accessibilityRole="link"
                className="min-h-[38px] px-3 py-2 rounded-lg border border-border-subtle bg-background flex-row items-center gap-2"
              >
                <CommunityIcon name="globe" size={14} color="#5A6661" />
                <Text className="text-xs font-semibold text-muted">{t('common.publicSite')}</Text>
              </Pressable>

              <Pressable
                onPress={() => void signOut()}
                accessibilityRole="button"
                className="min-h-[38px] px-3 py-2 rounded-lg border border-danger-border bg-danger-bg flex-row items-center gap-2"
              >
                <CommunityIcon name="logout" size={14} color="#963626" />
                <Text className="text-xs font-semibold text-danger">{t('common.logout')}</Text>
              </Pressable>
            </View>
          </View>

          {/* Spacious Center Feed / Primary Content */}
          <View className="w-full lg:flex-1 min-w-0">{children}</View>

          {/* Optional Narrow Contextual Right Sidebar */}
          {rightSidebar ? (
            <View className="w-full lg:w-[288px] xl:w-[308px] shrink-0">{rightSidebar}</View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
