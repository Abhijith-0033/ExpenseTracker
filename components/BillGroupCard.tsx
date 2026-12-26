import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Users, Receipt } from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { BillGroup } from '../services/billSplitter';
import { formatPaise } from '../services/billSplitterEngine';
import { format } from 'date-fns';

interface BillGroupCardProps {
  group: BillGroup & {
    member_count: number;
    expense_count: number;
    total_expenses: number;
    my_net_paise?: number;
  };
  onPress: () => void;
}

export const BillGroupCard: React.FC<BillGroupCardProps> = ({ group, onPress }) => {
  const { colors, isDark } = useTheme();
  const hasNet = group.my_net_paise !== undefined;
  const isPositive = (group.my_net_paise || 0) > 50;
  const isNegative = (group.my_net_paise || 0) < -50;

  return (
    <TouchableOpacity style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200] }]} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
          <Text style={styles.emojiText}>{group.emoji || '🧾'}</Text>
        </View>

        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.gray[900] }]} numberOfLines={1}>
            {group.name}
          </Text>
          {group.description ? (
            <Text style={[styles.description, { color: colors.gray[500] }]} numberOfLines={1}>
              {group.description}
            </Text>
          ) : null}
        </View>

        <View style={[styles.dateContainer, { backgroundColor: colors.gray[50] }]}>
          <Text style={[styles.dateText, { color: colors.gray[600] }]}>
            {format(new Date(group.last_updated), 'MMM d')}
          </Text>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Users size={13} color={colors.gray[500]} />
          <Text style={[styles.statText, { color: colors.gray[500] }]}>{group.member_count} Members</Text>
        </View>

        <View style={styles.statItem}>
          <Receipt size={13} color={colors.gray[500]} />
          <Text style={[styles.statText, { color: colors.gray[500] }]}>{group.expense_count} Expenses</Text>
        </View>

        <View style={[styles.statItem, { flex: 1, justifyContent: 'flex-end' }]}>
          {hasNet && (isPositive || isNegative) ? (
            <View
              style={[
                styles.balancePill,
                isPositive
                  ? { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }
                  : { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] },
              ]}
            >
              <Text
                style={[
                  styles.balancePillText,
                  isPositive ? { color: colors.success[700] } : { color: colors.danger[700] },
                ]}
              >
                {isPositive
                  ? `you get ${formatPaise(group.my_net_paise || 0)}`
                  : `you owe ${formatPaise(Math.abs(group.my_net_paise || 0))}`}
              </Text>
            </View>
          ) : (
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.gray[400] }]}>Total: </Text>
              <Text style={[styles.totalValue, { color: colors.gray[900] }]}>
                ₹{group.total_expenses.toLocaleString('en-IN')}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
    ...Layout.shadows.sm,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Layout.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  emojiText: {
    fontSize: 22,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    marginBottom: 2,
  },
  description: {
    fontSize: Typography.size.xs,
  },
  dateContainer: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    marginBottom: Layout.spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
    gap: 4,
  },
  statText: {
    fontSize: 11,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 11,
  },
  totalValue: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  balancePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Layout.radius.full,
  },
  balancePillPositive: {
  },
  balancePillNegative: {
  },
  balancePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  balancePillTextPositive: {
  },
  balancePillTextNegative: {
  },
});
