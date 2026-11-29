import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  const surfaceClass = Platform.OS === 'web' ? 'cs-glass-card' : 'bg-surface';
  return (
    <View
      className={`${surfaceClass} border border-border-subtle rounded-3xl p-5 ${className}`}
    >
      {children}
    </View>
  );
}
