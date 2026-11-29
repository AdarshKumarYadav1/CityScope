import { createElement, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { LanguageSwitcher } from './LanguageSwitcher';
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
  children: ReactNode;
  scroll?: boolean;
}

const NAV_ITEMS: Array<{
  route: 'Home' | 'Community' | 'Report' | 'MyReports' | 'Nearby' | 'Notifications' | 'Profile';
  labelKey: string;
}> = [
  { route: 'Home', labelKey: 'home.navDashboard' },
  { route: 'Community', labelKey: 'home.navCommunity' },
  { route: 'Nearby', labelKey: 'home.navNearby' },
  { route: 'Report', labelKey: 'home.navReport' },
  { route: 'MyReports', labelKey: 'home.navMyReports' },
  { route: 'Notifications', labelKey: 'home.navNotifications' },
  { route: 'Profile', labelKey: 'home.navProfile' },
];

export function CitizenShell({
  activeRoute,
  onNavigate,
  title,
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

  function openExternalPath(path: string) {
    if (typeof window !== 'undefined') {
      window.location.assign(path);
    } else {
      void Linking.openURL(path);
    }
  }

  return (
    <View className="flex-1 bg-background min-h-screen">
      {/* Top Web Navigation Bar — matches ChaukasCitizen Pastel AppShell & AuthorityShell */}
      <View className="bg-surface border-b border-border-subtle px-4 py-3">
        <View className="w-full max-w-6xl mx-auto flex-row items-center justify-between gap-3 flex-wrap">
          <View className="flex-row items-center gap-3 flex-wrap">
            <Pressable
              onPress={() => onNavigate('Home')}
              accessibilityRole="button"
              className="min-h-[44px] flex-row items-center gap-2.5 pr-2"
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
                <View className="h-8 w-8 rounded-md bg-primary items-center justify-center">
                  <Text className="text-primary-foreground font-bold text-sm">CC</Text>
                </View>
              )}
              <View>
                <Text
                  className="text-sm font-bold text-foreground"
                  style={{ fontFamily: "'Fraunces', serif" }}
                >
                  {t('common.appName')}
                </Text>
                <Text className="text-xs font-semibold text-primary">{t('home.portalTitle')}</Text>
              </View>
            </Pressable>

            <View className="hidden md:flex flex-row items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeRoute === item.route;
                return (
                  <Pressable
                    key={item.route}
                    onPress={() => onNavigate(item.route)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    className={`min-h-[44px] px-3 py-2 rounded-md justify-center border ${
                      isActive
                        ? 'bg-success-bg border-success-border'
                        : 'bg-transparent border-transparent'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold ${
                        isActive ? 'text-success' : 'text-muted'
                      }`}
                    >
                      {t(item.labelKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="flex-row items-center gap-2 flex-wrap">
            <Pressable
              onPress={() => openExternalPath('/')}
              accessibilityRole="link"
              className="min-h-[44px] px-3 py-2 rounded-md border border-border-subtle bg-surface justify-center"
            >
              <Text className="text-xs font-semibold text-muted">{t('common.publicSite')}</Text>
            </Pressable>

            {profile?.role === 'admin' ? (
              <Pressable
                onPress={() => openExternalPath('/admin')}
                accessibilityRole="link"
                className="min-h-[44px] px-3 py-2 rounded-md border border-success-border bg-success-bg justify-center"
              >
                <Text className="text-xs font-semibold text-success">{t('common.adminPortal')}</Text>
              </Pressable>
            ) : null}

            {profile?.role === 'authority' ? (
              <Pressable
                onPress={() => openExternalPath('/authority')}
                accessibilityRole="link"
                className="min-h-[44px] px-3 py-2 rounded-md border border-success-border bg-success-bg justify-center"
              >
                <Text className="text-xs font-semibold text-success">
                  {t('common.authorityPortal')}
                </Text>
              </Pressable>
            ) : null}

            <LanguageSwitcher />

            <Pressable
              onPress={() => setMobileMenuOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={title ?? t('home.portalTitle')}
              className="md:hidden min-h-[44px] min-w-[44px] px-3 rounded-md border border-border bg-surface items-center justify-center"
            >
              <Text className="text-sm font-semibold text-foreground">
                {mobileMenuOpen ? t('common.close') : '☰'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void signOut()}
              accessibilityRole="button"
              className="hidden md:flex min-h-[44px] px-3 py-2 rounded-md border border-danger-border bg-danger-bg justify-center"
            >
              <Text className="text-xs font-semibold text-danger">{t('common.logout')}</Text>
            </Pressable>
          </View>
        </View>

        {/* Narrow Browser / Tablet Navigation Drawer */}
        {mobileMenuOpen ? (
          <View className="md:hidden mt-3 pt-3 border-t border-border-subtle gap-1.5">
            <Text className="text-xs font-medium text-muted px-2 pb-1">{displayName}</Text>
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
                  className={`min-h-[44px] px-3 py-2 rounded-md justify-center border ${
                    isActive
                      ? 'bg-success-bg border-success-border'
                      : 'bg-background border-transparent'
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      isActive ? 'text-success' : 'text-foreground'
                    }`}
                  >
                    {t(item.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => {
                setMobileMenuOpen(false);
                void signOut();
              }}
              accessibilityRole="button"
              className="min-h-[44px] px-3 py-2 rounded-md bg-danger-bg border border-danger-border justify-center mt-1"
            >
              <Text className="text-sm font-semibold text-danger">{t('common.logout')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Screen scroll={scroll} className="w-full max-w-6xl mx-auto">
        {children}
      </Screen>
    </View>
  );
}
