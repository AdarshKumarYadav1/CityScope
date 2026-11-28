import type { ReactNode } from 'react';
import { View } from 'react-native';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <View className={`bg-surface border border-border-subtle rounded-lg p-5 ${className}`}>
      {children}
    </View>
  );
}
