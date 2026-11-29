import { createElement, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Banner, Card, Screen } from './ui';
import { isSupabaseConfigured } from '../lib/supabase';

interface PortalAuthCardProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  belowCard?: ReactNode;
}

export function openPortalExternalPath(path: string) {
  if (typeof window !== 'undefined') {
    window.location.assign(path);
  } else {
    void Linking.openURL(path);
  }
}

export function PortalAuthCard({
  title,
  subtitle,
  children,
  belowCard,
}: PortalAuthCardProps) {
  const { t } = useTranslation();
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  if (Platform.OS !== 'web') {
    return (
      <Screen centered>
        <View className="flex-row items-center justify-between gap-2 mb-6 flex-wrap">
          <Text className="text-sm font-semibold text-foreground shrink">
            {t('common.appName')}
          </Text>
          <LanguageSwitcher />
        </View>

        <Card>
          <Text className="text-2xl font-bold text-foreground">{title}</Text>
          <Text className="text-sm text-muted mt-1 mb-5">{subtitle}</Text>
          {children}
        </Card>

        {belowCard}
      </Screen>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background relative"
      contentContainerClassName="min-h-screen justify-center p-4 sm:p-6 bg-background relative overflow-hidden"
    >
      {/* Large Aesthetic Geometric Background Circles */}
      <View
        aria-hidden
        className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#65CFC6]/35"
      />
      <View
        aria-hidden
        className="pointer-events-none absolute -top-16 right-[8%] h-64 w-64 rounded-full bg-[#F1D995]/55"
      />
      <View
        aria-hidden
        className="pointer-events-none absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-[#A9B6E8]/40"
      />
      <View
        aria-hidden
        className="pointer-events-none absolute -bottom-16 left-[18%] h-52 w-52 rounded-full bg-[#C9DECE]/70"
      />

      <View className="relative z-10 mx-auto w-full max-w-4xl flex-col lg:flex-row rounded-[24px] border-2 border-border-subtle bg-surface overflow-hidden shadow-lg">
        {/* Left Illustrated Pastel Brand Panel — matches Admin & Authority Login */}
        <View className="lg:w-[42%] bg-[#286D67] p-7 sm:p-8 justify-between overflow-hidden relative">
          <View className="space-y-5">
            <View className="flex-row items-center gap-3">
              {!logoImgFailed ? (
                createElement('img', {
                  src: '/brand/chaukas-icon.png',
                  alt: '',
                  'aria-hidden': 'true',
                  onError: () => setLogoImgFailed(true),
                  style: { width: 36, height: 36, objectFit: 'contain' },
                })
              ) : (
                <View className="h-9 w-9 rounded-xl bg-[#FFFDF8]/20 border border-[#65CFC6]/40 items-center justify-center">
                  <Text className="text-[#FFFDF8] font-bold text-sm">CC</Text>
                </View>
              )}
              <View>
                <Text
                  className="text-base font-bold text-[#FFFDF8]"
                  style={{ fontFamily: "'Fraunces', serif" }}
                >
                  {t('common.appName')}
                </Text>
                <Text className="text-xs text-[#C9DECE]">{t('home.portalTitle')}</Text>
              </View>
            </View>

            {!heroImgFailed ? (
              <View className="rounded-2xl bg-[#FFFDF8]/15 border border-[#65CFC6]/30 p-3 items-center justify-center">
                {createElement('img', {
                  src: '/illustrations/community-cityscape.png',
                  alt: '',
                  'aria-hidden': 'true',
                  onError: () => setHeroImgFailed(true),
                  style: { width: '100%', maxHeight: 155, objectFit: 'contain' },
                })}
              </View>
            ) : null}

            <View>
              <Text
                className="text-xl font-bold text-[#FFFDF8]"
                style={{ fontFamily: "'Fraunces', serif" }}
              >
                {t('auth.citizenHeroTitle')}
              </Text>
              <Text className="mt-2 text-xs leading-5 text-[#DCEFE4]">
                {t('auth.citizenHeroBody')}
              </Text>
            </View>
          </View>

          <View className="mt-6 pt-4 border-t border-[#65CFC6]/25">
            <Text className="text-xs text-[#F1D995] font-medium">
              ✓ {t('auth.securityNotice')}
            </Text>
          </View>
        </View>

        {/* Right Form Panel */}
        <View className="lg:w-[58%] p-6 sm:p-9 justify-between bg-surface">
          <View>
            <View className="flex-row flex-wrap items-center justify-between gap-2 mb-7">
              <View className="flex-row items-center gap-2.5 flex-wrap">
                <Pressable
                  accessibilityRole="link"
                  onPress={() => openPortalExternalPath('/')}
                  className="min-h-[36px] justify-center"
                >
                  <Text className="text-xs font-semibold text-muted underline">
                    ← {t('common.publicSite')}
                  </Text>
                </Pressable>
                <Text className="text-xs text-border">|</Text>
                <Text className="text-xs font-semibold text-subtle">{t('home.portalTitle')}</Text>
              </View>
              <LanguageSwitcher />
            </View>

            {isSupabaseConfigured === false ? (
              <Banner variant="warning" message={t('auth.missingConfigWarning')} className="mb-4" />
            ) : null}

            <Text
              className="text-2xl font-bold text-foreground"
              style={{ fontFamily: "'Fraunces', serif" }}
            >
              {title}
            </Text>
            <Text className="text-sm text-muted mt-1 mb-5">{subtitle}</Text>

            {children}

            {belowCard}
          </View>

          <View className="mt-6 pt-4 border-t border-surface-subtle flex-row items-center justify-between gap-4 flex-wrap">
            <Pressable
              accessibilityRole="link"
              onPress={() => openPortalExternalPath('/authority/login')}
              className="min-h-[32px] justify-center"
            >
              <Text className="text-xs font-semibold text-muted underline">
                {t('common.authorityPortal')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              onPress={() => openPortalExternalPath('/admin/login')}
              className="min-h-[32px] justify-center"
            >
              <Text className="text-xs font-semibold text-muted underline">
                {t('common.adminPortal')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
