import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform, DeviceEventEmitter } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../context/AppContext';
import { updateTransaction, deleteTransaction, getTransactionById } from '../services/database';
import { Keypad } from '../components/ui/Keypad';
import { CategoryPicker } from '../components/CategoryPicker';
import { ArrowLeft, Calendar as CalendarIcon, Wallet as WalletIcon, Tag as TagIcon, Trash2 } from 'lucide-react-native';
import { ConfirmActionSheet } from '../components/ConfirmActionSheet';
import { format } from 'date-fns';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { safeBack } from '../utils/navigation';
import { Colors, Typography, Layout } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { BucketType, getBucketMeta } from '../constants/bucketTypes';
import { getInheritedBucketForCategoryName } from '../services/bucketQueries';
import { BucketIcon } from '../components/buckets/BucketIcon';
import { BucketOverrideSheet } from '../components/buckets/BucketOverrideSheet';
import { evaluateMathExpression } from '../utils/mathExpression';

export default function EditTransactionScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, typography, radius, isDark } = useTheme();
    const { id } = useLocalSearchParams();
    const { accounts, refreshData } = useApp();

    // State
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [originalTx, setOriginalTx] = useState<any>(null);

    const isSubmittingRef = React.useRef(false);
    const hasMatchedAccountRef = React.useRef(false);

    const [amount, setAmount] = useState('0');
    const [description, setDescription] = useState('');
    const [selectedAccount, setSelectedAccount] = useState<any>(null);
    const [category, setCategory] = useState('');
    const [subcategory, setSubcategory] = useState('');
    const [date, setDate] = useState(new Date());

    const [showCategoryPicker, setShowCategoryPicker] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showBucketSheet, setShowBucketSheet] = useState(false);
    const [bucketOverride, setBucketOverride] = useState<BucketType | null>(null);
    const [inheritedBucket, setInheritedBucket] = useState<BucketType>('unassigned');
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (category && category !== 'Income' && category !== 'Transfer' && category !== 'Debt/Credit') {
            getInheritedBucketForCategoryName(category, subcategory).then(setInheritedBucket);
        }
    }, [category, subcategory]);

    useEffect(() => {
        let cancelled = false;
        hasMatchedAccountRef.current = false;

        if (!id) {
            setLoadError('Transaction ID is missing.');
            setLoading(false);
            return;
        }

        const numericId = Number(id);
        if (isNaN(numericId) || numericId <= 0) {
            setLoadError('Invalid transaction ID.');
            setLoading(false);
            return;
        }

        setLoading(true);
        setLoadError(null);

        getTransactionById(numericId)
            .then(tx => {
                if (cancelled) return;
                if (!tx) {
                    setLoadError('Transaction not found.');
                    return;
                }
                setOriginalTx(tx);
                setAmount(tx.amount.toString());
                setDescription(tx.description || '');
                setCategory(tx.category);
                setSubcategory(tx.subcategory);
                const parsedDate = tx.date ? new Date(tx.date) : new Date();
                setDate(!isNaN(parsedDate.getTime()) ? parsedDate : new Date());
                setBucketOverride((tx.bucket_override as BucketType) ?? null);
            })
            .catch(err => {
                if (cancelled) return;
                console.error("Failed to load transaction", err);
                setLoadError('Failed to load transaction details.');
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [id]);

    useEffect(() => {
        if (!originalTx || hasMatchedAccountRef.current || accounts.length === 0) return;
        const acc = accounts.find(a => a.id === originalTx.account_id);
        if (acc) {
            setSelectedAccount(acc);
        }
        hasMatchedAccountRef.current = true;
    }, [originalTx, accounts]);

    const handleKeyPress = (val: string) => {
        const operators = ['+', '-', '*', '/'];
        if (val === '.') {
            setAmount(prev => {
                const segments = prev.split(/[+\-*/]/);
                const lastSeg = segments[segments.length - 1] || '';
                if (lastSeg.includes('.')) return prev;
                return lastSeg === '' ? prev + '0.' : prev + '.';
            });
        } else if (operators.includes(val)) {
            setAmount(prev => {
                if (!prev || prev === '0') return prev;
                const trimmed = prev.replace(/[+\-*/]+$/, '');
                return trimmed + val;
            });
        } else {
            setAmount(prev => (prev === '0' ? val : prev + val));
        }
    };

    const handleDeleteKey = () => setAmount(prev => (prev.length > 1 ? prev.slice(0, -1) : '0'));

    const handleEvaluate = () => {
        setAmount(evaluateMathExpression(amount).toString());
    };

    const handleSave = async () => {
        if (isSubmittingRef.current) return;

        const finalAmount = evaluateMathExpression(amount);
        const newErrors: Record<string, string> = {};
        if (!amount || finalAmount <= 0) newErrors.amount = 'Valid amount is required';
        if (!category) newErrors.category = 'Please select a category';
        if (!selectedAccount) newErrors.account = 'Please select an account';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }
        setErrors({});

        setConfirmSheet({
            title: 'Save Changes?',
            description: 'Are you sure you want to save these changes? This action cannot be undone.',
            confirmLabel: 'Edit',
            actionType: 'edit',
            onConfirm: async () => {
                if (!originalTx || !selectedAccount || isSubmittingRef.current) return;
                setConfirmSheet(null);
                try {
                    isSubmittingRef.current = true;
                    await updateTransaction(originalTx.id, {
                        amount: finalAmount,
                        category,
                        subcategory,
                        account_id: selectedAccount.id,
                        date: date.toISOString(),
                        description,
                        bucket_override: bucketOverride,
                    });
                    await refreshData();
                    DeviceEventEmitter.emit('RECOMPUTE_SATISFACTION');
                    safeBack(router);
                } catch (_e) {
                    Alert.alert('Error', 'Failed to update transaction');
                } finally {
                    isSubmittingRef.current = false;
                }
            }
        });
    };

    const [confirmSheet, setConfirmSheet] = useState<{
        title: string;
        description: string;
        confirmLabel: string;
        actionType: 'delete' | 'edit' | 'approve' | 'pay' | 'warning';
        onConfirm: () => void;
    } | null>(null);

    const handleDeleteTx = async () => {
        if (isSubmittingRef.current || !originalTx) return;
        setConfirmSheet({
            title: 'Delete Transaction?',
            description: 'This transaction will be permanently removed and your account balance adjusted.',
            confirmLabel: 'Delete',
            actionType: 'delete',
            onConfirm: async () => {
                if (isSubmittingRef.current || !originalTx) return;
                setConfirmSheet(null);
                try {
                    isSubmittingRef.current = true;
                    // Include category to ensure proper balance reversal
                    await deleteTransaction(originalTx.id, originalTx.account_id, originalTx.amount, originalTx.category);
                    await refreshData();
                    DeviceEventEmitter.emit('RECOMPUTE_SATISFACTION');
                    safeBack(router);
                } catch (_e) {
                    Alert.alert('Error', 'Failed to delete transaction');
                } finally {
                    isSubmittingRef.current = false;
                }
            }
        });
    };

    if (loading) {
        return (
            <SafeAreaView style={[styles.container, styles.centerState, { backgroundColor: colors.gray[50] }]} edges={['left', 'right', 'bottom']}>
                <ActivityIndicator size="large" color={colors.primary[500]} />
            </SafeAreaView>
        );
    }

    if (loadError || !originalTx) {
        return (
            <SafeAreaView style={[styles.container, styles.centerState, { backgroundColor: colors.gray[50] }]} edges={['left', 'right', 'bottom']}>
                <Text style={[styles.errorTitle, { color: colors.gray[700] }]}>{loadError || 'Transaction not found.'}</Text>
                <TouchableOpacity style={[styles.backFallbackBtn, { backgroundColor: colors.primary[600], borderRadius: radius.md }]} onPress={() => safeBack(router)}>
                    <Text style={[styles.backFallbackBtnText, { color: '#FFFFFF' }]}>Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['left', 'right', 'bottom']}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 100 }}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={[styles.header, { paddingTop: insets.top || 16 }]}>
                        <TouchableOpacity
                            onPress={() => safeBack(router)}
                            accessibilityRole="button"
                            accessibilityLabel="Go back"
                            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -8 }}
                        >
                            <ArrowLeft size={24} color={colors.gray[900]} />
                        </TouchableOpacity>
                        <Text style={[styles.title, { color: colors.gray[900], fontSize: typography.size.xl }]}>{category === 'Income' ? 'Edit Income' : 'Edit Expense'}</Text>
                        <TouchableOpacity
                            onPress={handleDeleteTx}
                            accessibilityRole="button"
                            accessibilityLabel="Delete transaction"
                            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}
                        >
                            <Trash2 size={22} color={isDark ? colors.danger[400] : '#B53737'} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.display}>
                        <Text style={[styles.currency, { color: colors.gray[400] }, errors.amount && { color: colors.danger[400] }]}>₹</Text>
                        <Text style={[styles.amount, { color: colors.gray[900] }, errors.amount && { color: colors.danger[600] }]}>{amount}</Text>
                        {errors.amount && <Text style={styles.inlineError}>{errors.amount}</Text>}
                    </View>

                    <View style={styles.formContainer}>
                        {/* Date Row */}
                        <View style={styles.row}>
                            <TouchableOpacity style={[styles.selector, { backgroundColor: colors.white, borderRadius: radius.lg }]} onPress={() => setShowDatePicker(true)}>
                                <CalendarIcon size={20} color={colors.gray[500]} />
                                <Text style={[styles.selectorText, { color: colors.gray[800] }]}>{format(date, 'MMM dd, yyyy')}</Text>
                            </TouchableOpacity>
                        </View>
                        {/* Category Row */}
                        <View style={styles.row}>
                            <TouchableOpacity
                                style={[
                                    styles.selector,
                                    { flex: 1, backgroundColor: colors.white, borderRadius: radius.lg },
                                    errors.category && { borderColor: colors.danger[300], borderWidth: 1 },
                                ]}
                                onPress={() => setShowCategoryPicker(true)}
                            >
                                <TagIcon size={20} color={errors.category ? colors.danger[600] : colors.gray[500]} />
                                <Text style={[styles.selectorText, { color: colors.gray[800] }, errors.category && { color: colors.danger[600] }]}>
                                    {category ? (subcategory ? `${category} - ${subcategory}` : category) : 'Select Category'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                        {errors.category && <Text style={styles.pillError}>{errors.category}</Text>}
                        {/* Account Row */}
                        <View style={styles.row}>
                            <TouchableOpacity
                                style={[
                                    styles.selector,
                                    { flex: 1, backgroundColor: colors.white, borderRadius: radius.lg },
                                    errors.account && { borderColor: colors.danger[300], borderWidth: 1 },
                                ]}
                                onPress={() => {
                                    if (accounts.length > 0) {
                                        const idx = accounts.findIndex(a => a.id === selectedAccount?.id);
                                        const next = accounts[(idx + 1) % accounts.length];
                                        setSelectedAccount(next);
                                        setErrors(prev => ({...prev, account: ''}));
                                    }
                                }}
                            >
                                <WalletIcon size={20} color={errors.account ? colors.danger[600] : colors.gray[500]} />
                                <Text style={[styles.selectorText, { color: colors.gray[800] }, errors.account && { color: colors.danger[600] }]}>
                                    {selectedAccount ? selectedAccount.name : 'Select Account'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                        {errors.account && <Text style={styles.pillError}>{errors.account}</Text>}
                        {/* Note Row */}
                        <View style={styles.row}>
                            <TextInput
                                placeholder="Add a note (optional)"
                                placeholderTextColor={colors.gray[400]}
                                value={description}
                                onChangeText={setDescription}
                                style={[
                                    styles.input,
                                    {
                                        flex: 1,
                                        backgroundColor: colors.white,
                                        color: colors.gray[900],
                                        borderColor: colors.gray[200],
                                        borderRadius: radius.lg,
                                    },
                                ]}
                            />
                        </View>
                        {category !== 'Income' && category !== 'Transfer' && category !== 'Debt/Credit' && (
                            <View style={styles.row}>
                                <TouchableOpacity
                                    style={[styles.selector, { flex: 1, backgroundColor: colors.white, borderRadius: radius.lg }]}
                                    onPress={() => setShowBucketSheet(true)}
                                >
                                    <BucketIcon bucket={bucketOverride || inheritedBucket} size={18} />
                                    <Text style={[styles.selectorText, { color: colors.gray[800] }]}>
                                        Bucket: {getBucketMeta(bucketOverride || inheritedBucket).label}
                                        {bucketOverride && bucketOverride !== inheritedBucket ? ' (Custom)' : ''}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    <Keypad 
                        onPress={handleKeyPress} 
                        onDelete={handleDeleteKey} 
                        onClear={() => setAmount('0')} 
                        onSubmit={handleSave} 
                        onEvaluate={handleEvaluate} 
                    />
                </ScrollView>
            </KeyboardAvoidingView>

            <CategoryPicker
                visible={showCategoryPicker}
                onClose={() => setShowCategoryPicker(false)}
                type={category === 'Income' ? 'income' : 'expense'}
                onSelect={(cat, sub) => {
                    setCategory(cat);
                    setSubcategory(sub);
                }}
            />

            {/* Date Picker Modal */}
            {showDatePicker && (
                <DateTimePicker
                    value={date}
                    mode="date"
                    display="default"
                    onChange={(event, selectedDate) => {
                        setShowDatePicker(false);
                        if (selectedDate) setDate(selectedDate);
                    }}
                />
            )}

            <BucketOverrideSheet
                visible={showBucketSheet}
                inheritedBucket={inheritedBucket}
                selectedOverride={bucketOverride}
                onSelect={setBucketOverride}
                onClose={() => setShowBucketSheet(false)}
            />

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
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.gray[50] },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingBottom: 20,
    },
    title: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    display: {
        height: 100,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
    },
    currency: { fontSize: Typography.size.xxxl, color: Colors.gray[400], marginRight: 4, fontFamily: Typography.family.bold },
    amount: { fontSize: 48, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    formContainer: { padding: 16 },
    row: { marginBottom: 12, flexDirection: 'row' },
    selector: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: Colors.white, padding: 16, borderRadius: Layout.radius.lg, marginRight: 8,
        ...Layout.shadows.sm,
    },
    selectorText: { marginLeft: 12, fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[800] },
    input: { padding: 16, backgroundColor: 'white', borderRadius: 16, fontSize: 16, color: '#1f2937', borderWidth: 1, borderColor: '#e5e7eb' },
    inlineError: {
        fontSize: 12,
        color: Colors.danger[600],
        fontFamily: Typography.family.medium,
        marginTop: 4,
        textAlign: 'center',
    },
    pillError: {
        fontSize: 11,
        color: Colors.danger[600],
        fontFamily: Typography.family.bold,
        marginTop: -8,
        marginBottom: 12,
        marginLeft: 16,
    },
    centerState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    errorTitle: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[700],
        textAlign: 'center',
        marginBottom: 16,
    },
    backFallbackBtn: {
        backgroundColor: Colors.primary[600],
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: Layout.radius.md,
    },
    backFallbackBtnText: {
        color: Colors.white,
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
    },
});
