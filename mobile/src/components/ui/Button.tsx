import { ActivityIndicator, Platform, Pressable, Text } from 'react-native';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  className?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, { container: string; text: string; spinner: string }> = {
  primary: {
    container: 'bg-primary border border-primary',
    text: 'text-primary-foreground',
    spinner: '#FFFDF8',
  },
  secondary: {
    container: 'bg-surface border border-border',
    text: 'text-foreground',
    spinner: '#303D3A',
  },
  danger: {
    container: 'bg-danger-bg border border-danger-border',
    text: 'text-danger',
    spinner: '#963626',
  },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
  testID,
  className = '',
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const styles = VARIANT_CLASSES[variant];

  const webComicClass = Platform.OS === 'web' && !isDisabled ? 'cs-comic-btn' : '';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={`min-h-[44px] rounded-2xl px-4 py-3 flex-row items-center justify-center ${
        styles.container
      } ${webComicClass} ${isDisabled ? 'opacity-60' : 'active:opacity-85'} ${className}`}
    >
      {loading ? (
        <ActivityIndicator color={styles.spinner} />
      ) : (
        <Text className={`text-base font-semibold text-center ${styles.text}`}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
