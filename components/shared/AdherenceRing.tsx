import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { clamp } from '../../utils/mathUtils';

interface AdherenceRingProps {
  score: number; // 0..100
  size?: number;
  strokeWidth?: number;
  label?: string;
}

/**
 * Smooth SVG ring visualizing Salary Rule Adherence or Target Goal Completion.
 */
export const AdherenceRing: React.FC<AdherenceRingProps> = ({
  score,
  size = 92,
  strokeWidth = 9,
  label = 'Adherence',
}) => {
  const { colors } = useTheme();
  const safeScore = Math.round(clamp(score || 0, 0, 100));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference - (safeScore / 100) * circumference;

  const ringColor =
    safeScore >= 85
      ? colors.success[500]
      : safeScore >= 65
        ? colors.warning[500]
        : colors.danger[500];

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.gray[200]}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          fill="none"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View style={styles.centerContent}>
        <Text style={[styles.scoreText, { color: colors.gray[900] }]}>{safeScore}</Text>
        <Text style={[styles.labelText, { color: colors.gray[500] }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
  },
  labelText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },
});
