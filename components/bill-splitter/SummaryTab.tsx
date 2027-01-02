import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Share2, FileText, TrendingUp, Users, Receipt } from 'lucide-react-native';
import { BillGroup, BillGroupMember, BillExpenseDetails } from '../../services/billSplitter';
import { BalancePaise, formatPaise, EXPENSE_CATEGORIES, toPaise } from '../../services/billSplitterEngine';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface SummaryTabProps {
  group: BillGroup;
  members: BillGroupMember[];
  expenses: BillExpenseDetails[];
  balances: BalancePaise[];
  onShareWhatsApp: () => void;
  onExportPdf?: () => void;
}

/**
 * SummaryTab
 * Displays high-level analytics: total spend, per-person average,
 * paid vs fair share comparative progress bars, category breakdown bars,
 * and direct WhatsApp / PDF sharing buttons.
 */
export const SummaryTab: React.FC<SummaryTabProps> = ({
  group,
  members,
  expenses,
  balances,
  onShareWhatsApp,
  onExportPdf,
}) => {
  const { colors, isDark } = useTheme();
  // Total spend in paise
  const totalSpentPaise = useMemo(() => {
    return expenses.reduce((sum, e) => sum + toPaise(e.amount), 0);
  }, [expenses]);

  const avgPerPersonPaise = useMemo(() => {
    if (members.length === 0) return 0;
    return Math.round(totalSpentPaise / members.length);
  }, [totalSpentPaise, members.length]);

  // Max paid by any single member for normalizing progress bar
  const maxPaidPaise = useMemo(() => {
    let max = 0;
    balances.forEach(b => {
      if (b.paidPaise > max) max = b.paidPaise;
    });
    return max > 0 ? max : 1;
  }, [balances]);

  // Category breakdown
  const categoryStats = useMemo(() => {
    const stats: Record<string, number> = {};
    expenses.forEach(e => {
      const cat = e.category || 'other';
      stats[cat] = (stats[cat] || 0) + toPaise(e.amount);
    });

    return EXPENSE_CATEGORIES.map(cat => ({
      ...cat,
      amountPaise: stats[cat.id] || 0,
      percentage: totalSpentPaise > 0 ? ((stats[cat.id] || 0) / totalSpentPaise) * 100 : 0,
    }))
      .filter(c => c.amountPaise > 0)
      .sort((a, b) => b.amountPaise - a.amountPaise);
  }, [expenses, totalSpentPaise]);

  return (
    <View style={styles.container}>
      {/* 1. Hero Summary Card */}
      <View style={[styles.heroCard, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
        <Text style={styles.heroEmoji}>{group.emoji || '🧾'}</Text>
        <Text style={[styles.heroGroupName, { color: colors.gray[700] }]}>{group.name}</Text>
        <Text style={[styles.heroTotal, { color: colors.gray[900] }]}>{formatPaise(totalSpentPaise)}</Text>
        <Text style={[styles.heroSubLabel, { color: colors.gray[500] }]}>Total Group Spend</Text>

        <View style={[styles.heroDivider, { backgroundColor: colors.gray[100] }]} />

        <View style={styles.heroStatsRow}>
          <View style={styles.heroStatItem}>
            <View style={[styles.heroStatIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
              <Receipt size={14} color={colors.primary[600]} />
            </View>
            <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{expenses.length}</Text>
            <Text style={[styles.heroStatLabel, { color: colors.gray[500] }]}>Expenses</Text>
          </View>

          <View style={styles.heroStatItem}>
            <View style={[styles.heroStatIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
              <Users size={14} color={colors.primary[600]} />
            </View>
            <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{members.length}</Text>
            <Text style={[styles.heroStatLabel, { color: colors.gray[500] }]}>Members</Text>
          </View>

          <View style={styles.heroStatItem}>
            <View style={[styles.heroStatIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
              <TrendingUp size={14} color={colors.primary[600]} />
            </View>
            <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{formatPaise(avgPerPersonPaise)}</Text>
            <Text style={[styles.heroStatLabel, { color: colors.gray[500] }]}>Avg / Person</Text>
          </View>
        </View>
      </View>

      {/* 2. Paid vs Fair Share Comparative Section */}
      <View style={[styles.sectionCard, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
        <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Paid vs Fair Share</Text>
        <Text style={[styles.sectionSubtitle, { color: colors.gray[500] }]}>Compare who paid vs who consumed</Text>

        <View style={styles.memberBarsList}>
          {balances.map(b => {
            const paidPct = Math.min(100, Math.round((b.paidPaise / maxPaidPaise) * 100));
            const isCreditor = b.netPaise > 50;
            const isDebtor = b.netPaise < -50;

            return (
              <View key={`prog-${b.memberId}`} style={styles.memberBarItem}>
                <View style={styles.memberBarHeader}>
                  <Text style={[styles.memberBarName, { color: colors.gray[900] }]}>{b.memberName}</Text>
                  <Text style={[styles.memberBarAmounts, { color: colors.gray[500] }]}>
                    Paid <Text style={{ fontWeight: '700', color: colors.gray[900] }}>{formatPaise(b.paidPaise)}</Text> • Share {formatPaise(b.sharePaise)}
                  </Text>
                </View>

                {/* Progress track */}
                <View style={[styles.progressBarTrack, { backgroundColor: colors.gray[100] }]}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${paidPct}%`,
                        backgroundColor: isCreditor ? colors.success[500] : isDebtor ? colors.danger[400] : colors.primary[400],
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* 3. Category Breakdown Section */}
      {categoryStats.length > 0 && (
        <View style={[styles.sectionCard, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Spending by Category</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.gray[500] }]}>Where money was spent</Text>

          <View style={styles.categoryList}>
            {categoryStats.map(cat => (
              <View key={`cat-${cat.id}`} style={styles.categoryRow}>
                <View style={styles.categoryInfo}>
                  <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                  <Text style={[styles.categoryName, { color: colors.gray[800] }]}>{cat.label}</Text>
                  <Text style={[styles.categoryAmount, { color: colors.gray[900] }]}>{formatPaise(cat.amountPaise)}</Text>
                  <Text style={[styles.categoryPct, { color: colors.gray[400] }]}>{cat.percentage.toFixed(0)}%</Text>
                </View>

                <View style={[styles.catBarTrack, { backgroundColor: colors.gray[100] }]}>
                  <View
                    style={[
                      styles.catBarFill,
                      { backgroundColor: colors.primary[500], width: `${Math.max(5, Math.min(100, cat.percentage))}%` },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* 4. Action Buttons (WhatsApp Share & PDF) */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={styles.whatsAppBtn}
          onPress={onShareWhatsApp}
          activeOpacity={0.8}
        >
          <Share2 size={18} color="white" />
          <Text style={styles.whatsAppBtnText}>Share on WhatsApp</Text>
        </TouchableOpacity>

        {onExportPdf && (
          <TouchableOpacity
            style={[styles.pdfBtn, { backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50], borderColor: colors.primary[200] }]}
            onPress={onExportPdf}
            activeOpacity={0.8}
          >
            <FileText size={18} color={colors.primary[700]} />
            <Text style={[styles.pdfBtnText, { color: colors.primary[700] }]}>Export PDF Report</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Layout.spacing.sm,
    gap: Layout.spacing.md,
  },
  heroCard: {
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  heroEmoji: {
    fontSize: 40,
    marginBottom: Layout.spacing.xs,
  },
  heroGroupName: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    marginBottom: 4,
  },
  heroTotal: {
    fontSize: Typography.size.xxxl,
    fontWeight: '800',
  },
  heroSubLabel: {
    fontSize: Typography.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  heroDivider: {
    width: '100%',
    height: 1,
    marginVertical: Layout.spacing.md,
  },
  heroStatsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
  },
  heroStatItem: {
    alignItems: 'center',
  },
  heroStatIcon: {
    width: 28,
    height: 28,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroStatValue: {
    fontSize: Typography.size.sm,
    fontWeight: '800',
  },
  heroStatLabel: {
    fontSize: 11,
    marginTop: 1,
  },
  sectionCard: {
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.md,
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: Typography.size.xs,
    marginBottom: Layout.spacing.md,
  },
  memberBarsList: {
    gap: Layout.spacing.md,
  },
  memberBarItem: {
    gap: 8,
  },
  memberBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  memberBarName: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  memberBarAmounts: {
    fontSize: 11,
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  categoryList: {
    gap: Layout.spacing.sm,
  },
  categoryRow: {
    gap: 4,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryEmoji: {
    fontSize: 16,
    marginRight: 8,
  },
  categoryName: {
    flex: 1,
    fontSize: Typography.size.xs,
    fontWeight: '600',
  },
  categoryAmount: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    marginRight: 8,
  },
  categoryPct: {
    fontSize: 11,
    width: 32,
    textAlign: 'right',
  },
  catBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  actionsContainer: {
    gap: Layout.spacing.sm,
    marginTop: Layout.spacing.xs,
  },
  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366', // WhatsApp green
    paddingVertical: 16,
    borderRadius: Layout.radius.lg,
    gap: 8,
    ...Layout.shadows.sm,
  },
  whatsAppBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: 'white',
  },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingVertical: 16,
    borderRadius: Layout.radius.lg,
    gap: 8,
  },
  pdfBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
  },
});
