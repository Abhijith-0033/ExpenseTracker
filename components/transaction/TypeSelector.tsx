import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface TypeSelectorProps {
  activeType: TransactionType;
  onTypeChange: (type: TransactionType) => void;
  typeColor: string;
}

const TYPES: { type: TransactionType; label: string; emoji: string }[] = [
  { type: 'expense', label: 'Expense', emoji: '💸' },
  { type: 'income', label: 'Income', emoji: '💰' },
  { type: 'transfer', label: 'Transfer', emoji: '↔' },
];

const CONTAINER_PADDING = 3;

export const TypeSelector: React.FC<TypeSelectorProps> = ({
  activeType,
  onTypeChange,
  typeColor,
}) => {
  const { colors, isDark } = useTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const activeIndex = Math.max(
    0,
    TYPES.findIndex((t) => t.type === activeType)
  );

  const tabWidth = containerWidth > 0 ? (containerWidth - CONTAINER_PADDING * 2) / TYPES.length : 0;
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (tabWidth > 0) {
      translateX.value = withSpring(activeIndex * tabWidth, {
        damping: 22,
        stiffness: 260,
        mass: 0.7,
      });
    }
  }, [activeIndex, tabWidth, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== containerWidth) {
      setContainerWidth(w);
      const initialTabWidth = (w - CONTAINER_PADDING * 2) / TYPES.length;
      translateX.value = activeIndex * initialTabWidth;
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.container,
        { backgroundColor: isDark ? colors.gray[100] : 'rgba(0, 0, 0, 0.05)' },
      ]}
    >
      {/* Smooth UI-thread sliding active indicator */}
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activeIndicator,
            {
              width: tabWidth,
              backgroundColor: typeColor,
            },
            indicatorStyle,
          ]}
        />
      )}

      {TYPES.map((t) => {
        const isActive = t.type === activeType;
        return (
          <Pressable
            key={t.type}
            onPress={() => onTypeChange(t.type)}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.pill,
              pressed && !isActive && styles.pressed,
            ]}
          >
            <Text style={styles.emoji}>{t.emoji}</Text>
            <Text
              style={[
                styles.label,
                isActive ? styles.activeLabel : { color: colors.gray[500] },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: CONTAINER_PADDING,
    alignSelf: 'center',
    width: '88%',
    marginVertical: 8,
    position: 'relative',
  },
  activeIndicator: {
    position: 'absolute',
    top: CONTAINER_PADDING,
    left: CONTAINER_PADDING,
    height: 40,
    borderRadius: 12,
  },
  pill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    zIndex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  emoji: {
    fontSize: 14,
  },
  label: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
  activeLabel: {
    color: '#FFFFFF',
  },
});
