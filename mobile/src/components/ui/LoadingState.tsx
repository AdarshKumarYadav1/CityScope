import { ActivityIndicator, Text, View } from 'react-native';

interface LoadingStateProps {
  message: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <View className="flex-1 items-center justify-center p-6 gap-3 bg-background">
      <ActivityIndicator size="large" color="#0f172a" />
      <Text className="text-sm text-muted text-center">{message}</Text>
    </View>
  );
}
