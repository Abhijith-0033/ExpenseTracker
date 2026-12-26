
import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, Alert, Modal, ScrollView, Switch } from 'react-native';
import { useApp } from '../context/AppContext';
import { addAccount, updateAccount, Account, getAccountDependencies, deleteAccount } from '../services/database';
import { ConfirmActionSheet, ConfirmActionType } from '../components/ConfirmActionSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import { Plus, X, EyeOff, Target, Check } from 'lucide-react-native';
import { formatCurrency } from '../utils/currency';
import { Colors, Layout, Typography } from '../constants/Theme';
import { ACCOUNT_PURPOSE_LIST, AccountPurpose, getAccountPurposeMeta } from '../constants/accountPurposes';
import { clamp, safeDivide } from '../utils/mathUtils';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from 'expo-router';

export default function ManageAccountsScreen() {
    const router = useRouter();
    const { accounts, refreshData } = useApp();
    const { colors, radius } = useTheme();

    const [modalVisible, setModalVisible] = useState(false);
    const [editingAccount, setEditingAccount] = useState<Account | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [confirmSheet, setConfirmSheet] = useState<{
        title: string;
        description: string;
        confirmLabel: string;
        actionType: ConfirmActionType;
        onConfirm: () => void;
    } | null>(null);

    // Form State
    const [name, setName] = useState('');
    const [balance, setBalance] = useState('');
    const [type, setType] = useState('General');
    const [purpose, setPurpose] = useState<AccountPurpose>('general');
    const [excludeFromMain, setExcludeFromMain] = useState(false);
    const [targetAmount, setTargetAmount] = useState('');
    const purposeTouchedRef = React.useRef(false);

    const openAdd = () => {
        setEditingAccount(null);
        setName('');
        setBalance('');
        setType('General');
        setPurpose('general');
        setExcludeFromMain(false);
        setTargetAmount('');
        purposeTouchedRef.current = false;
        setErrors({});
        setModalVisible(true);
    };

    const openEdit = (acc: Account) => {
        setEditingAccount(acc);
        setName(acc.name);
        setBalance(acc.balance.toString());
        setType(acc.type);
        setPurpose((acc.purpose as AccountPurpose) || 'general');
        setExcludeFromMain((acc.exclude_from_main_balance ?? 0) === 1);
        setTargetAmount(acc.target_amount ? acc.target_amount.toString() : '');
        purposeTouchedRef.current = true;
        setErrors({});
        setModalVisible(true);
    };

    const handleDelete = async (account: Account) => {
        try {
            const deps = await getAccountDependencies(account.id);
            if (deps.length > 0) {
                Alert.alert(
                    'Account In Use',
                    `"${account.name}" cannot be deleted because it is linked to: ${deps.join(', ')}. Please reassign or remove those records first.`
                );
                return;
            }
            
            setConfirmSheet({
                title: 'Delete Account?',
                description: `Are you sure you want to delete "${account.name}"? This action cannot be undone.`,
                confirmLabel: 'Delete',
                actionType: 'delete',
                onConfirm: async () => {
                    setConfirmSheet(null);
                    try {
                        await deleteAccount(account.id);
                        await refreshData();
                    } catch (err) {
                        console.error('Failed to delete account:', err);
                        Alert.alert('Error', 'Failed to delete account. Please try again.');
                    }
                }
            });
        } catch (_e) {
            Alert.alert("Error", "Failed to check account dependencies");
        }
    };

    const handleSave = async () => {
        const bal = parseFloat(balance);
        const newErrors: Record<string, string> = {};
        if (!name) newErrors.name = 'Account name is required';
        if (isNaN(bal)) newErrors.balance = 'Valid balance is required';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }
        setErrors({});

        try {
            const parsedTarget = targetAmount.trim() ? parseFloat(targetAmount) : null;
            const validTarget = parsedTarget && !isNaN(parsedTarget) && parsedTarget > 0 ? parsedTarget : null;
            const accOptions = {
                purpose,
                exclude_from_main_balance: excludeFromMain ? 1 : 0,
                target_amount: validTarget,
            };
            if (editingAccount) {
                await updateAccount(editingAccount.id, name, bal, type, accOptions);
            } else {
                await addAccount(name, bal, type, accOptions);
            }
            await refreshData();
            setModalVisible(false);
        } catch (_e) {
            Alert.alert('Error', 'Failed to save account');
        }
    };

    const selectedPurposeMeta = getAccountPurposeMeta(purpose);

    const renderItem = ({ item }: { item: Account }) => {
        const pMeta = getAccountPurposeMeta(item.purpose);
        const isHidden = (item.exclude_from_main_balance ?? 0) === 1;
        const target = item.target_amount ?? 0;
        const pct = target > 0 ? clamp(safeDivide(item.balance, target, 0) * 100, 0, 100) : 0;

        return (
        <SwipeableRow
            onEdit={() => openEdit(item)}
            onDelete={() => handleDelete(item)}
        >
            <View style={[styles.card, { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={[styles.accName, { color: colors.gray[900] }]}>{item.name}</Text>
                            <View style={[styles.purposeBadge, { backgroundColor: `${pMeta.color}1A` }]}>
                                <Text style={[styles.purposeBadgeText, { color: pMeta.color }]}>{pMeta.shortLabel}</Text>
                            </View>
                            {isHidden && (
                                <View style={[styles.hiddenPill, { backgroundColor: colors.gray[100] }]}>
                                    <EyeOff size={10} color={colors.gray[500]} />
                                    <Text style={[styles.hiddenPillText, { color: colors.gray[500] }]}>Hidden from Main</Text>
                                </View>
                            )}
                        </View>
                        <Text style={[styles.accType, { color: colors.gray[500], marginTop: 6 }]}>{item.type}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                        <Text style={[styles.accBalance, { color: colors.gray[900], fontVariant: ['tabular-nums'] }]}>
                            {formatCurrency(item.balance)}
                        </Text>
                    </View>
                </View>

                {target > 0 && (
                    <View style={styles.goalBarWrap}>
                        <View style={styles.goalBarHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Target size={12} color={pMeta.color} />
                                <Text style={[styles.goalText, { color: colors.gray[600] }]}>
                                    Target {formatCurrency(target)}
                                </Text>
                            </View>
                            <Text style={[styles.goalPct, { color: pMeta.color }]}>{Math.round(pct)}%</Text>
                        </View>
                        <View style={[styles.goalTrack, { backgroundColor: colors.gray[100] }]}>
                            <View style={[styles.goalFill, { width: `${pct}%`, backgroundColor: pMeta.color }]} />
                        </View>
                    </View>
                )}
            </View>
        </SwipeableRow>
        );
    };

    return (
        <View style={{ flex: 1 }}>
            <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
                <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
                    <Text style={[styles.title, { color: colors.gray[900] }]}>Your Accounts</Text>
                    <Pressable
                        onPress={openAdd}
                        style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.primary[600] }, pressed && styles.pressed]}
                    >
                        <Plus size={24} color="#fff" />
                    </Pressable>
                </View>

                <FlatList
                    data={accounts}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderItem}
                    contentContainerStyle={{ padding: 16 }}
                />

                <Modal visible={modalVisible} animationType="slide" transparent>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalContent, { backgroundColor: colors.white }]}>
                            <View style={styles.modalHeader}>
                                <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>{editingAccount ? 'Edit Account' : 'New Account'}</Text>
                                <Pressable onPress={() => setModalVisible(false)}>
                                    <X size={24} color={colors.gray[600] || '#333'} />
                                </Pressable>
                            </View>

                            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 470 }}>
                                <View style={{ gap: 14 }}>
                                    <TextInput
                                        placeholder="Account Name (e.g., Bank)"
                                        placeholderTextColor={colors.gray[400]}
                                        value={name}
                                        onChangeText={(val) => {
                                            setName(val);
                                            if (errors.name) setErrors(prev => ({...prev, name: ''}));
                                            if (!editingAccount && !purposeTouchedRef.current) {
                                                const lower = val.toLowerCase();
                                                if (lower.includes('emergency')) {
                                                    setPurpose('emergency');
                                                    setExcludeFromMain(true);
                                                } else if (lower.includes('saving')) {
                                                    setPurpose('savings');
                                                    setExcludeFromMain(true);
                                                }
                                            }
                                        }}
                                        style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }, errors.name && { borderColor: Colors.danger[300] }]}
                                    />
                                    {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}

                                    <TextInput
                                        placeholder="Starting Balance"
                                        placeholderTextColor={colors.gray[400]}
                                        value={balance}
                                        onChangeText={(val) => {
                                            setBalance(val);
                                            if (errors.balance) setErrors(prev => ({...prev, balance: ''}));
                                        }}
                                        keyboardType="numeric"
                                        style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }, errors.balance && { borderColor: Colors.danger[300] }]}
                                    />
                                    {errors.balance && <Text style={styles.errorText}>{errors.balance}</Text>}

                                    <TextInput
                                        placeholder="Account Type (e.g., Savings, UPI, Cash)"
                                        placeholderTextColor={colors.gray[400]}
                                        value={type}
                                        onChangeText={setType}
                                        style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                                    />

                                    <Text style={[styles.sectionLabel, { color: colors.gray[700] }]}>Account Purpose</Text>
                                    <View style={styles.purposeGrid}>
                                        {ACCOUNT_PURPOSE_LIST.map((p) => {
                                            const active = purpose === p.key;
                                            return (
                                                <Pressable
                                                    key={p.key}
                                                    onPress={() => {
                                                        purposeTouchedRef.current = true;
                                                        setPurpose(p.key);
                                                        if (!editingAccount) {
                                                            setExcludeFromMain(p.defaultExclude);
                                                        }
                                                    }}
                                                    style={({ pressed }) => [
                                                        styles.purposeTile,
                                                        {
                                                            backgroundColor: active ? `${p.color}16` : colors.gray[50],
                                                            borderColor: active ? p.color : colors.gray[200],
                                                            borderRadius: radius.md,
                                                        },
                                                        pressed && styles.pressed,
                                                    ]}
                                                >
                                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <Text style={[styles.purposeTileTitle, { color: active ? p.color : colors.gray[900] }]}>
                                                            {p.label}
                                                        </Text>
                                                        {active && <Check size={14} color={p.color} />}
                                                    </View>
                                                    <Text style={[styles.purposeTileDesc, { color: colors.gray[500] }]} numberOfLines={2}>
                                                        {p.description}
                                                    </Text>
                                                </Pressable>
                                            );
                                        })}
                                    </View>

                                    <View style={[styles.excludeRow, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md }]}>
                                        <View style={{ flex: 1, marginRight: 10 }}>
                                            <Text style={[styles.excludeTitle, { color: colors.gray[900] }]}>Hide from Main Balance</Text>
                                            <Text style={[styles.excludeSub, { color: colors.gray[500] }]}>
                                                Keeps saved/emergency money out of daily spendable cash while keeping Net Worth accurate
                                            </Text>
                                        </View>
                                        <Switch
                                            value={excludeFromMain}
                                            onValueChange={setExcludeFromMain}
                                            trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
                                            thumbColor={excludeFromMain ? colors.primary[600] : colors.gray[100]}
                                        />
                                    </View>

                                    {selectedPurposeMeta.supportsTarget && (
                                        <TextInput
                                            placeholder="Optional Goal / Emergency Target (₹)"
                                            placeholderTextColor={colors.gray[400]}
                                            value={targetAmount}
                                            onChangeText={setTargetAmount}
                                            keyboardType="numeric"
                                            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                                        />
                                    )}
                                </View>
                            </ScrollView>

                            <Pressable
                                style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary[600] }, pressed && styles.pressed]}
                                onPress={handleSave}
                            >
                                <Text style={styles.saveText}>Save Account</Text>
                            </Pressable>
                        </View>
                    </View>
                </Modal>

                {confirmSheet && (
                    <ConfirmActionSheet
                        visible={!!confirmSheet}
                        title={confirmSheet.title}
                        description={confirmSheet.description}
                        confirmLabel={confirmSheet.confirmLabel}
                        actionType={confirmSheet.actionType}
                        onConfirm={confirmSheet.onConfirm}
                        onCancel={() => setConfirmSheet(null)}
                    />
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.gray[50],
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingTop: 60,
        backgroundColor: Colors.white,
        borderBottomWidth: 1,
        borderBottomColor: Colors.gray[100],
    },
    title: {
        fontSize: Typography.size.xxl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    addBtn: {
        backgroundColor: Colors.primary[600],
        borderRadius: 20,
        padding: 8,
    },
    card: {
        flexDirection: 'column',
        padding: 16,
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.lg,
        marginBottom: 12,
        ...Layout.shadows.sm,
    },
    purposeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
    },
    purposeBadgeText: {
        fontSize: 10,
        fontFamily: Typography.family.bold,
    },
    hiddenPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
    },
    hiddenPillText: {
        fontSize: 10,
        fontFamily: Typography.family.medium,
    },
    goalBarWrap: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: Colors.gray[100],
        gap: 6,
    },
    goalBarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    goalText: {
        fontSize: 11,
        fontFamily: Typography.family.medium,
    },
    goalPct: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        fontVariant: ['tabular-nums'],
    },
    goalTrack: {
        height: 6,
        borderRadius: 999,
        overflow: 'hidden',
    },
    goalFill: {
        height: '100%',
        borderRadius: 999,
    },
    sectionLabel: {
        fontSize: 13,
        fontFamily: Typography.family.bold,
    },
    purposeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    purposeTile: {
        width: '48.6%',
        padding: 10,
        borderWidth: 1.5,
        gap: 3,
    },
    purposeTileTitle: {
        fontSize: 12,
        fontFamily: Typography.family.bold,
    },
    purposeTileDesc: {
        fontSize: 10,
        fontFamily: Typography.family.regular,
        lineHeight: 13,
    },
    excludeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderWidth: 1,
    },
    excludeTitle: {
        fontSize: 13,
        fontFamily: Typography.family.bold,
    },
    excludeSub: {
        fontSize: 11,
        fontFamily: Typography.family.regular,
        marginTop: 2,
        lineHeight: 15,
    },
    pressed: {
        opacity: 0.9,
        transform: [{ scale: 0.97 }],
    },
    accName: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    accType: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.regular,
        color: Colors.gray[500],
        marginTop: 24,
    },
    errorText: {
        fontSize: 12,
        color: Colors.danger[600],
        fontFamily: Typography.family.medium,
        marginTop: -12,
        marginLeft: 4,
    },
    accBalance: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.xl,
        padding: 24,
        ...Layout.shadows.lg,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    input: {
        backgroundColor: Colors.gray[50],
        padding: 16,
        borderRadius: Layout.radius.lg,
        marginBottom: 16,
        fontSize: Typography.size.md,
        fontFamily: Typography.family.medium,
        color: Colors.gray[900],
        borderWidth: 1,
        borderColor: Colors.gray[100],
    },
    saveBtn: {
        backgroundColor: Colors.primary[600],
        padding: 16,
        borderRadius: Layout.radius.lg,
        alignItems: 'center',
        marginTop: 8,
        ...Layout.shadows.sm,
    },
    saveText: {
        color: Colors.white,
        fontFamily: Typography.family.bold,
        fontSize: Typography.size.md,
    },
});
