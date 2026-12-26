
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';

interface MemberBalanceCardProps {
    name: string;
    amount: number; // +ve = receives, -ve = owes
    totalSpent?: number;
    totalShare?: number;
}

export const MemberBalanceCard = ({ name, amount, totalSpent = 0 }: MemberBalanceCardProps) => {
    const { colors, isDark } = useTheme();
    const isPositive = amount > 0;
    const isZero = Math.abs(amount) < 0.01;

    const color = isZero
        ? colors.gray[500]
        : isPositive
            ? colors.success[600]
            : colors.danger[600];

    const bgColor = isZero
        ? colors.gray[50]
        : isPositive
            ? (isDark ? `${colors.success[500]}22` : colors.success[50])
            : (isDark ? `${colors.danger[500]}22` : colors.danger[50]);

    const label = isZero
        ? 'Settled'
        : isPositive
            ? 'Gets back'
            : 'Owes';

    return (
        <View style={[styles.container, { backgroundColor: bgColor, borderColor: isZero ? colors.gray[200] : 'transparent' }]}>
            <View style={styles.topRow}>
                <Text style={[styles.name, { color: colors.gray[900] }]} numberOfLines={1}>{name}</Text>
                <Text style={[styles.label, { color }]}>{label}</Text>
            </View>
            <Text style={[styles.amount, { color }]}>
                ₹{Math.abs(amount).toLocaleString('en-IN')}
            </Text>
            {totalSpent > 0 && (
                <Text style={[styles.spentSub, { color: colors.gray[500] }]}>Spent ₹{totalSpent.toLocaleString('en-IN')}</Text>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        borderRadius: 16,
        padding: 14,
        minWidth: 120,
        marginRight: 12,
        borderWidth: 1,
        ...Layout.shadows.sm,
    },
    topRow: {
        flexDirection: 'column',
        marginBottom: 6,
    },
    name: {
        fontSize: 14,
        fontFamily: Typography.family.bold,
        marginBottom: 2,
    },
    label: {
        fontSize: 12,
        fontFamily: Typography.family.medium,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    amount: {
        fontSize: 20,
        fontFamily: Typography.family.bold,
    },
    spentSub: {
        fontSize: 10,
        fontFamily: Typography.family.medium,
        marginTop: 4,
    },
});

