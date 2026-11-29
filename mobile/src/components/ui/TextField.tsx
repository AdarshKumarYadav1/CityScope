import type { ReactNode } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

interface TextFieldProps extends Omit<TextInputProps, 'className'> {
  label: string;
  helperText?: string;
  error?: string | null;
  rightAccessory?: ReactNode;
  testID?: string;
}

export function TextField({
  label,
  helperText,
  error,
  multiline = false,
  rightAccessory,
  testID,
  ...inputProps
}: TextFieldProps) {
  const hasError = Boolean(error);

  return (
    <View className="mb-3.5">
      <Text className="text-sm font-semibold text-foreground mb-1.5">{label}</Text>
      <View
        className={`w-full flex-row items-center bg-surface-subtle/40 border rounded-md ${
          hasError ? 'border-danger' : 'border-border'
        }`}
      >
        <TextInput
          {...inputProps}
          multiline={multiline}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error ?? helperText}
          placeholderTextColor="#6E7D78"
          textAlignVertical={multiline ? 'top' : 'center'}
          className={`flex-1 px-3 py-2.5 text-base text-foreground ${
            multiline ? 'min-h-[88px]' : 'min-h-[44px]'
          }`}
        />
        {rightAccessory ? <View className="pr-2.5">{rightAccessory}</View> : null}
      </View>
      {hasError ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="text-xs text-danger mt-1"
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text className="text-xs text-muted mt-1">{helperText}</Text>
      ) : null}
    </View>
  );
}
