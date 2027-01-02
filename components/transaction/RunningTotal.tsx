import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { formatCurrency } from '../../utils/currency';
import { getTodayExpenseTotal, getMonthIncomeTotal } from '../../services/smartSuggestionQueries';

export interface RunningTotalProps {
  type: 'expense' | 'income' | 'transfer';
  accountBalance?: number;
}

export const RunningTotal: React.FC<RunningTotalProps> = ({
  type,
  accountBalance,
}) => {
  const { colors } = useTheme();
  const { dataVersion } = useApp();
  const [total, setTotal] = useState<number | null>(null);

  const loadTotal = useCallback(async () => {
    try {
      if (type === 'expense') {
        const val = await getTodayExpenseTotal();
        setTotal(val);
      } else if (type === 'income') {
        const val = await getMonthIncomeTotal();
        setTotal(val);
      }
    } catch (_e) {}
  }, [type]);

  useEffect(() => {
    loadTotal();
  }, [loadTotal, dataVersion]);

  useFocusEffect(
    useCallback(() => {
      loadTotal();
    }, [loadTotal])
  );

  let subtitle = '';
  if (type === 'expense' && total !== null) {
    subtitle = `Today's total spend: ${formatCurrency(total)}`;
  } else if (type === 'income' && total !== null) {
    subtitle = `This month's total income: ${formatCurrency(total)}`;
  } else if (type === 'transfer' && accountBalance !== undefined) {
    subtitle = `Available balance: ${formatCurrency(accountBalance)}`;
  }

  if (!subtitle) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.text, { color: colors.gray[500] }]}>{subtitle}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  text: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
});
