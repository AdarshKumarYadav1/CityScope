import { Text, View } from 'react-native';

type BannerVariant = 'error' | 'info' | 'warning' | 'success';

interface BannerProps {
  message: string;
  variant?: BannerVariant;
  className?: string;
}

const BANNER_STYLES: Record<BannerVariant, { box: string; text: string }> = {
  error: {
    box: 'bg-danger-bg border-danger-border',
    text: 'text-danger',
  },
  warning: {
    box: 'bg-warning-bg border-warning-border',
    text: 'text-warning',
  },
  info: {
    box: 'bg-info-bg border-info-border',
    text: 'text-info',
  },
  success: {
    box: 'bg-success-bg border-success-border',
    text: 'text-success',
  },
};

export function Banner({ message, variant = 'info', className = '' }: BannerProps) {
  const styles = BANNER_STYLES[variant];
  const isAlert = variant === 'error' || variant === 'warning';

  return (
    <View
      accessibilityRole={isAlert ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      className={`border rounded-md px-3.5 py-2.5 ${styles.box} ${className}`}
    >
      <Text className={`text-sm font-medium ${styles.text}`}>{message}</Text>
    </View>
  );
}
