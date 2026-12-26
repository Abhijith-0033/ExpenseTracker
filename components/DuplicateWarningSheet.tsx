/* eslint-disable react/no-unescaped-entities */
import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { AlertTriangle, Clock } from 'lucide-react-native';
import { Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { Transaction } from '../services/database';
import { formatAmount } from '../utils/formatAmount';
import { format } from 'date-fns';

interface DuplicateWarningSheetProps {
    visible: boolean;
    existingTransaction: Transaction | null;
    onSaveAnyway: () => void;
    onCancel: () => void;
}

export const DuplicateWarningSheet: React.FC<DuplicateWarningSheetProps> = ({
    visible,
    existingTransaction,
    onSaveAnyway,
    onCancel
}) => {
    const { colors, isDark } = useTheme();
    if (!existingTransaction) return null;

    const { text: amtText, color: amtColor } = formatAmount(
        existingTransaction.amount, 
        existingTransaction.category === 'Income' ? 'income' : 'expense'
    );

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
            <View style={styles.overlay}>
                <View style={[styles.sheet, { backgroundColor: colors.white }]}>
                    <View style={[styles.handle, { backgroundColor: colors.gray[200] }]} />
                    
                    <View style={[styles.iconContainer, { backgroundColor: isDark ? `${colors.warning[500]}22` : colors.warning[50] }]}>
                        <AlertTriangle size={32} color={colors.warning[600]} />
                    </View>
                    
                    <Text style={[styles.title, { color: colors.gray[900] }]}>Possible Duplicate</Text>
                    <Text style={[styles.description, { color: colors.gray[500] }]}>
                        You just saved a very similar transaction recently. Are you sure you want to add this one too?
                    </Text>

                    <View style={[styles.txCard, { backgroundColor: colors.gray[50], borderColor: colors.gray[100] }]}>
                        <View style={styles.txHeader}>
                            <Text style={[styles.txCategory, { color: colors.gray[900] }]}>{existingTransaction.category}</Text>
                            <Text style={[styles.txAmount, { color: amtColor }]}>{amtText}</Text>
                        </View>
                        <View style={styles.txFooter}>
                            <Text style={[styles.txSubcategory, { color: colors.gray[500] }]}>{existingTransaction.subcategory}</Text>
                            <View style={styles.timeWrapper}>
                                <Clock size={12} color={colors.gray[400]} />
                                <Text style={[styles.txTime, { color: colors.gray[400] }]}>
                                    {format(new Date(existingTransaction.created_at), 'hh:mm a')}
                                </Text>
                            </View>
                        </View>
                        {existingTransaction.description ? (
                            <Text style={[styles.txNote, { color: colors.gray[500] }]} numberOfLines={1}>
                                {`"${existingTransaction.description}"`}
                            </Text>
                        ) : null}
                    </View>

                    <View style={styles.actions}>
                        <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.warning[500] }]} onPress={onSaveAnyway} activeOpacity={0.8}>
                            <Text style={styles.saveBtnText}>Yes, Save Anyway</Text>
                        </TouchableOpacity>
                        
                        <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: colors.gray[100] }]} onPress={onCancel} activeOpacity={0.8}>
                            <Text style={[styles.cancelBtnText, { color: colors.gray[700] }]}>Cancel — It's a Duplicate</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    sheet: {
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        padding: 24,
        paddingBottom: 40,
        alignItems: 'center',
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        marginBottom: 24,
    },
    iconContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        marginBottom: 8,
    },
    description: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.medium,
        textAlign: 'center',
        marginBottom: 24,
        paddingHorizontal: 16,
    },
    txCard: {
        width: '100%',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        marginBottom: 32,
    },
    txHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    txCategory: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
    },
    txAmount: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
    },
    txFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    txSubcategory: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.medium,
    },
    timeWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    txTime: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.medium,
    },
    txNote: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.regular,
        fontStyle: 'italic',
        marginTop: 8,
    },
    actions: {
        width: '100%',
        gap: 12,
    },
    saveBtn: {
        width: '100%',
        paddingVertical: 16,
        borderRadius: 16,
        alignItems: 'center',
    },
    saveBtnText: {
        color: '#FFFFFF',
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
    },
    cancelBtn: {
        width: '100%',
        paddingVertical: 16,
        borderRadius: 16,
        alignItems: 'center',
    },
    cancelBtnText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
    },
});
