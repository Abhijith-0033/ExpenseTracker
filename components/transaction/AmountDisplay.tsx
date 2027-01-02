import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withSpring,
} from 'react-native-reanimated';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

export interface AmountDisplayProps {
  display: string;
  typeColor: string;
  expressionText?: string;
  hasError?: boolean;
  errorMessage?: string;
}

export const AmountDisplay: React.FC<AmountDisplayProps> = ({
  display,
  typeColor,
  expressionText,
  hasError = false,
  errorMessage,
}) => {
  const { colors } = useTheme();
  const cursorOpacity = useSharedValue(1);
  const amountScale = useSharedValue(1);
  const prevDisplayRef = useRef(display);

  // Smooth 60fps UI-thread blinking cursor
  useEffect(() => {
    cursorOpacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 480 }),
        withTiming(1, { duration: 480 })
      ),
      -1,
      false
    );
  }, [cursorOpacity]);

  // Subtle spring pop when amount changes
  useEffect(() => {
    if (prevDisplayRef.current !== display) {
      prevDisplayRef.current = display;
      amountScale.value = withSequence(
        withTiming(1.04, { duration: 60 }),
        withSpring(1, { damping: 16, stiffness: 320, mass: 0.5 })
      );
    }
  }, [display, amountScale]);

  const cursorStyle = useAnimatedStyle(() => ({
    opacity: cursorOpacity.value,
  }));

  const amountPopStyle = useAnimatedStyle(() => ({
    transform: [{ scale: amountScale.value }],
  }));

  const isZero = display === '0' || !display;

  let amountColor = typeColor;
  if (hasError) {
    amountColor = colors.danger[600];
  } else if (isZero) {
    amountColor = colors.gray[300];
  }

  return (
    <View style={styles.container}>
      {/* Live Expression Preview (e.g., "= ₹150") */}
      {!!expressionText && (
        <Text style={[styles.expressionText, { color: colors.gray[400] }]} numberOfLines={1}>
          {expressionText}
        </Text>
      )}

      {/* Hero Amount Row */}
      <Animated.View style={[styles.amountRow, amountPopStyle]}>
        <Text style={[styles.currencySymbol, { color: colors.gray[400] }]}>₹</Text>
        <Text
          style={[styles.amountText, { color: amountColor }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.4}
        >
          {display || '0'}
        </Text>

        {/* Blinking Cursor */}
        <Animated.View
          style={[
            styles.cursor,
            { backgroundColor: typeColor },
            cursorStyle,
          ]}
        />
      </Animated.View>

      {/* Error Message */}
      {hasError && !!errorMessage && (
        <Text style={[styles.errorText, { color: colors.danger[600] }]}>{errorMessage}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    minHeight: 90,
  },
  expressionText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    marginBottom: 4,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  currencySymbol: {
    fontSize: 28,
    fontFamily: Typography.family.regular,
    marginRight: 4,
    marginBottom: 8,
  },
  amountText: {
    fontSize: 52,
    fontFamily: Typography.family.bold,
    letterSpacing: -1,
  },
  cursor: {
    width: 3,
    height: 44,
    borderRadius: 1.5,
    marginLeft: 4,
    marginBottom: 8,
  },
  errorText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    marginTop: 8,
  },
});
