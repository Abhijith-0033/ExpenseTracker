
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, Alert, Modal, Switch, ScrollView } from 'react-native';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../context/AppContext';
import { saveCategories, CategoryNode } from '../services/database';
import { Plus, X, Trash2 } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { BucketType, getBucketMeta } from '../constants/bucketTypes';
import { ROUTES } from '../constants/routes';
import { getBucketReviewBannerState, BucketReviewBannerState } from '../services/bucketAutoSuggest';
import { ActiveRuleBucketsContext, getActiveRuleBucketsContext } from '../services/salary/salaryEngine';
import { BucketIcon } from '../components/buckets/BucketIcon';
import { BucketPickerGrid } from '../components/buckets/BucketPickerGrid';
import { ReviewCategoryTypesView } from '../components/buckets/ReviewCategoryTypesView';
import { useTheme } from '../context/ThemeContext';
import { ConfirmActionSheet, ConfirmActionType } from '../components/ConfirmActionSheet';

const cloneCategories = (cats: CategoryNode[]): CategoryNode[] =>
    cats.map((cat) => ({
        ...cat,
        subcategories: [...cat.subcategories],
        subcategory_settings: cat.subcategory_settings
            ? Object.fromEntries(
                  Object.entries(cat.subcategory_settings).map(([k, v]) => [k, { ...v }])
              )
            : undefined,
    }));

