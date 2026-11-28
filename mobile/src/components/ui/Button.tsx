import { ActivityIndicator, Pressable, Text } from 'react-native';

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
    spinner: '#ffffff',
  },
  secondary: {
    container: 'bg-surface border border-border',
    text: 'text-foreground',
    spinner: '#0f172a',
  },
  danger: {
    container: 'bg-danger-bg border border-danger-border',
    text: 'text-danger',
    spinner: '#b91c1c',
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

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={`min-h-[44px] rounded-md px-4 py-3 flex-row items-center justify-center ${
        styles.container
      } ${isDisabled ? 'opacity-60' : 'active:opacity-85'} ${className}`}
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
