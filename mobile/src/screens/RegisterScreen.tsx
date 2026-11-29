import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/authErrors';
import { PortalAuthCard } from '../components/PortalAuthCard';
import { Banner, Button, TextField } from '../components/ui';
import type { AuthStackParamList } from '../../App';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export function RegisterScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { signUp, authErrorKey, clearAuthError } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrorKey, setValidationErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleRegister() {
    clearAuthError();
    setValidationErrorKey(null);

    if (!fullName.trim()) {
      setValidationErrorKey('auth.fullNameRequired');
      return;
    }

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
      const language = i18n.language === 'hi' ? 'hi' : 'en';
      await signUp({ fullName, email, password, phone, language });
    } finally {
      setSubmitting(false);
    }
  }

  const fullNameError =
    validationErrorKey === 'auth.fullNameRequired' ? t(validationErrorKey) : null;
  const emailError =
    validationErrorKey === 'auth.emailRequired' || validationErrorKey === 'auth.emailInvalid'
      ? t(validationErrorKey)
      : null;
  const passwordError =
    validationErrorKey === 'auth.passwordRequired' ? t(validationErrorKey) : null;

  return (
    <PortalAuthCard
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      belowCard={
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearAuthError();
            navigation.navigate('Login');
          }}
          className="min-h-[44px] mt-4 items-center justify-center px-3"
        >
          <Text className="text-sm font-medium text-foreground text-center">
            {t('auth.haveAccount')}
          </Text>
        </Pressable>
      }
    >
      {authErrorKey ? (
        <Banner variant="error" message={t(authErrorKey)} className="mb-4" />
      ) : null}

      <TextField
        label={t('auth.fullName')}
        value={fullName}
        onChangeText={setFullName}
        placeholder={t('auth.fullNamePlaceholder')}
        autoComplete="name"
        error={fullNameError}
      />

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
        label={t('auth.phoneOptional')}
        value={phone}
        onChangeText={setPhone}
        placeholder={t('auth.phonePlaceholder')}
        keyboardType="phone-pad"
        autoComplete="tel"
      />

      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.passwordPlaceholder')}
        secureTextEntry
        autoComplete="new-password"
        error={passwordError}
      />

      <Button
        label={t('auth.register')}
        onPress={() => void handleRegister()}
        loading={submitting}
        className="mt-2"
      />
    </PortalAuthCard>
  );
}
