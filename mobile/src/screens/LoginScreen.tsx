import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/authErrors';
import { PortalAuthCard } from '../components/PortalAuthCard';
import { Banner, Button, TextField } from '../components/ui';
import type { AuthStackParamList } from '../../App';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { signIn, authErrorKey, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  const emailError =
    validationErrorKey === 'auth.emailRequired' || validationErrorKey === 'auth.emailInvalid'
      ? t(validationErrorKey)
      : null;
  const passwordError =
    validationErrorKey === 'auth.passwordRequired' ? t(validationErrorKey) : null;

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
      {authErrorKey ? (
        <Banner variant="error" message={t(authErrorKey)} className="mb-4" />
      ) : null}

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
        secureTextEntry
        autoComplete="password"
        error={passwordError}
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
    </PortalAuthCard>
  );
}
