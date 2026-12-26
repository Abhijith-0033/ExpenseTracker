import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

export interface AmountShortcutsProps {
  visible: boolean;
  onSelect: (amount: string) => void;
}

const SHORTCUTS = [
  { label: '₹50', value: '50' },
  { label: '₹100', value: '100' },
  { label: '₹200', value: '200' },
  { label: '₹500', value: '500' },
  { label: '₹1k', value: '1000' },
];

export const AmountShortcuts: React.FC<AmountShortcutsProps> = ({
  visible,
  onSelect,
}) => {
  const { colors } = useTheme();
  if (!visible) return null;

  return (
    <View style={styles.container}>
      {SHORTCUTS.map((item) => (
        <Pressable
          key={item.value}
          onPress={() => onSelect(item.value)}
          style={({ pressed }) => [
            styles.chip,
            { backgroundColor: colors.gray[100], borderColor: colors.gray[200] },
            pressed && [styles.pressed, { backgroundColor: colors.gray[200] }],
          ]}
        >
          <Text style={[styles.chipText, { color: colors.gray[600] }]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  chipText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
});