export default function ManageCategoriesScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ tab?: string }>();
    const { categories, refreshData } = useApp();
    const { colors, radius } = useTheme();
    const [activeTab, setActiveTab] = useState<'categories' | 'review'>(
        params.tab === 'review' ? 'review' : 'categories'
    );
    const [modalVisible, setModalVisible] = useState(false);

    // Form
    const [newCatName, setNewCatName] = useState('');
    const [parentCat, setParentCat] = useState<string | null>(null); // If null, adding/editing root category. If set, adding subcategory.
    const [editingCatId, setEditingCatId] = useState<string | null>(null);
    const [editingSubName, setEditingSubName] = useState<string | null>(null);
    const [isRepetitive, setIsRepetitive] = useState(false);
    const [defaultValidity, setDefaultValidity] = useState('28');
    const [selectedBucket, setSelectedBucket] = useState<BucketType | null>(null);
    const [ruleCtx, setRuleCtx] = useState<ActiveRuleBucketsContext>({
        hasActiveRule: false,
        ruleSetId: null,
        ruleSetName: null,
        allowedBuckets: [],
    });
    const [bannerState, setBannerState] = useState<BucketReviewBannerState>({
        showBanner: false,
        suggestedCount: 0,
        unassignedCount: 0,
        outOfRuleCount: 0,
        suggestedIds: [],
    });

    useEffect(() => {
        if (params.tab === 'review') {
            setActiveTab('review');
        }
    }, [params.tab]);

    const loadBannerState = useCallback(async () => {
        const [state, ctx] = await Promise.all([
            getBucketReviewBannerState(),
            getActiveRuleBucketsContext(),
        ]);
        setBannerState(state);
        setRuleCtx(ctx);
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadBannerState();
        }, [loadBannerState, categories])
    );

    const [confirmSheet, setConfirmSheet] = useState<{
        title: string;
        description: string;
        confirmLabel: string;
        actionType: ConfirmActionType;
        onConfirm: () => void;
    } | null>(null);

    const requestSave = () => {
        if (!newCatName.trim()) return;
        if (editingCatId || editingSubName) {
            setConfirmSheet({
                title: 'Save Changes?',
                description: 'Are you sure you want to save these changes?',
                confirmLabel: 'Edit',
                actionType: 'edit',
                onConfirm: () => {
                    setConfirmSheet(null);
                    handleSave();
                }
            });
        } else {
            handleSave();
        }
    };

    const handleSave = async () => {
        if (!newCatName.trim()) return;

        const updatedCats = cloneCategories(categories);

        if (editingCatId) {
            // Edit existing category
            const cat = updatedCats.find(c => c.id === editingCatId);
            if (cat) {
                cat.name = newCatName;
                cat.is_recurring = isRepetitive;
                cat.default_validity = isRepetitive ? parseInt(defaultValidity) : undefined;
                cat.bucket_type = selectedBucket;
            }
        } else if (parentCat) {
            // Add or Edit subcategory
            const parent = updatedCats.find(c => c.name === parentCat);
            if (parent) {
                if (editingSubName) {
                    // Edit existing sub
                    const idx = parent.subcategories.indexOf(editingSubName);
                    if (idx !== -1) {
                        parent.subcategories[idx] = newCatName;

                        // Update settings map if name changed or settings set
                        if (!parent.subcategory_settings) parent.subcategory_settings = {};

                        // If name changed, move settings
                        if (editingSubName !== newCatName && parent.subcategory_settings[editingSubName]) {
                            parent.subcategory_settings[newCatName] = parent.subcategory_settings[editingSubName];
                            delete parent.subcategory_settings[editingSubName];
                        }

                        parent.subcategory_settings[newCatName] = {
                            is_recurring: isRepetitive,
                            default_validity: isRepetitive ? parseInt(defaultValidity) : undefined,
                            bucket_type: selectedBucket,
                        };
                    }
                } else {
                    // Add new sub
                    if (!parent.subcategories.includes(newCatName)) {
                        parent.subcategories.push(newCatName);
                        if (!parent.subcategory_settings) parent.subcategory_settings = {};
                        parent.subcategory_settings[newCatName] = {
                            is_recurring: isRepetitive,
                            default_validity: isRepetitive ? parseInt(defaultValidity) : undefined,
                            bucket_type: selectedBucket,
                        };
                    } else {
                        Alert.alert('Duplicate', 'Subcategory already exists');
                        return;
                    }
                }
            }
        } else {
            // Add root category
            if (!updatedCats.some(c => c.name === newCatName)) {
                updatedCats.push({
                    id: Date.now().toString(),
                    name: newCatName,
                    subcategories: [],
                    is_recurring: isRepetitive,
                    default_validity: isRepetitive ? parseInt(defaultValidity) : undefined,
                    bucket_type: selectedBucket,
                });
            } else {
                Alert.alert('Duplicate', 'Category already exists');
                return;
            }
        }

        try {
            await saveCategories(updatedCats);
            await refreshData();
            await loadBannerState();
            setModalVisible(false);
            setNewCatName('');
            setEditingCatId(null);
            setEditingSubName(null);
            setIsRepetitive(false);
            setDefaultValidity('28');
            setSelectedBucket(null);
        } catch (_e) {
            Alert.alert('Error', 'Failed to save');
        }
    };

    const handleDelete = async (catName: string, subName?: string) => {
        const updatedCats = cloneCategories(categories);
        if (subName) {
            const parent = updatedCats.find(c => c.name === catName);
            if (parent) {
                parent.subcategories = parent.subcategories.filter(s => s !== subName);
                if (parent.subcategory_settings) delete parent.subcategory_settings[subName];
            }
        } else {
            const idx = updatedCats.findIndex(c => c.name === catName);
            if (idx !== -1) updatedCats.splice(idx, 1);
        }
        try {
            await saveCategories(updatedCats);
            await refreshData();
            await loadBannerState();
        } catch (_e) {
            Alert.alert('Error', 'Failed to delete category');
        }
    };

    const requestDelete = (catName: string, subName?: string) => {
        setConfirmSheet({
            title: `Delete ${subName || catName}?`,
            description: 'This action cannot be undone.',
            confirmLabel: 'Delete',
            actionType: 'delete',
            onConfirm: () => {
                setConfirmSheet(null);
                handleDelete(catName, subName);
            }
        });
    };

    const reviewPendingCount =
        bannerState.unassignedCount + bannerState.outOfRuleCount + bannerState.suggestedCount;

    return (
        <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
            <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
                <Text style={[styles.title, { color: colors.gray[900] }]}>Categories</Text>
                {activeTab === 'categories' ? (
                    <Pressable
                        onPress={() => {
                            setParentCat(null);
                            setEditingCatId(null);
                            setEditingSubName(null);
                            setNewCatName('');
                            setSelectedBucket(null);
                            setModalVisible(true);
                        }}
                        style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.primary[50] }, pressed && styles.pressed]}
                    >
                        <Text style={[styles.addBtnText, { color: colors.primary[600] }]}>+ New Category</Text>
                    </Pressable>
                ) : (
                    <View style={{ width: 90 }} />
                )}
            </View>

            {/* 2-Tab Switcher: Categories | Review Category Types */}
            <View style={[styles.tabBarWrap, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
                <View style={[styles.tabBar, { backgroundColor: colors.gray[100], borderRadius: radius.full }]}>
                    <Pressable
                        onPress={() => setActiveTab('categories')}
                        style={({ pressed }) => [
                            styles.tabItem,
                            { backgroundColor: activeTab === 'categories' ? colors.white : 'transparent', borderRadius: radius.full },
                            activeTab === 'categories' && Layout.shadows.sm,
                            pressed && { opacity: 0.9 },
                        ]}
                    >
                        <Text style={[styles.tabText, { color: activeTab === 'categories' ? colors.primary[600] : colors.gray[600] }]}>
                            Categories
                        </Text>
                    </Pressable>

                    <Pressable
                        onPress={() => setActiveTab('review')}
                        style={({ pressed }) => [
                            styles.tabItem,
                            { backgroundColor: activeTab === 'review' ? colors.white : 'transparent', borderRadius: radius.full },
                            activeTab === 'review' && Layout.shadows.sm,
                            pressed && { opacity: 0.9 },
                        ]}
                    >
                        <View style={styles.tabBadgeRow}>
                            <Text style={[styles.tabText, { color: activeTab === 'review' ? colors.primary[600] : colors.gray[600] }]}>
                                Review Types
                            </Text>
                            {reviewPendingCount > 0 && (
                                <View style={[styles.tabBadge, { backgroundColor: colors.warning[500] }]}>
                                    <Text style={styles.tabBadgeText}>{reviewPendingCount}</Text>
                                </View>
                            )}
                        </View>
                    </Pressable>
                </View>
            </View>

            {activeTab === 'review' ? (
                <ReviewCategoryTypesView onStatusChange={loadBannerState} />
            ) : (
            <FlatList
                data={categories}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16 }}
                renderItem={({ item }) => {
                    const catBucket = getBucketMeta(item.bucket_type);
                    return (
                    <View style={[styles.catCard, { backgroundColor: colors.white }]}>
                        <View style={styles.catHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 }}>
                                <Text style={[styles.catTitle, { color: colors.gray[900] }]} numberOfLines={1}>{item.name}</Text>
                                <View style={[styles.bucketPill, { backgroundColor: `${catBucket.color}1A` }]}>
                                    <BucketIcon bucket={catBucket.key} size={11} color={catBucket.color} />
                                    <Text style={[styles.bucketPillText, { color: catBucket.color }]}>
                                        {catBucket.shortLabel}
                                    </Text>
                                </View>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Pressable
                                    onPress={() => {
                                        setParentCat(item.name);
                                        setEditingCatId(null);
                                        setEditingSubName(null);
                                        setNewCatName('');
                                        setSelectedBucket(null);
                                        setModalVisible(true);
                                    }}
                                    style={({ pressed }) => [{ marginRight: 16 }, pressed && styles.pressed]}
                                >
                                    <Plus size={20} color={colors.primary[600]} />
                                </Pressable>
                                <Pressable
                                    onPress={() => {
                                        setEditingCatId(item.id);
                                        setNewCatName(item.name);
                                        setIsRepetitive(!!item.is_recurring);
                                        setDefaultValidity(item.default_validity?.toString() || '28');
                                        setSelectedBucket((item.bucket_type as BucketType) ?? null);
                                        setParentCat(null);
                                        setModalVisible(true);
                                    }}
                                    style={({ pressed }) => [{ marginRight: 16 }, pressed && styles.pressed]}
                                >
                                    <Text style={{ color: colors.primary[600], fontFamily: Typography.family.bold, fontSize: Typography.size.sm }}>Edit</Text>
                                </Pressable>
                                <Pressable onPress={() => requestDelete(item.name)} style={({ pressed }) => [pressed && styles.pressed]}>
                                    <Trash2 size={20} color={colors.danger[500] || '#ef4444'} />
                                </Pressable>
                            </View>
                        </View>
                        {item.subcategories.map((sub, idx) => {
                            const subSetting = item.subcategory_settings?.[sub];
                            const effectiveSubBucket = subSetting?.bucket_type || item.bucket_type;
                            const subBucketMeta = getBucketMeta(effectiveSubBucket);
                            const isOverridden = Boolean(subSetting?.bucket_type);
                            return (
                                <View key={idx} style={styles.subCol}>
                                    <View style={styles.subRow}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                            <Text style={[styles.subText, { color: colors.gray[600] }]}>{sub}</Text>
                                            <View style={[styles.subBucketPill, { backgroundColor: isOverridden ? `${subBucketMeta.color}1A` : colors.gray[100] }]}>
                                                <Text style={[styles.subBucketText, { color: isOverridden ? subBucketMeta.color : colors.gray[500] }]}>
                                                    {subBucketMeta.shortLabel}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <Pressable
                                                onPress={() => {
                                                    setEditingSubName(sub);
                                                    setNewCatName(sub);
                                                    setParentCat(item.name);
                                                    setIsRepetitive(!!subSetting?.is_recurring);
                                                    setDefaultValidity(subSetting?.default_validity?.toString() || '28');
                                                    setSelectedBucket((subSetting?.bucket_type as BucketType) ?? null);
                                                    setModalVisible(true);
                                                }}
                                                style={({ pressed }) => [{ marginRight: 12 }, pressed && styles.pressed]}
                                            >
                                                <Text style={{ color: colors.primary[600], fontFamily: Typography.family.medium, fontSize: Typography.size.xs }}>Edit</Text>
                                            </Pressable>
                                            <Pressable onPress={() => requestDelete(item.name, sub)} style={({ pressed }) => [pressed && styles.pressed]}>
                                                <X size={16} color={colors.gray[400] || '#9ca3af'} />
                                            </Pressable>
                                        </View>
                                    </View>
                                    {subSetting && (subSetting.is_recurring) && (
                                        <View style={styles.subBadgeRow}>
                                            <View style={[styles.repetitiveBadge, { backgroundColor: colors.primary[50], paddingVertical: 2 }]}>
                                                <Text style={[styles.badgeText, { color: colors.primary[600], fontSize: 11 }]}>
                                                    Repetitive ({subSetting.default_validity}d)
                                                </Text>
                                            </View>
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                        {item.is_recurring && (
                            <View style={styles.badgeRow}>
                                <View style={[styles.repetitiveBadge, { backgroundColor: colors.primary[50] }]}>
                                    <Text style={[styles.badgeText, { color: colors.primary[600] }]}>Repetitive ({item.default_validity} days)</Text>
                                </View>
                            </View>
                        )}
                    </View>
                    );
                }}
            />
            )}

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.white }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>
                                {editingCatId ? `Edit ${newCatName}` : editingSubName ? `Edit ${editingSubName}` : parentCat ? `Add Subcategory to ${parentCat}` : 'New Category'}
                            </Text>
                            <Pressable onPress={() => {
                                setModalVisible(false);
                                setEditingCatId(null);
                                setEditingSubName(null);
                                setNewCatName('');
                                setSelectedBucket(null);
                            }}>
                                <X size={24} color={colors.gray[600] || '#333'} />
                            </Pressable>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
                            <TextInput
                                placeholder="Name"
                                placeholderTextColor={colors.gray[400]}
                                value={newCatName}
                                onChangeText={setNewCatName}
                                style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                                autoFocus
                            />

                            <Text style={[styles.pickerHeading, { color: colors.gray[700] }]}>Salary Rule Bucket</Text>
                            <BucketPickerGrid
                                selectedBucket={selectedBucket}
                                allowInherit={!!parentCat}
                                inheritFromBucket={(categories.find(c => c.name === parentCat)?.bucket_type as BucketType) ?? 'unassigned'}
                                hasActiveRule={ruleCtx.hasActiveRule}
                                allowedBuckets={ruleCtx.allowedBuckets}
                                onNavigateToRules={() => {
                                    setModalVisible(false);
                                    router.push(ROUTES.SALARY_RULES as any);
                                }}
                                onSelect={setSelectedBucket}
                            />

                            <View style={[styles.switchRow, { marginTop: 12 }]}>
                                <Text style={[styles.switchLabel, { color: colors.gray[600] }]}>
                                    {parentCat ? "Override repetitive behavior?" : "Is this a repetitive expense?"}
                                </Text>
                                <Switch
                                    value={isRepetitive}
                                    onValueChange={setIsRepetitive}
                                    trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
                                    thumbColor={isRepetitive ? colors.primary[600] : colors.gray[100]}
                                />
                            </View>

                            {isRepetitive && (
                                <View style={styles.validityInputRow}>
                                    <Text style={[styles.validityLabel, { color: colors.gray[500] }]}>Default Validity (Days):</Text>
                                    <TextInput
                                        value={defaultValidity}
                                        onChangeText={setDefaultValidity}
                                        keyboardType="numeric"
                                        style={[styles.smallInput, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                                    />
                                </View>
                            )}
                        </ScrollView>

                        <Pressable
                            style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary[600] }, pressed && styles.pressed]}
                            onPress={requestSave}
                        >
                            <Text style={styles.saveText}>Save</Text>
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
        backgroundColor: Colors.primary[50],
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: Layout.radius.md,
    },
    addBtnText: {
        color: Colors.primary[600],
        fontFamily: Typography.family.bold,
    },
    catCard: {
        marginBottom: 20,
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.lg,
        padding: 12,
        ...Layout.shadows.sm,
    },
    catHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    catTitle: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    subRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 8,
        paddingLeft: 12,
        borderTopWidth: 1,
        borderTopColor: Colors.gray[100],
    },
    subText: {
        fontSize: Typography.size.sm,
        color: Colors.gray[600],
        fontFamily: Typography.family.medium,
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
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        marginBottom: 8,
    },
    switchLabel: {
        fontSize: Typography.size.md,
        color: Colors.gray[600],
        fontFamily: Typography.family.medium,
    },
    validityInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    validityLabel: {
        fontSize: Typography.size.sm,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
    },
    smallInput: {
        backgroundColor: Colors.gray[50],
        padding: 12,
        borderRadius: Layout.radius.lg,
        width: 80,
        textAlign: 'center',
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
        borderWidth: 1,
        borderColor: Colors.gray[100],
    },
    badgeRow: {
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: Colors.gray[100],
        marginTop: 4,
    },
    repetitiveBadge: {
        backgroundColor: Colors.primary[50],
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: Layout.radius.sm,
        alignSelf: 'flex-start',
    },
    badgeText: {
        color: Colors.primary[600],
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
    },
    subCol: {
        borderTopWidth: 1,
        borderTopColor: Colors.gray[100],
    },
    subBadgeRow: {
        paddingLeft: 12,
        paddingBottom: 8,
    },
    tabBarWrap: {
        paddingHorizontal: 16,
        paddingBottom: 12,
        paddingTop: 4,
        borderBottomWidth: 1,
    },
    tabBar: {
        flexDirection: 'row',
        padding: 4,
        gap: 4,
    },
    tabItem: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabText: {
        fontSize: 13,
        fontFamily: Typography.family.bold,
    },
    tabBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    tabBadge: {
        minWidth: 18,
        height: 18,
        borderRadius: 8,
        paddingHorizontal: 4,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabBadgeText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontFamily: Typography.family.bold,
    },
    bucketPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    bucketPillText: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
    },
    subBucketPill: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
    },
    subBucketText: {
        fontSize: 11,
        fontFamily: Typography.family.medium,
    },
    pickerHeading: {
        fontSize: 13,
        fontFamily: Typography.family.bold,
        marginBottom: 8,
    },
    pressed: {
        opacity: 0.9,
        transform: [{ scale: 0.97 }],
    },
});
