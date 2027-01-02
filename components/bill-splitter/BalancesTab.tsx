import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Linking, Alert } from 'react-native';
import { ArrowRight, CheckCircle2, QrCode, Banknote, Trash2, X } from 'lucide-react-native';
import { BalancePaise, SettlementPaise, formatPaise } from '../../services/billSplitterEngine';
import { BillGroupMember, SettlementPayment } from '../../services/billSplitter';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface BalancesTabProps {
  settlements: SettlementPaise[];
  balances: BalancePaise[];
  members: BillGroupMember[];
  myMemberId: number | null;
  settledPayments?: SettlementPayment[];
  onSettle: (settlement: SettlementPaise, method: 'cash' | 'upi') => void;
  onDeletePayment?: (paymentId: number) => void;
}

/**
 * BalancesTab
 * Displays who owes whom (debt simplification), member net balance overview,
 * and settlement history with UPI payment launch option.
 */
export const BalancesTab: React.FC<BalancesTabProps> = ({
  settlements,
  balances,
  members,
  myMemberId,
  settledPayments = [],
  onSettle,
  onDeletePayment,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedSettlement, setSelectedSettlement] = useState<SettlementPaise | null>(null);

  const getMemberUpi = (memberId: number): string | undefined => {
    return members.find(m => m.id === memberId)?.upi_id;
  };

  const handleOpenUpiApp = async (settlement: SettlementPaise) => {
    const upiId = getMemberUpi(settlement.toId);
    if (!upiId) {
      Alert.alert(
        'No UPI ID Saved',
        `${settlement.toName} hasn't provided a UPI ID. You can record this settlement as UPI or Cash manually.`
      );
      return;
    }

    const amountRupees = (settlement.amountPaise / 100).toFixed(2);
    const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(settlement.toName)}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent('Bill Settlement')}`;

    try {
      const supported = await Linking.canOpenURL(upiUrl);
      if (supported) {
        await Linking.openURL(upiUrl);
      } else {
        Alert.alert('UPI App Not Found', `UPI link: ${upiId}. Recording payment in app.`);
      }
    } catch (_e) {
      Alert.alert('Notice', `Please pay via your UPI app to ${upiId}.`);
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Who Owes Whom (Settlement Plan) */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Who Owes Whom</Text>
        <Text style={[styles.sectionSubtitle, { color: colors.gray[500] }]}>Simplified minimal transactions</Text>
      </View>

      {settlements.length > 0 ? (
        <View style={styles.settlementsList}>
          {settlements.map((s, index) => {
            const creditorUpi = getMemberUpi(s.toId);
            const isMeDebtor = myMemberId === s.fromId;
            const isMeCreditor = myMemberId === s.toId;

            return (
              <View key={`settlement-${s.fromId}-${s.toId}-${index}`} style={[styles.settlementCard, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
                <View style={styles.settlementRow}>
                  {/* From Member */}
                  <View style={styles.memberCol}>
                    <View style={[styles.avatar, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }]}>
                      <Text style={[styles.avatarText, { color: colors.gray[800] }]}>{s.fromName.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={[styles.memberName, { color: colors.gray[900] }]} numberOfLines={1}>
                      {s.fromName} {isMeDebtor ? '(You)' : ''}
                    </Text>
                  </View>

                  {/* Arrow & Amount */}
                  <View style={styles.transferCol}>
                    <Text style={[styles.settlementAmount, { color: colors.gray[900] }]}>{formatPaise(s.amountPaise)}</Text>
                    <View style={styles.arrowRow}>
                      <View style={[styles.arrowLine, { backgroundColor: colors.primary[200] }]} />
                      <ArrowRight size={16} color={colors.primary[600]} />
                    </View>
                  </View>

                  {/* To Member */}
                  <View style={styles.memberCol}>
                    <View style={[styles.avatar, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }]}>
                      <Text style={[styles.avatarText, { color: colors.gray[800] }]}>{s.toName.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={[styles.memberName, { color: colors.gray[900] }]} numberOfLines={1}>
                      {s.toName} {isMeCreditor ? '(You)' : ''}
                    </Text>
                    {creditorUpi ? (
                      <Text style={[styles.upiChip, { color: colors.primary[600] }]} numberOfLines={1}>
                        UPI: {creditorUpi}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {/* Settle Action Button */}
                <TouchableOpacity
                  style={[styles.settleBtn, { backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50], borderColor: colors.primary[200] }]}
                  onPress={() => setSelectedSettlement(s)}
                  activeOpacity={0.8}
                >
                  <CheckCircle2 size={16} color={colors.primary[600]} />
                  <Text style={[styles.settleBtnText, { color: colors.primary[700] }]}>Settle Up</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[styles.settledBanner, { backgroundColor: isDark ? `${colors.success[500]}1A` : colors.success[50], borderColor: colors.success[200] }]}>
          <CheckCircle2 size={24} color={colors.success[600]} />
          <Text style={[styles.settledBannerText, { color: colors.success[700] }]}>All debts are settled! No one owes anything.</Text>
        </View>
      )}

      {/* 2. Individual Net Balances */}
      <View style={[styles.sectionHeader, { marginTop: Layout.spacing.lg }]}>
        <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Net Balances</Text>
        <Text style={[styles.sectionSubtitle, { color: colors.gray[500] }]}>Overall standing in this group</Text>
      </View>

      <View style={[styles.balancesList, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
        {balances.map(b => {
          const isPositive = b.netPaise > 50;
          const isNegative = b.netPaise < -50;
          const isMe = b.memberId === myMemberId;
          const upi = getMemberUpi(b.memberId);

          return (
            <View key={`balance-${b.memberId}`} style={[styles.balanceRow, { borderBottomColor: colors.gray[100] }]}>
              <View style={[
                styles.avatar,
                isPositive
                  ? { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }
                  : isNegative
                    ? { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }
                    : { backgroundColor: colors.gray[100] },
              ]}>
                <Text style={[styles.avatarText, { color: colors.gray[800] }]}>{b.memberName.charAt(0).toUpperCase()}</Text>
              </View>

              <View style={styles.balanceInfo}>
                <View style={styles.nameRow}>
                  <Text style={[styles.balanceName, { color: colors.gray[900] }]}>{b.memberName}</Text>
                  {isMe && (
                    <View style={[styles.youBadge, { backgroundColor: isDark ? `${colors.primary[500]}26` : colors.primary[100] }]}>
                      <Text style={[styles.youBadgeText, { color: colors.primary[700] }]}>YOU</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.balanceBreakdown, { color: colors.gray[500] }]}>
                  Paid: {formatPaise(b.paidPaise)} • Share: {formatPaise(b.sharePaise)}
                  {upi ? ` • UPI: ${upi}` : ''}
                </Text>
              </View>

              <View style={styles.netAmountContainer}>
                <Text
                  style={[
                    styles.netAmountText,
                    isPositive && { color: colors.success[600] },
                    isNegative && { color: colors.danger[600] },
                    !isPositive && !isNegative && { color: colors.gray[500] },
                  ]}
                >
                  {isPositive ? `+${formatPaise(b.netPaise)}` : isNegative ? `-${formatPaise(Math.abs(b.netPaise))}` : '₹0'}
                </Text>
                <Text style={[styles.netStatusText, { color: colors.gray[400] }]}>
                  {isPositive ? 'gets back' : isNegative ? 'owes' : 'settled'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* 3. Settled Payments History */}
      {settledPayments.length > 0 && (
        <>
          <View style={[styles.sectionHeader, { marginTop: Layout.spacing.lg }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Settlement History</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.gray[500] }]}>Past recorded settlements</Text>
          </View>

          <View style={styles.historyList}>
            {settledPayments.map(p => (
              <View key={`payment-${p.id}`} style={[styles.historyCard, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.historyTitle, { color: colors.gray[900] }]}>
                    {p.from_member_name || 'Member'} paid {p.to_member_name || 'Member'}
                  </Text>
                  <Text style={[styles.historyMeta, { color: colors.gray[500] }]}>
                    {formatPaise(p.amount_paise)} • via {p.method.toUpperCase()} • {new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
                {onDeletePayment && (
                  <TouchableOpacity
                    style={styles.deletePaymentBtn}
                    onPress={() => onDeletePayment(p.id)}
                  >
                    <Trash2 size={16} color={colors.gray[400]} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        </>
      )}

      {/* Settle Action Modal */}
      {selectedSettlement && (
        <Modal
          visible={!!selectedSettlement}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedSettlement(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: colors.white }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>Record Settlement</Text>
                <TouchableOpacity onPress={() => setSelectedSettlement(null)}>
                  <X size={20} color={colors.gray[500]} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalDescription, { color: colors.gray[600] }]}>
                Confirm that <Text style={{ fontWeight: '700', color: colors.gray[900] }}>{selectedSettlement.fromName}</Text> paid{' '}
                <Text style={{ fontWeight: '700', color: colors.gray[900] }}>{selectedSettlement.toName}</Text>{' '}
                <Text style={{ fontWeight: '700', color: colors.primary[600] }}>
                  {formatPaise(selectedSettlement.amountPaise)}
                </Text>
              </Text>

              {getMemberUpi(selectedSettlement.toId) && (
                <TouchableOpacity
                  style={[styles.upiPayActionBtn, { backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50], borderColor: colors.primary[200] }]}
                  onPress={() => handleOpenUpiApp(selectedSettlement)}
                  activeOpacity={0.8}
                >
                  <QrCode size={18} color={colors.primary[600]} />
                  <Text style={[styles.upiPayActionText, { color: colors.primary[700] }]}>
                    Open UPI App to pay {selectedSettlement.toName}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={styles.methodButtonsRow}>
                <TouchableOpacity
                  style={[styles.methodBtn, styles.cashBtn, { backgroundColor: colors.gray[100], borderColor: colors.gray[300] }]}
                  onPress={() => {
                    onSettle(selectedSettlement, 'cash');
                    setSelectedSettlement(null);
                  }}
                >
                  <Banknote size={18} color={colors.gray[800]} />
                  <Text style={[styles.methodBtnText, { color: colors.gray[800] }]}>Paid in Cash</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.methodBtn, { backgroundColor: colors.primary[600] }]}
                  onPress={() => {
                    onSettle(selectedSettlement, 'upi');
                    setSelectedSettlement(null);
                  }}
                >
                  <QrCode size={18} color="white" />
                  <Text style={[styles.methodBtnText, { color: 'white' }]}>Paid via UPI</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Layout.spacing.sm,
  },
  sectionHeader: {
    marginBottom: Layout.spacing.sm,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: Typography.size.xs,
    marginTop: 2,
  },
  settlementsList: {
    gap: Layout.spacing.sm,
  },
  settlementCard: {
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  settlementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Layout.spacing.sm,
  },
  memberCol: {
    flex: 1,
    alignItems: 'center',
  },
  transferCol: {
    alignItems: 'center',
    paddingHorizontal: Layout.spacing.sm,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  debtorAvatar: {
  },
  creditorAvatar: {
  },
  neutralAvatar: {
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
  },
  memberName: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    textAlign: 'center',
  },
  upiChip: {
    fontSize: 11,
    marginTop: 2,
    maxWidth: 90,
  },
  settlementAmount: {
    fontSize: Typography.size.md,
    fontWeight: '800',
    marginBottom: 4,
  },
  arrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowLine: {
    width: 24,
    height: 2,
    marginRight: -2,
  },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    gap: 8,
  },
  settleBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  settledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.lg,
    borderWidth: 1,
    gap: Layout.spacing.sm,
  },
  settledBannerText: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontWeight: '600',
  },
  balancesList: {
    borderRadius: Layout.radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.md,
    borderBottomWidth: 1,
  },
  balanceInfo: {
    flex: 1,
    marginLeft: Layout.spacing.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceName: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
  },
  youBadge: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 4,
  },
  youBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  balanceBreakdown: {
    fontSize: Typography.size.xs,
    marginTop: 2,
  },
  netAmountContainer: {
    alignItems: 'flex-end',
  },
  netAmountText: {
    fontSize: Typography.size.sm,
    fontWeight: '800',
  },
  positiveText: {
  },
  negativeText: {
  },
  neutralText: {
  },
  netStatusText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  historyList: {
    gap: Layout.spacing.xs,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.md,
    borderWidth: 1,
  },
  historyTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  historyMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  deletePaymentBtn: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Layout.spacing.md,
  },
  modalContent: {
    width: '100%',
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    ...Layout.shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  modalTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
  },
  modalDescription: {
    fontSize: Typography.size.sm,
    lineHeight: 20,
    marginBottom: Layout.spacing.md,
  },
  upiPayActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    marginBottom: Layout.spacing.md,
    gap: 8,
  },
  upiPayActionText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  methodButtonsRow: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    gap: 8,
  },
  cashBtn: {
    borderWidth: 1,
  },
  upiBtn: {
  },
  methodBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
});
