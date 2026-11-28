import { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
}

interface OptionPickerProps<T extends string | number> {
  label?: string;
  options: Array<PickerOption<T>>;
  value: T | null;
  onChange: (value: T) => void;
  mode?: 'chips' | 'modal';
  placeholder?: string;
  closeLabel?: string;
  testID?: string;
}

export function OptionPicker<T extends string | number>({
  label,
  options,
  value,
  onChange,
  mode = 'chips',
  placeholder = 'Select',
  closeLabel = 'Close',
  testID,
}: OptionPickerProps<T>) {
  const [modalOpen, setModalOpen] = useState(false);

  if (mode === 'modal') {
    const selectedOption = options.find((opt) => opt.value === value);

    return (
      <View>
        <Pressable
          onPress={() => setModalOpen(true)}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label ?? selectedOption?.label ?? placeholder}
          className="min-h-[44px] bg-surface border border-border rounded-md px-3 py-2.5 flex-row items-center justify-between active:opacity-85"
        >
          <Text
            className={`text-base flex-1 pr-2 ${
              selectedOption ? 'text-foreground font-medium' : 'text-muted'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </Text>
          <Text className="text-sm text-muted font-semibold">▾</Text>
        </Pressable>

        <Modal
          visible={modalOpen}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setModalOpen(false)}
        >
          <SafeAreaView className="flex-1 bg-background">
            <View className="flex-row items-center justify-between px-5 py-4 bg-surface border-b border-border-subtle">
              <Text className="text-lg font-bold text-foreground flex-1 pr-3">
                {label ?? placeholder}
              </Text>
              <Pressable
                onPress={() => setModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                className="min-h-[44px] min-w-[44px] items-center justify-center px-3 rounded-md border border-border bg-surface"
              >
                <Text className="text-sm font-semibold text-foreground">{closeLabel}</Text>
              </Pressable>
            </View>

            <FlatList
              data={options}
              keyExtractor={(item) => String(item.value)}
              contentContainerClassName="p-4 gap-2"
              renderItem={({ item }) => {
                const selected = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value);
                      setModalOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    className={`min-h-[44px] px-4 py-3 rounded-md border flex-row items-center justify-between ${
                      selected
                        ? 'bg-primary border-primary'
                        : 'bg-surface border-border-subtle'
                    }`}
                  >
                    <Text
                      className={`text-base flex-1 ${
                        selected ? 'text-primary-foreground font-semibold' : 'text-foreground'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </SafeAreaView>
        </Modal>
      </View>
    );
  }

  return (
    <View className="flex-row flex-wrap gap-2" testID={testID}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected }}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-md border items-center justify-center ${
              selected ? 'bg-primary border-primary' : 'bg-surface border-border'
            }`}
          >
            <Text
              className={`text-sm font-medium ${
                selected ? 'text-primary-foreground font-semibold' : 'text-foreground'
              }`}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
