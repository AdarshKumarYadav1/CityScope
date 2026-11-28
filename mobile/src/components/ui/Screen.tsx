import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  centered?: boolean;
  className?: string;
}

export function Screen({
  children,
  scroll = true,
  centered = false,
  className = '',
}: ScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {scroll ? (
          <ScrollView
            className="flex-1"
            contentContainerClassName={`flex-grow px-5 py-6 ${
              centered ? 'justify-center' : ''
            } ${className}`}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View
            className={`flex-1 px-5 py-6 ${centered ? 'justify-center' : ''} ${className}`}
          >
            {children}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
