import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { GROUP_EMOJIS } from '../../services/billSplitterEngine';
import { Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
}

/**
 * EmojiPicker
 * Visual picker for group icons with selected highlight
 */
export const EmojiPicker: React.FC<EmojiPickerProps> = ({ selected, onSelect }) => {
  const { colors, isDark } = useTheme();
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollList}
      >
        {GROUP_EMOJIS.map((emoji, index) => {
          const isSelected = selected === emoji;
          return (
            <TouchableOpacity
              key={`${emoji}-${index}`}
              style={[
                styles.emojiBtn,
                { backgroundColor: colors.gray[100] },
                isSelected && [
                  styles.emojiBtnSelected,
                  {
                    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
                    borderColor: colors.primary[600],
                  },
                ],
              ]}
              onPress={() => onSelect(emoji)}
              activeOpacity={0.7}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: Layout.spacing.sm,
  },
  scrollList: {
    paddingVertical: Layout.spacing.xs,
    paddingHorizontal: Layout.spacing.xs,
    gap: Layout.spacing.sm,
  },
  emojiBtn: {
    width: 48,
    height: 48,
    borderRadius: Layout.radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiBtnSelected: {
    transform: [{ scale: 1.05 }],
  },
  emojiText: {
    fontSize: 24,
  },
});
