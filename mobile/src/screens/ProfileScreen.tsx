import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { CitizenShell } from '../components/CitizenShell';
import { Banner, Button, Card, FormSection, OptionPicker, TextField } from '../components/ui';
import type { AppStackParamList } from '../../App';

type Props = NativeStackScreenProps<AppStackParamList, 'Profile'>;

export function ProfileScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { profile, session, updateProfileDetails, updatePassword, signOut } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [language, setLanguage] = useState<'en' | 'hi'>(
    profile?.language === 'hi' || i18n.language === 'hi' ? 'hi' : 'en'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    key: string;
  } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    key: string;
  } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setPhone(profile.phone ?? '');
    setLanguage(profile.language === 'hi' ? 'hi' : 'en');
  }, [profile]);

  async function handleSaveProfile() {
    setProfileFeedback(null);
    if (!fullName.trim()) {
      setProfileFeedback({ type: 'error', key: 'auth.fullNameRequired' });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateProfileDetails({ fullName, phone, language });
      if (res.ok) {
        setProfileFeedback({ type: 'success', key: 'profile.saveSuccess' });
      } else {
        setProfileFeedback({ type: 'error', key: res.errorKey ?? 'auth.unknownError' });
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword() {
    setPasswordFeedback(null);
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', key: 'auth.passwordTooShort' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', key: 'auth.passwordMismatch' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.ok) {
        setPasswordFeedback({ type: 'success', key: 'auth.passwordUpdated' });
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordFeedback({ type: 'error', key: res.errorKey ?? 'auth.unknownError' });
      }
    } finally {
      setSavingPassword(false);
    }
  }

  const roleLabel =
    profile?.role === 'admin'
      ? t('common.admin')
      : profile?.role === 'authority'
      ? t('common.authority')
      : t('common.citizen');

  return (
    <CitizenShell
      activeRoute="Profile"
      onNavigate={(route) => navigation.navigate(route)}
      title={t('profile.screenTitle')}
    >
      <View className="mb-5">
        <Text className="text-2xl font-bold text-foreground">{t('profile.screenTitle')}</Text>
        <Text className="text-sm text-muted mt-1">{t('profile.subtitle')}</Text>
      </View>

      <View className="gap-5">
        <Card>
          <Text className="text-lg font-bold text-foreground mb-3">
            {t('profile.accountInfoTitle')}
          </Text>

          {profileFeedback ? (
            <Banner
              variant={profileFeedback.type}
              message={t(profileFeedback.key)}
              className="mb-4"
            />
          ) : null}

          <View className="rounded-md border border-border-subtle bg-background px-3.5 py-2.5 mb-3.5">
            <Text className="text-xs text-muted">{t('profile.emailLabel')}</Text>
            <Text className="text-sm font-semibold text-foreground mt-0.5">
              {session?.user.email ?? '—'}
            </Text>
          </View>

          <View className="rounded-md border border-border-subtle bg-background px-3.5 py-2.5 mb-4">
            <Text className="text-xs text-muted">{t('profile.roleLabel')}</Text>
            <Text className="text-sm font-semibold text-foreground mt-0.5">{roleLabel}</Text>
          </View>

          <TextField
            label={t('auth.fullName')}
            value={fullName}
            onChangeText={setFullName}
            placeholder={t('auth.fullNamePlaceholder')}
          />

          <TextField
            label={t('profile.phoneLabel')}
            value={phone}
            onChangeText={setPhone}
            placeholder={t('auth.phonePlaceholder')}
            keyboardType="phone-pad"
          />

          <FormSection title={t('profile.languageLabel')}>
            <OptionPicker
              mode="chips"
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'en' as const, label: t('common.english') },
                { value: 'hi' as const, label: t('common.hindi') },
              ]}
            />
          </FormSection>

          <Button
            label={savingProfile ? t('common.saving') : t('common.save')}
            onPress={() => void handleSaveProfile()}
            loading={savingProfile}
          />
        </Card>

        <Card>
          <Text className="text-lg font-bold text-foreground">{t('profile.securityTitle')}</Text>
          <Text className="text-xs text-muted mt-1 mb-4">{t('profile.securityHint')}</Text>

          {passwordFeedback ? (
            <Banner
              variant={passwordFeedback.type}
              message={t(passwordFeedback.key)}
              className="mb-4"
            />
          ) : null}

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
            label={savingPassword ? t('auth.updatingPassword') : t('auth.updatePassword')}
            variant="secondary"
            onPress={() => void handleChangePassword()}
            loading={savingPassword}
          />
        </Card>

        <Button
          label={t('common.logout')}
          variant="danger"
          onPress={() => void signOut()}
          className="mb-6"
        />
      </View>
    </CitizenShell>
  );
}
