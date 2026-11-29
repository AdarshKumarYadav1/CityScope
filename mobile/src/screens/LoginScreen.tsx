import { createElement, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/authErrors';
import { PortalAuthCard } from '../components/PortalAuthCard';
import { Banner, Button, TextField } from '../components/ui';
import type { AuthStackParamList } from '../../App';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

function PasswordEyeIcon({ visible }: { visible: boolean }) {
  if (Platform.OS === 'web') {
    // Crisp SVG eye / crossed-eye icon on web portal matching Admin & Authority login screens
    return createElement(
      'svg',
      {
        width: 18,
        height: 18,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
      visible
        ? [
            createElement('path', {
              key: 'p1',
              d: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0',
            }),
            createElement('circle', { key: 'c1', cx: 12, cy: 12, r: 3 }),
          ]
        : [
            createElement('path', {
              key: 'p1',
              d: 'M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49',
            }),
            createElement('path', {
              key: 'p2',
              d: 'M14.084 14.158a3 3 0 0 1-4.242-4.242',
            }),
            createElement('path', {
              key: 'p3',
              d: 'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143',
            }),
            createElement('path', { key: 'p4', d: 'm2 2 20 20' }),
          ]
    );
  }
  return null;
}

export function LoginScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { signIn, authErrorKey, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationErrorKey, setValidationErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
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

  async function handleDemoLogin() {
    clearAuthError();
    setValidationErrorKey(null);
    const demoEmail = process.env.EXPO_PUBLIC_DEMO_CITIZEN_EMAIL?.trim() || '';
    const demoPassword = process.env.EXPO_PUBLIC_DEMO_CITIZEN_PASSWORD || '';
    if (!demoEmail || !demoPassword) {
      setValidationErrorKey('auth.demoNotConfigured');
      return;
    }
    setEmail(demoEmail);
    setPassword(demoPassword);
    setSubmitting(true);
    try {
      await signIn(demoEmail, demoPassword);
    } finally {
      setSubmitting(false);
    }
  }

  const emailError =
    validationErrorKey === 'auth.emailRequired' || validationErrorKey === 'auth.emailInvalid'
      ? t(validationErrorKey)
      : null;
  const passwordError =
    validationErrorKey === 'auth.passwordRequired' ? t(validationErrorKey) : null;
  const topBannerKey =
    validationErrorKey === 'auth.demoNotConfigured' ? validationErrorKey : authErrorKey;

  return (
    <PortalAuthCard
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      belowCard={
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearAuthError();
            navigation.navigate('Register');
          }}
          className="min-h-[44px] mt-4 items-center justify-center px-3"
        >
          <Text className="text-sm font-medium text-foreground text-center">
            {t('auth.noAccount')}
          </Text>
        </Pressable>
      }
    >
      {topBannerKey ? <Banner variant="error" message={t(topBannerKey)} className="mb-4" /> : null}

      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        placeholder={t('auth.emailPlaceholder')}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        error={emailError}
      />

      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.passwordPlaceholder')}
        secureTextEntry={!showPassword}
        autoComplete="password"
        error={passwordError}
        rightAccessory={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showPassword ? t('auth.hidePasswordA11y') : t('auth.showPasswordA11y')
            }
            onPress={() => setShowPassword((prev) => !prev)}
            className="min-h-[36px] px-1.5 items-center justify-center"
          >
            {Platform.OS === 'web' ? (
              <View className="text-muted">
                <PasswordEyeIcon visible={showPassword} />
              </View>
            ) : (
              <Text className="text-xs font-semibold text-primary">
                {showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              </Text>
            )}
          </Pressable>
        }
      />

      <View className="items-end mb-2">
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearAuthError();
            navigation.navigate('ForgotPassword');
          }}
          className="min-h-[36px] justify-center px-1"
        >
          <Text className="text-xs font-semibold text-primary">
            {t('auth.forgotPasswordLink')}
          </Text>
        </Pressable>
      </View>

      <Button
        label={t('auth.signIn')}
        onPress={() => void handleLogin()}
        loading={submitting}
        className="mt-1"
      />

      <View className="my-3 flex-row items-center gap-2">
        <View className="flex-1 h-[1px] bg-border" />
        <Text className="text-[11px] font-semibold text-muted">{t('auth.demoDivider')}</Text>
        <View className="flex-1 h-[1px] bg-border" />
      </View>

      <Button
        variant="secondary"
        label={t('auth.demoLogin')}
        onPress={() => void handleDemoLogin()}
        disabled={submitting}
      />
    </PortalAuthCard>
  );
}
