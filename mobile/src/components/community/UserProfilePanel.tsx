import { Pressable, Text, View } from 'react-native';

interface UserProfilePanelProps {
  displayName: string;
  handle: string;
  roleLabel: string;
  onPressProfile?: () => void;
}

export function getUserInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'C';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function UserProfilePanel({
  displayName,
  handle,
  roleLabel,
  onPressProfile,
}: UserProfilePanelProps) {
  const initials = getUserInitials(displayName);

  const inner = (
    <View className="rounded-xl bg-surface-subtle/80 border border-border-subtle p-3.5 flex-row items-center gap-3">
      <View className="h-11 w-11 rounded-full bg-olive-soft border border-olive-border items-center justify-center shrink-0">
        <Text className="text-sm font-bold text-olive">{initials}</Text>
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
          {displayName}
        </Text>
        <Text className="text-xs text-subtle mt-0.5" numberOfLines={1}>
          @{handle}
        </Text>
        <View className="mt-1.5 self-start rounded-full bg-surface px-2 py-0.5 border border-border-subtle">
          <Text className="text-[10px] font-semibold text-primary">{roleLabel}</Text>
        </View>
      </View>
    </View>
  );

  if (!onPressProfile) return inner;

  return (
    <Pressable
      onPress={onPressProfile}
      accessibilityRole="button"
      accessibilityLabel={displayName}
      className="active:opacity-85"
    >
      {inner}
    </Pressable>
  );
}
