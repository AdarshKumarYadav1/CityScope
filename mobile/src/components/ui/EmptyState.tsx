import { Text, View } from 'react-native';
import { Card } from './Card';

interface EmptyStateProps {
  message: string;
}

export function EmptyState({ message }: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center p-6 bg-background">
      <Card className="w-full">
        <Text className="text-sm text-muted text-center">{message}</Text>
      </Card>
    </View>
  );
}
