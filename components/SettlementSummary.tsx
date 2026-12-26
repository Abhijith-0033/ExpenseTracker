import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { CheckCircle, Check } from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { format } from 'date-fns';

import { Balance, SettlementTransaction, BillExpenseDetails } from '../services/billSplitter';

interface SettlementSummaryProps {
    settlements: SettlementTransaction[];
    balances?: Balance[];
    settledExpenses?: BillExpenseDetails[];
    onMarkSettled?: (settlement: SettlementTransaction) => void;
}

export const SettlementSummary = ({ settlements, balances = [], settledExpenses = [], onMarkSettled }: SettlementSummaryProps) => {
    const { colors, isDark } = useTheme();
    const hasPending = settlements.length > 0;
    const hasSettled = settledExpenses.length > 0;

    return (
        <View style={[styles.container, { backgroundColor: colors.white }]}>
            <Text style={[styles.title, { color: colors.gray[900] }]}>Settlement Summary</Text>

            {balances.length > 0 && (
                <View style={[styles.calculationBox, { backgroundColor: colors.gray[50], borderColor: colors.gray[100] }]}>
                    <Text style={[styles.calcTitle, { color: colors.gray[500] }]}>Individual Balances</Text>
                    {balances.map(item => (
                        <View key={item.member_id} style={styles.calcRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.calcName, { color: colors.gray[800] }]}>{item.member_name}</Text>
                                <Text style={[styles.calcDetails, { color: colors.gray[500] }]}>Spent ₹{item.total_spent.toFixed(0)} • Share ₹{item.total_share.toFixed(0)}</Text>
                            </View>
                            <Text style={[
                                styles.calcAmount,
                                { color: item.amount >= 0.01 ? colors.success[600] : item.amount <= -0.01 ? colors.danger[600] : colors.gray[400] }
                            ]}>
                                {Math.abs(item.amount) < 0.01 ? 'Settled' : `${item.amount > 0 ? '+' : ''}₹${item.amount.toFixed(2)}`}
                            </Text>
                        </View>
                    ))}
                </View>
            )}

            {/* Pending Settlements */}
            <View style={{ marginBottom: hasSettled ? 24 : 0 }}>
                <Text style={[styles.sectionHeaderTitle, { color: colors.gray[900] }]}>Pending Settlements</Text>
                {hasPending ? (
                    <View style={styles.list}>
                        {settlements.map((item, index) => (
                            <View key={index} style={[styles.item, { backgroundColor: colors.gray[50] }]}>
                                <View style={styles.personContainer}>
                                    <View style={[styles.avatar, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }]}>
                                        <Text style={[styles.avatarText, { color: colors.danger[600] }]}>
                                            {item.from_name.charAt(0).toUpperCase()}
                                        </Text>
                                    </View>
                                    <Text style={[styles.name, { color: colors.gray[900] }]} numberOfLines={1}>{item.from_name}</Text>
                                </View>

                                <View style={styles.amountContainer}>
                                    <Text style={[styles.actionText, { color: colors.gray[500] }]}>pays</Text>
                                    <View style={[styles.arrowLine, { backgroundColor: colors.gray[200] }]} />
                                    <Text style={[styles.amountText, { color: colors.primary[600] }]}>₹{item.amount.toLocaleString('en-IN')}</Text>
                                    {onMarkSettled && (
                                        <TouchableOpacity
                                            style={[styles.settledBtn, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }]}
                                            onPress={() => onMarkSettled(item)}
                                        >
                                            <CheckCircle size={14} color={colors.success[600]} />
                                            <Text style={[styles.settledBtnText, { color: colors.success[700] }]}>Mark Settled</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>

                                <View style={styles.personContainer}>
                                    <View style={[styles.avatar, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }]}>
                                        <Text style={[styles.avatarText, { color: colors.success[600] }]}>
                                            {item.to_name.charAt(0).toUpperCase()}
                                        </Text>
                                    </View>
                                    <Text style={[styles.name, { color: colors.gray[900] }]} numberOfLines={1}>{item.to_name}</Text>
                                </View>
                            </View>
                        ))}
                    </View>
                ) : (
                    <View style={styles.emptyState}>
                        <Text style={[styles.emptyText, { color: colors.success[600] }]}>All balances are currently settled! 🎉</Text>
                    </View>
                )}
            </View>

            {/* Settled History */}
            {hasSettled && (
                <View style={{ marginTop: 8 }}>
                    <Text style={[styles.sectionHeaderTitle, { color: colors.gray[900] }]}>✓ Settled Transactions</Text>
                    <View style={{ gap: 10 }}>
                        {settledExpenses.map(exp => (
                            <View key={exp.id} style={[styles.settledCard, { backgroundColor: isDark ? `${colors.success[500]}1A` : `${colors.success[50]}60`, borderColor: colors.success[200] }]}>
                                <View style={[styles.settledIconBox, { backgroundColor: isDark ? `${colors.success[500]}28` : colors.success[100] }]}>
                                    <Check size={16} color={colors.success[600]} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.settledTitle, { color: colors.gray[900] }]}>{exp.title}</Text>
                                    <Text style={[styles.settledSub, { color: colors.gray[500] }]}>{format(new Date(exp.date), 'MMM dd, yyyy')}</Text>
                                </View>
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={[styles.settledAmount, { color: colors.success[700] }]}>₹{exp.amount.toLocaleString('en-IN')}</Text>
                                    <View style={[styles.settledPill, { backgroundColor: isDark ? `${colors.success[500]}28` : colors.success[100] }]}>
                                        <Text style={[styles.settledPillText, { color: colors.success[700] }]}>✓ Settled</Text>
                                    </View>
                                </View>
                            </View>
                        ))}
                    </View>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        borderRadius: Layout.radius.lg,
        padding: 20,
        marginBottom: 20,
        ...Layout.shadows.sm,
    },
    title: {
        fontSize: 18,
        fontFamily: Typography.family.bold,
        marginBottom: 16,
    },
    calculationBox: {
        borderRadius: 12,
        padding: 12,
        marginBottom: 20,
        borderWidth: 1,
    },
    calcTitle: {
        fontSize: 12,
        fontFamily: Typography.family.bold,
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    calcRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 6,
    },
    calcName: {
        fontSize: 14,
        fontFamily: Typography.family.medium,
    },
    calcDetails: {
        fontSize: 11,
        fontFamily: Typography.family.regular,
        marginTop: 2,
    },
    calcAmount: {
        fontSize: 14,
        fontFamily: Typography.family.bold,
    },
    list: {
        gap: 16,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 12,
        borderRadius: 16,
    },
    personContainer: {
        alignItems: 'center',
        width: 70,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 6,
    },
    avatarText: {
        fontSize: 18,
        fontFamily: Typography.family.bold,
    },
    name: {
        fontSize: 12,
        fontFamily: Typography.family.medium,
        textAlign: 'center',
    },
    amountContainer: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    actionText: {
        fontSize: 12,
        fontFamily: Typography.family.medium,
        marginBottom: 4,
    },
    arrowLine: {
        height: 1,
        width: '100%',
        marginBottom: 4,
    },
    amountText: {
        fontSize: 17,
        fontFamily: Typography.family.bold,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    emptyText: {
        fontSize: 16,
        fontFamily: Typography.family.bold,
    },
    settledBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 16,
        marginTop: 6,
    },
    settledBtnText: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
    },
    sectionHeaderTitle: {
        fontSize: 14,
        fontFamily: Typography.family.bold,
        marginBottom: 12,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    settledCard: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        padding: 12,
        borderRadius: 14,
    },
    settledIconBox: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    settledTitle: {
        fontSize: 14,
        fontFamily: Typography.family.bold,
    },
    settledSub: {
        fontSize: 12,
        marginTop: 2,
    },
    settledAmount: {
        fontSize: 15,
        fontFamily: Typography.family.bold,
    },
    settledPill: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
        marginTop: 4,
    },
    settledPillText: {
        fontSize: 10,
        fontFamily: Typography.family.bold,
    },
});
