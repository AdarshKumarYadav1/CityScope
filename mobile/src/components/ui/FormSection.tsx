import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function FormSection({
  title,
  description,
  children,
  className = '',
}: FormSectionProps) {
  return (
    <View className={`mb-4 ${className}`}>
      <Text className="text-sm font-semibold text-foreground mb-1">{title}</Text>
      {description ? (
        <Text className="text-xs text-muted mb-2">{description}</Text>
      ) : null}
      {children}
    </View>
  );
}
