import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';

interface CashFlowWaterfallProps {
  startBalance: number;
  income: number;
  expense: number;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BAR_WIDTH = 48;
const CHART_HEIGHT = 180;

export function CashFlowWaterfall({ startBalance, income, expense }: CashFlowWaterfallProps) {
  const { colors } = useTheme();
  const endBalance = startBalance + income - expense;
  const maxVal = Math.max(startBalance + income, expense, Math.abs(endBalance), 1);

  const bars = [
    { label: 'Start', value: startBalance, color: colors.primary[500], type: 'base' as const },
    { label: '+Income', value: income, color: colors.success[500], type: 'add' as const },
    { label: '-Expense', value: expense, color: colors.danger[500], type: 'sub' as const },
    { label: 'End', value: endBalance, color: endBalance >= 0 ? colors.success[600] : colors.danger[600], type: 'result' as const },
  ];

  const anims = useRef(bars.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    bars.forEach((_, i) => {
      Animated.timing(anims[i], {
        toValue: 1,
        duration: 500,
        delay: i * 120,
        useNativeDriver: false,
      }).start();
    });
  }, [startBalance, income, expense]);

  return (
    <View style={styles.container}>
      <View style={[styles.chart, { height: CHART_HEIGHT }]}>
        {bars.map((bar, i) => {
          const barH = anims[i].interpolate({
            inputRange: [0, 1],
            outputRange: [0, (Math.abs(bar.value) / maxVal) * (CHART_HEIGHT - 30)],
          });
          return (
            <View key={bar.label} style={styles.barContainer}>
              <Animated.View
                style={[
                  styles.bar,
                  { backgroundColor: bar.color, height: barH, width: BAR_WIDTH, borderRadius: 8 },
                ]}
              />
              <Text style={[styles.barLabel, { color: colors.gray[600] }]}>{bar.label}</Text>
              <Text style={[styles.barValue, { color: bar.color }]} numberOfLines={1}>
                {formatCurrency(Math.round(Math.abs(bar.value)))}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%' },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  barContainer: {
    alignItems: 'center',
    width: BAR_WIDTH + 10,
  },
  bar: {
    borderRadius: 8,
  },
  barLabel: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    marginTop: 4,
    textAlign: 'center',
  },
  barValue: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    textAlign: 'center',
    marginTop: 2,
  },
});
