import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/authErrors';
import { PortalAuthCard } from '../components/PortalAuthCard';
import { Banner, Button, TextField } from '../components/ui';
import type { AuthStackParamList } from '../../App';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const {
    session,
    passwordRecoveryMode,
    sendPasswordReset,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);

  const isSettingNewPassword = passwordRecoveryMode && Boolean(session);

  async function handleRequestReset() {
    setErrorKey(null);
    setSuccessKey(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorKey(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await sendPasswordReset(email);
      if (res.ok) {
        setSuccessKey('auth.resetEmailSent');
      } else {
        setErrorKey(res.errorKey ?? 'auth.unknownError');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdatePassword() {
    setErrorKey(null);
    setSuccessKey(null);
    if (newPassword.length < 6) {
      setErrorKey('auth.passwordTooShort');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorKey('auth.passwordMismatch');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.ok) {
        setSuccessKey('auth.passwordUpdated');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setErrorKey(res.errorKey ?? 'auth.unknownError');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PortalAuthCard
      title={isSettingNewPassword ? t('auth.newPasswordTitle') : t('auth.forgotPasswordTitle')}
      subtitle={
        isSettingNewPassword ? t('auth.newPasswordSubtitle') : t('auth.forgotPasswordSubtitle')
      }
      belowCard={
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearPasswordRecovery();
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
      {errorKey ? <Banner variant="error" message={t(errorKey)} className="mb-4" /> : null}
      {successKey ? <Banner variant="success" message={t(successKey)} className="mb-4" /> : null}

      {isSettingNewPassword ? (
        <>
          <TextField
            label={t('auth.newPassword')}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder={t('auth.passwordPlaceholder')}
            secureTextEntry
          />
          <TextField
            label={t('auth.confirmPassword')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder={t('auth.passwordPlaceholder')}
            secureTextEntry
          />
          <Button
            label={submitting ? t('auth.updatingPassword') : t('auth.updatePassword')}
            onPress={() => void handleUpdatePassword()}
            loading={submitting}
            className="mt-2"
          />
        </>
      ) : (
        <>
          <TextField
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <Button
            label={submitting ? t('auth.sendingResetLink') : t('auth.sendResetLink')}
            onPress={() => void handleRequestReset()}
            loading={submitting}
            className="mt-2"
          />
        </>
      )}
    </PortalAuthCard>
  );
}
