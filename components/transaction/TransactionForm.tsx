import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, BackHandler, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Sparkles, Repeat, Check, SlidersHorizontal, Clock } from 'lucide-react-native';
import { format, addDays, addMonths, addYears } from 'date-fns';
import { useRouter, useFocusEffect } from 'expo-router';

// Subcomponents
import { TypeSelector, TransactionType } from './TypeSelector';
import { AmountDisplay } from './AmountDisplay';
import { AmountShortcuts } from './AmountShortcuts';
import { InlineAmountSuggestions } from './InlineAmountSuggestions';
import { RunningTotal } from './RunningTotal';
import { FieldChips } from './FieldChips';
import { FieldCompletionBar } from './FieldCompletionBar';
import { TransactionKeypad } from './TransactionKeypad';

// Sheets
import { DatePickerSheet } from './sheets/DatePickerSheet';
import { AccountPickerSheet } from './sheets/AccountPickerSheet';
import { NoteSheet } from './sheets/NoteSheet';
import { IncomeSourceSheet } from './sheets/IncomeSourceSheet';
import { SmartSuggestionsSheet } from './sheets/SmartSuggestionsSheet';
import { CategoryPicker } from '../CategoryPicker';
import { SuccessAnimation } from '../SuccessAnimation';
import { ConfirmActionSheet } from '../ConfirmActionSheet';
import { ConfirmSheet } from '../shared/ConfirmSheet';

import { Colors, Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { BucketType, getBucketMeta } from '../../constants/bucketTypes';
import { getInheritedBucketForCategoryName } from '../../services/bucketQueries';
import { BucketIcon } from '../buckets/BucketIcon';
import { BucketOverrideSheet } from '../buckets/BucketOverrideSheet';
import { evaluateMathExpression } from '../../utils/mathExpression';

export type RecurrencePeriodType = 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RecurrenceUnitType = 'days' | 'weeks' | 'months';

export interface TransactionFormProps {
  initialType: TransactionType;
  allowTypeSwitch?: boolean;

  // Data from parent
  accounts: any[];
  categories?: any[];
  incomeSources?: any[];

  // State
  display: string;
  setDisplay: (val: string | ((prev: string) => string)) => void;
  description: string;
  setDescription: (val: string) => void;
  selectedAccount?: any | null;
  setSelectedAccount?: (val: any) => void;
  fromAccount?: any | null;
  setFromAccount?: (val: any) => void;
  toAccount?: any | null;
  setToAccount?: (val: any) => void;
  category?: string;
  setCategory?: (val: string) => void;
  subcategory?: string;
  setSubcategory?: (val: string) => void;
  date: Date;
  setDate: (val: Date) => void;
  errors?: Record<string, string>;

  // Callbacks
  onSave: () => void;
  onClose: () => void;
  onTypeChange?: (type: TransactionType) => void;
  onCategorySelected?: (category: string, subcategory: string) => void;

  // Modals & Overlay state from parent
  isSubmitting?: boolean;
  showSuccess?: boolean;
  onSuccessFinish?: () => void;
  successMessage?: string;

  // Duplicate Warning State
  showDuplicateWarning?: boolean;
  duplicateTransaction?: any;
  onDuplicateCancel?: () => void;
  onDuplicateSaveAnyway?: () => void;

  // Income source
  selectedSourceIcon?: string;
  setSelectedSourceIcon?: (val: string) => void;
  incomeSubcategory?: string;
  setIncomeSubcategory?: (val: string | undefined) => void;

  // Smart suggestions
  suggestions?: any[];
  onSelectSuggestion?: (sug: any) => void;

  // Category Bucket Override (optional for single transaction)
  bucketOverride?: BucketType | null;
  setBucketOverride?: (val: BucketType | null) => void;

  // Recurring Expense State
  isRecurring?: boolean;
  setIsRecurring?: (val: boolean) => void;
  recurrencePeriod?: RecurrencePeriodType;
  setRecurrencePeriod?: (val: RecurrencePeriodType) => void;
  customRecurrenceValue?: string;
  setCustomRecurrenceValue?: (val: string) => void;
  customRecurrenceUnit?: RecurrenceUnitType;
  setCustomRecurrenceUnit?: (val: RecurrenceUnitType) => void;
}

const TYPE_COLORS: Record<TransactionType, string> = {
  expense: Colors.danger[600] || '#E03131',
  income: Colors.success[600] || '#2F9E44',
  transfer: Colors.primary[600] || '#1C7ED6',
};

const SCREEN_TINT: Record<TransactionType, string> = {
  expense: 'rgba(224, 49, 49, 0.03)',
  income: 'rgba(47, 158, 68, 0.03)',
  transfer: 'rgba(28, 126, 214, 0.03)',
};

export const TransactionForm: React.FC<TransactionFormProps> = ({
  initialType,
  allowTypeSwitch = true,
  accounts,
  categories = [],
  incomeSources = [],
  display,
  setDisplay,
  description,
  setDescription,
  selectedAccount,
  setSelectedAccount,
  fromAccount,
  setFromAccount,
  toAccount,
  setToAccount,
  category = '',
  setCategory,
  subcategory = '',
  setSubcategory,
  date,
  setDate,
  errors = {},
  onSave,
  onClose,
  onTypeChange,
  onCategorySelected,
  isSubmitting = false,
  showSuccess = false,
  onSuccessFinish,
  successMessage = 'Transaction Saved!',
  showDuplicateWarning = false,
  duplicateTransaction,
  onDuplicateCancel,
  onDuplicateSaveAnyway,
  incomeSubcategory,
  setIncomeSubcategory,
  suggestions = [],
  onSelectSuggestion,
  bucketOverride = null,
  setBucketOverride,
  isRecurring,
  setIsRecurring,
  recurrencePeriod,
  setRecurrencePeriod,
  customRecurrenceValue,
  setCustomRecurrenceValue,
  customRecurrenceUnit,
  setCustomRecurrenceUnit,
}) => {
  const router = useRouter();
  const { colors, radius, isDark } = useTheme();
  const activeType = initialType;
  const typeColor = TYPE_COLORS[activeType];

  // Recurring state (supports controlled or internal fallback)
  const [internalIsRecurring, setInternalIsRecurring] = useState(false);
  const [internalPeriod, setInternalPeriod] = useState<RecurrencePeriodType>('monthly');
  const [internalCustomValue, setInternalCustomValue] = useState('15');
  const [internalCustomUnit, setInternalCustomUnit] = useState<RecurrenceUnitType>('days');

  const recurringActive = isRecurring !== undefined ? isRecurring : internalIsRecurring;
  const setRecurringActive = setIsRecurring || setInternalIsRecurring;

  const activePeriod = recurrencePeriod !== undefined ? recurrencePeriod : internalPeriod;
  const setActivePeriod = setRecurrencePeriod || setInternalPeriod;

  const activeCustomValue = customRecurrenceValue !== undefined ? customRecurrenceValue : internalCustomValue;
  const setActiveCustomValue = setCustomRecurrenceValue || setInternalCustomValue;

  const activeCustomUnit = customRecurrenceUnit !== undefined ? customRecurrenceUnit : internalCustomUnit;
  const setActiveCustomUnit = setCustomRecurrenceUnit || setInternalCustomUnit;

  const previewRecurrenceInfo = useMemo(() => {
    const baseDate = date || new Date();
    if (activePeriod === 'weekly') {
      const nextDate = addDays(baseDate, 7);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    if (activePeriod === 'monthly') {
      const nextDate = addMonths(baseDate, 1);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    if (activePeriod === 'yearly') {
      const nextDate = addYears(baseDate, 1);
      return {
        detail: `Next bill due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
      };
    }
    const count = parseInt(activeCustomValue, 10) || 1;
    let nextDate = new Date(baseDate);
    if (activeCustomUnit === 'days') {
      nextDate = addDays(nextDate, count);
    } else if (activeCustomUnit === 'weeks') {
      nextDate = addDays(nextDate, count * 7);
    } else {
      nextDate = addMonths(nextDate, count);
    }
    const unitLabel = count === 1 
      ? (activeCustomUnit === 'days' ? 'day' : activeCustomUnit === 'weeks' ? 'week' : 'month') 
      : activeCustomUnit;
    return {
      detail: `Repeats every ${count} ${unitLabel} • Next due on ${format(nextDate, 'EEEE, MMM d, yyyy')}`,
    };
  }, [date, activePeriod, activeCustomValue, activeCustomUnit]);

  // Unsaved changes dirty state & standard ConfirmSheet modal guard
  const [showDiscardSheet, setShowDiscardSheet] = useState(false);
  const [pendingTypeSwitch, setPendingTypeSwitch] = useState<TransactionType | null>(null);
  const showDiscardSheetRef = useRef(showDiscardSheet);
  showDiscardSheetRef.current = showDiscardSheet;

  const hasAmount = useMemo(() => {
    if (!display || display.trim() === '') return false;
    if (evaluateMathExpression(display) > 0) return true;
    return /[1-9]/.test(display);
  }, [display]);

  const isDirty = useMemo(() => {
    const hasDesc = Boolean(description && description.trim().length > 0);
    // On Income screens, `category` is structurally fixed to 'Income' — do not count it as dirty input
    const hasCategory =
      activeType === 'expense' &&
      Boolean(category && category.trim() !== '' && category !== 'Other');
    const hasIncomeSub =
      activeType === 'income' &&
      Boolean(incomeSubcategory && incomeSubcategory.trim().length > 0);
    const hasRecurrence = activeType === 'expense' && Boolean(recurringActive);
    return Boolean(hasAmount || hasDesc || hasCategory || hasIncomeSub || hasRecurrence);
  }, [hasAmount, description, activeType, category, incomeSubcategory, recurringActive]);

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const handleClose = useCallback(() => {
    if (isDirtyRef.current) {
      setShowDiscardSheet(true);
    } else {
      onClose();
    }
  }, [onClose]);

  useFocusEffect(
    useCallback(() => {
      setShowDiscardSheet(false);
      const backAction = () => {
        if (showDiscardSheetRef.current) {
          setShowDiscardSheet(false);
          return true;
        }
        if (isDirtyRef.current) {
          setShowDiscardSheet(true);
          return true;
        }
        return false;
      };

      const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
      return () => {
        backHandler.remove();
        setShowDiscardSheet(false);
      };
    }, [])
  );

  const handleApplySuggestion = useCallback(
    (sug: any) => {
      if (sug?.amount !== undefined && sug?.amount !== null) {
        setDisplay(String(sug.amount));
      }
      if (onSelectSuggestion) {
        onSelectSuggestion(sug);
        return;
      }
      if (setCategory) setCategory(sug?.category || '');
      if (setSubcategory) setSubcategory(sug?.subcategory || '');
      if (sug?.accountId && accounts.length > 0 && setSelectedAccount) {
        const matchedAcc = accounts.find((a) => a.id === sug.accountId);
        if (matchedAcc) setSelectedAccount(matchedAcc);
      }
      if (sug?.description !== undefined) {
        setDescription(sug.description || '');
      }
    },
    [onSelectSuggestion, setDisplay, setCategory, setSubcategory, accounts, setSelectedAccount, setDescription]
  );

  // Sheet Visibilities
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [showFromAccountPicker, setShowFromAccountPicker] = useState(false);
  const [showToAccountPicker, setShowToAccountPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showNoteSheet, setShowNoteSheet] = useState(false);
  const [showIncomeSourceSheet, setShowIncomeSourceSheet] = useState(false);
  const [showSmartSuggestions, setShowSmartSuggestions] = useState(false);

  // Expression preview state derived from display (never stale on rapid taps)
  const hasMathOperator = useMemo(() => /[+\-*/]/.test(display), [display]);
  const activeOperator = useMemo(() => {
    const matches = display.match(/[+\-*/]/g);
    return matches ? matches[matches.length - 1] : null;
  }, [display]);
  const expressionText = useMemo(() => {
    if (!hasMathOperator) return '';
    const preview = evaluateMathExpression(display);
    return `= ₹${preview}`;
  }, [display, hasMathOperator]);

  // -------------------------------------------------------------
  // Keypad Handlers
  // -------------------------------------------------------------
  const handleKeyPress = (val: string) => {
    if (['+', '-', '*', '/'].includes(val)) {
      setDisplay((prev) => {
        if (!prev || prev === '0') return prev;
        const lastChar = prev.slice(-1);
        if (['+', '-', '*', '/'].includes(lastChar)) {
          return prev.slice(0, -1) + val;
        }
        return prev + val;
      });
      return;
    }

    if (val === '.') {
      setDisplay((prev) => {
        const segments = prev.split(/[+\-*/]/);
        const lastSeg = segments[segments.length - 1] || '';
        if (lastSeg.includes('.')) return prev;
        if (lastSeg === '') return prev + '0.';
        return prev + '.';
      });
      return;
    }

    setDisplay((prev) => {
      if (prev === '0') return val;
      return prev + val;
    });
  };

  const handleDelete = () => {
    setDisplay((prev) => {
      if (prev.length <= 1) return '0';
      return prev.slice(0, -1);
    });
  };

  const handleClear = () => {
    setDisplay('0');
  };

  const handleEvaluate = () => {
    if (hasMathOperator) {
      const evaluated = evaluateMathExpression(display);
      setDisplay(evaluated.toString());
    }
  };

  const handleSwapAccounts = React.useCallback(() => {
    if (setFromAccount && setToAccount) {
      const temp = fromAccount;
      setFromAccount(toAccount);
      setToAccount(temp);
    }
  }, [fromAccount, toAccount, setFromAccount, setToAccount]);

  // -------------------------------------------------------------
  // Validation / Completion Check
  // -------------------------------------------------------------
  const evaluatedAmount = useMemo(() => evaluateMathExpression(display), [display]);
  const isAmountValid = evaluatedAmount > 0;

  let filledCount = 0;
  let totalRequired = 3;

  if (activeType === 'expense') {
    totalRequired = 3;
    if (isAmountValid) filledCount++;
    if (selectedAccount) filledCount++;
    if (category) filledCount++;
  } else if (activeType === 'income') {
    totalRequired = 2;
    if (isAmountValid) filledCount++;
    if (selectedAccount) filledCount++;
  } else if (activeType === 'transfer') {
    totalRequired = 3;
    if (isAmountValid) filledCount++;
    if (fromAccount) filledCount++;
    if (toAccount && (!fromAccount || toAccount.id !== fromAccount.id)) filledCount++;
  }

  const canSave = filledCount >= totalRequired;

  // -------------------------------------------------------------
  // Type Switch Handler
  // -------------------------------------------------------------
  const executeTypeSwitch = (newType: TransactionType) => {
    if (onTypeChange) {
      onTypeChange(newType);
    } else {
      if (newType === 'expense') router.replace('/(tabs)/add');
      else if (newType === 'income') router.replace('/add-income');
      else if (newType === 'transfer') router.replace('/add-transfer');
    }
  };

  const handleTypeChange = (newType: TransactionType) => {
    if (newType === activeType) return;
    if (isDirtyRef.current) {
      setPendingTypeSwitch(newType);
      setShowDiscardSheet(true);
      return;
    }
    executeTypeSwitch(newType);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: isDark ? colors.gray[50] : SCREEN_TINT[activeType] }]}>
      <View style={styles.container}>
        {/* Header Row */}
        <View style={styles.header}>
          <Pressable onPress={handleClose} style={[styles.closeBtn, { backgroundColor: colors.white }]} hitSlop={10}>
            <X size={22} color={colors.gray[700]} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>
            {activeType === 'expense' ? 'Add Expense' : activeType === 'income' ? 'Add Income' : 'Transfer Money'}
          </Text>
          <Pressable
            onPress={() => setShowSmartSuggestions(true)}
            style={[styles.sparkleBtn, { backgroundColor: colors.white }]}
            hitSlop={10}
          >
            <Sparkles size={20} color={typeColor} />
          </Pressable>
        </View>

        {/* Scrollable Context (Top Section) */}
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Type Selector */}
          <TypeSelector
            activeType={activeType}
            onTypeChange={handleTypeChange}
            typeColor={typeColor}
          />

          {/* Amount Display */}
          <AmountDisplay
            display={display}
            typeColor={typeColor}
            expressionText={expressionText}
            hasError={!!errors.amount}
            errorMessage={errors.amount}
          />

          {/* Amount Shortcuts (visible when amount === 0) */}
          <AmountShortcuts
            visible={display === '0'}
            onSelect={(val) => setDisplay(val)}
          />

          {/* Smart Suggestions Bar (exact amount match - Expense only) */}
          {activeType === 'expense' && suggestions && suggestions.length > 0 && (
            <View style={styles.smartSuggestionsContainer}>
              <View style={styles.smartSuggestionsHeader}>
                <Sparkles size={13} color={typeColor} />
                <Text style={[styles.smartSuggestionsLabel, { color: typeColor }]}>
                  Suggested for ₹{display}:
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.smartSuggestionsScroll}
              >
                {suggestions.map((sug, idx) => (
                  <Pressable
                    key={idx}
                    style={[styles.smartSuggestionChip, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}
                    onPress={() => handleApplySuggestion(sug)}
                  >
                    <Text style={[styles.smartSuggestionChipText, { color: colors.gray[800] }]}>
                      {sug.category}{sug.subcategory ? ` · ${sug.subcategory}` : ''}
                    </Text>
                    {sug.accountName ? (
                      <Text style={[styles.smartSuggestionChipAccount, { color: colors.gray[500] }]}>({sug.accountName})</Text>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Inline Amount Suggestions (Expense only) */}
          {activeType === 'expense' && (
            <InlineAmountSuggestions
              display={display}
              typeColor={typeColor}
              onApplySuggestion={handleApplySuggestion}
            />
          )}

          {/* Running Total */}
          <RunningTotal
            type={activeType}
            accountBalance={fromAccount?.balance ?? selectedAccount?.balance}
          />

          {/* Field Chips */}
          <FieldChips
            type={activeType}
            typeColor={typeColor}
            date={date}
            account={selectedAccount}
            fromAccount={fromAccount}
            toAccount={toAccount}
            category={category}
            subcategory={subcategory}
            description={description}
            incomeSource={subcategory}
            incomeSubcategory={incomeSubcategory}
            errors={errors}
            onDatePress={() => setShowDatePicker(true)}
            onAccountPress={() => setShowAccountPicker(true)}
            onFromAccountPress={() => setShowFromAccountPicker(true)}
            onToAccountPress={() => setShowToAccountPicker(true)}
            onSwapAccounts={handleSwapAccounts}
            onCategoryPress={() => setShowCategoryPicker(true)}
            onNotePress={() => setShowNoteSheet(true)}
            onIncomeSourcePress={() => setShowIncomeSourceSheet(true)}
          />

          {/* Subtle Category Bucket Type Line (uncrowded secondary indicator) */}
          {activeType === 'expense' && !!category && (
            <BucketSubtleRow
              category={category}
              subcategory={subcategory}
              bucketOverride={bucketOverride}
              onChangeOverride={setBucketOverride}
            />
          )}

          {/* Recurring Expense Checkbox & Period Selector (Expense Only) */}
          {activeType === 'expense' && (
            <View style={[styles.recurringContainer, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
              <Pressable
                style={styles.recurringCheckboxRow}
                onPress={() => setRecurringActive(!recurringActive)}
                hitSlop={8}
              >
                <View
                  style={[
                    styles.checkboxBox,
                    { borderColor: colors.gray[400], backgroundColor: colors.white },
                    recurringActive && { backgroundColor: typeColor, borderColor: typeColor },
                  ]}
                >
                  {recurringActive && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.recurringTitle, { color: colors.gray[900] }]}>Recurring Expense</Text>
                  <Text style={[styles.recurringSubtitle, { color: colors.gray[500] }]}>
                    Auto-schedule in Upcoming Bills & Calendar
                  </Text>
                </View>
                <Repeat size={16} color={recurringActive ? typeColor : colors.gray[400]} />
              </Pressable>

              {recurringActive && (
                <View style={[styles.recurrencePeriodSection, { borderTopColor: colors.gray[100] }]}>
                  <Text style={[styles.recurrencePeriodLabel, { color: colors.gray[400] }]}>RECURRENCE FREQUENCY</Text>
                  <View style={styles.recurrencePillRow}>
                    {(['weekly', 'monthly', 'yearly', 'custom'] as const).map((period) => {
                      const isSelected = activePeriod === period;
                      const label =
                        period === 'weekly'
                          ? 'Weekly'
                          : period === 'monthly'
                          ? 'Monthly'
                          : period === 'yearly'
                          ? 'Yearly'
                          : 'Custom';
                      return (
                        <Pressable
                          key={period}
                          style={[
                            styles.recurrencePill,
                            { backgroundColor: colors.gray[100], borderColor: colors.gray[200] },
                            isSelected && { backgroundColor: typeColor, borderColor: typeColor },
                          ]}
                          onPress={() => setActivePeriod(period)}
                        >
                          <Text
                            style={[
                              styles.recurrencePillText,
                              { color: colors.gray[700] },
                              isSelected && { color: '#FFFFFF', fontFamily: Typography.family.bold },
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Custom Manual Recurrence Configuration */}
                  {activePeriod === 'custom' && (
                    <View style={[styles.customRecurrenceBox, { backgroundColor: colors.gray[50], borderColor: colors.gray[200] }]}>
                      <View style={styles.customRecurrenceHeader}>
                        <Text style={[styles.customRecurrenceLabel, { color: colors.gray[500] }]}>REPEAT EVERY</Text>
                        <SlidersHorizontal size={13} color={colors.gray[500]} />
                      </View>

                      <View style={styles.customInputRow}>
                        <TextInput
                          style={[styles.customNumberInput, { backgroundColor: colors.white, color: colors.gray[900], borderColor: typeColor }]}
                          value={activeCustomValue}
                          onChangeText={(t) => setActiveCustomValue(t.replace(/[^0-9]/g, ''))}
                          keyboardType="number-pad"
                          maxLength={3}
                          selectTextOnFocus
                          placeholder="15"
                          placeholderTextColor={colors.gray[400]}
                        />

                        <View style={styles.customUnitPills}>
                          {(['days', 'weeks', 'months'] as const).map((unit) => {
                            const isUnitSelected = activeCustomUnit === unit;
                            const unitLabel = unit === 'days' ? 'Days' : unit === 'weeks' ? 'Weeks' : 'Months';
                            return (
                              <Pressable
                                key={unit}
                                style={[
                                  styles.customUnitPill,
                                  { backgroundColor: colors.white, borderColor: colors.gray[200] },
                                  isUnitSelected && { backgroundColor: typeColor, borderColor: typeColor },
                                ]}
                                onPress={() => setActiveCustomUnit(unit)}
                              >
                                <Text
                                  style={[
                                    styles.customUnitPillText,
                                    { color: colors.gray[600] },
                                    isUnitSelected && { color: '#FFFFFF', fontFamily: Typography.family.bold },
                                  ]}
                                >
                                  {unitLabel}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      {/* Quick Presets */}
                      <View style={[styles.quickPresetsRow, { borderTopColor: colors.gray[200] }]}>
                        {[
                          { label: '15 Days', val: '15', unit: 'days' as const },
                          { label: '28 Days (Recharge)', val: '28', unit: 'days' as const },
                          { label: '45 Days', val: '45', unit: 'days' as const },
                          { label: '3 Months (Quarterly)', val: '3', unit: 'months' as const },
                          { label: '6 Months (Half-yearly)', val: '6', unit: 'months' as const },
                        ].map((preset) => {
                          const isMatch = activeCustomValue === preset.val && activeCustomUnit === preset.unit;
                          return (
                            <Pressable
                              key={preset.label}
                              style={[
                                styles.quickPresetChip,
                                { backgroundColor: colors.white, borderColor: colors.gray[200] },
                                isMatch && { backgroundColor: isDark ? `${colors.primary[500]}28` : Colors.primary[100], borderColor: Colors.primary[400] },
                              ]}
                              onPress={() => {
                                setActiveCustomValue(preset.val);
                                setActiveCustomUnit(preset.unit);
                              }}
                            >
                              <Text
                                style={[
                                  styles.quickPresetText,
                                  { color: colors.gray[600] },
                                  isMatch && { color: isDark ? colors.primary[300] : Colors.primary[700], fontFamily: Typography.family.bold },
                                ]}
                              >
                                {preset.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Dynamic Next Occurrence Badge */}
                  <View style={[styles.recurrencePreviewBadge, { backgroundColor: colors.gray[100] }]}>
                    <Clock size={12} color={typeColor} />
                    <Text style={[styles.recurrencePreviewText, { color: colors.gray[700] }]}>
                      {previewRecurrenceInfo.detail}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Progress / Completion Dots */}
          <FieldCompletionBar
            typeColor={typeColor}
            filledCount={filledCount}
            totalRequired={totalRequired}
          />
        </ScrollView>

        {/* Bottom Keypad */}
        <TransactionKeypad
          onPress={handleKeyPress}
          onDelete={handleDelete}
          onClear={handleClear}
          onEvaluate={handleEvaluate}
          onSubmit={() => {
            handleEvaluate();
            onSave();
          }}
          typeColor={typeColor}
          canSave={canSave}
          disabled={isSubmitting}
          activeOperator={activeOperator}
        />

        {/* ------------------------------------------------------------- */}
        {/* Sheets & Overlays */}
        {/* ------------------------------------------------------------- */}
        <DatePickerSheet
          visible={showDatePicker}
          onClose={() => setShowDatePicker(false)}
          selectedDate={date}
          onSelectDate={setDate}
          typeColor={typeColor}
        />

        {/* Account Pickers */}
        {setSelectedAccount && (
          <AccountPickerSheet
            visible={showAccountPicker}
            onClose={() => setShowAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={selectedAccount?.id}
            onSelect={setSelectedAccount}
            typeColor={typeColor}
          />
        )}

        {setFromAccount && (
          <AccountPickerSheet
            visible={showFromAccountPicker}
            onClose={() => setShowFromAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={fromAccount?.id}
            onSelect={setFromAccount}
            title="Select From Account"
            excludeAccountId={toAccount?.id}
            typeColor={typeColor}
          />
        )}

        {setToAccount && (
          <AccountPickerSheet
            visible={showToAccountPicker}
            onClose={() => setShowToAccountPicker(false)}
            accounts={accounts}
            selectedAccountId={toAccount?.id}
            onSelect={setToAccount}
            title="Select To Account"
            excludeAccountId={fromAccount?.id}
            typeColor={typeColor}
          />
        )}

        {/* Category Picker (Expense) */}
        {setCategory && setSubcategory && (
          <CategoryPicker
            visible={showCategoryPicker}
            onClose={() => setShowCategoryPicker(false)}
            onSelect={(cat, sub) => {
              if (onCategorySelected) {
                onCategorySelected(cat, sub);
              } else {
                setCategory(cat);
                setSubcategory(sub);
              }
              setShowCategoryPicker(false);
            }}
            type="expense"
          />
        )}

        {/* Note Sheet */}
        <NoteSheet
          visible={showNoteSheet}
          onClose={() => setShowNoteSheet(false)}
          value={description}
          onSave={setDescription}
          typeColor={typeColor}
        />

        {/* Income Source Sheet */}
        {setSubcategory && (
          <IncomeSourceSheet
            visible={showIncomeSourceSheet}
            onClose={() => setShowIncomeSourceSheet(false)}
            sources={incomeSources}
            selectedSource={subcategory}
            selectedSubcategory={incomeSubcategory}
            onSelect={(srcName, subName) => {
              setSubcategory(srcName);
              if (setIncomeSubcategory) setIncomeSubcategory(subName);
              setShowIncomeSourceSheet(false);
            }}
            typeColor={typeColor}
          />
        )}

        {/* Smart Suggestions Sheet */}
        <SmartSuggestionsSheet
          visible={showSmartSuggestions}
          onClose={() => setShowSmartSuggestions(false)}
          typeColor={typeColor}
          showPastRecords={activeType === 'expense'}
          onApplyAmount={(amt) => setDisplay(amt)}
          onApplySuggestion={handleApplySuggestion}
        />

        {/* Success Overlay */}
        <SuccessAnimation
          visible={showSuccess}
          onAnimationFinish={onSuccessFinish || (() => {})}
          message={successMessage}
        />

        {/* Duplicate Warning Sheet */}
        {showDuplicateWarning && onDuplicateCancel && onDuplicateSaveAnyway && (
          <ConfirmActionSheet
            visible={showDuplicateWarning}
            title="Duplicate Transaction?"
            description={`A transaction of ₹${evaluateMathExpression(display)} was recently added. Save anyway?`}
            confirmLabel="Save Anyway"
            actionType="warning"
            onConfirm={onDuplicateSaveAnyway}
            onCancel={onDuplicateCancel}
          />
        )}

        {/* Unsaved Changes Discard Confirmation Sheet (App Standard Component) */}
        <ConfirmSheet
          visible={showDiscardSheet}
          title="Discard Changes?"
          message="You have unsaved details entered. Are you sure you want to discard them?"
          confirmLabel="Discard"
          cancelLabel="Keep Editing"
          destructive={true}
          onConfirm={() => {
            const targetType = pendingTypeSwitch;
            setShowDiscardSheet(false);
            setPendingTypeSwitch(null);
            if (targetType) {
              executeTypeSwitch(targetType);
            } else {
              onClose();
            }
          }}
          onCancel={() => {
            setShowDiscardSheet(false);
            setPendingTypeSwitch(null);
          }}
        />
      </View>
    </SafeAreaView>
  );
};

interface BucketSubtleRowProps {
  category: string;
  subcategory: string;
  bucketOverride: BucketType | null;
  onChangeOverride?: (val: BucketType | null) => void;
}

const BucketSubtleRow: React.FC<BucketSubtleRowProps> = ({
  category,
  subcategory,
  bucketOverride,
  onChangeOverride,
}) => {
  const [inherited, setInherited] = useState<BucketType>('unassigned');
  const [sheetVisible, setSheetVisible] = useState(false);

  useEffect(() => {
    let active = true;
    getInheritedBucketForCategoryName(category, subcategory).then((b) => {
      if (active) setInherited(b);
    });
    return () => {
      active = false;
    };
  }, [category, subcategory]);

  const { colors } = useTheme();
  const effective = bucketOverride || inherited;
  const meta = getBucketMeta(effective);
  const isOverridden = bucketOverride !== null && bucketOverride !== inherited;

  return (
    <View style={bucketRowStyles.wrapper}>
      <Pressable
        onPress={() => onChangeOverride && setSheetVisible(true)}
        style={({ pressed }) => [bucketRowStyles.pill, pressed && { opacity: 0.75 }]}
        hitSlop={6}
      >
        <BucketIcon bucket={meta.key} size={12} color={meta.color} />
        <Text style={[bucketRowStyles.label, { color: isOverridden ? meta.color : colors.gray[500] }]}>
          Rule Bucket: {meta.label}{isOverridden ? ' (This expense only)' : ''}
        </Text>
      </Pressable>

      {onChangeOverride && (
        <BucketOverrideSheet
          visible={sheetVisible}
          inheritedBucket={inherited}
          selectedOverride={bucketOverride}
          onSelect={(val) => onChangeOverride(val)}
          onClose={() => setSheetVisible(false)}
        />
      )}
    </View>
  );
};

const bucketRowStyles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
  },
  label: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  closeBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: Colors.white,
    ...Layout.shadows.sm,
  },
  headerTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  sparkleBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: Colors.white,
    ...Layout.shadows.sm,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  smartSuggestionsContainer: {
    paddingHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
  },
  smartSuggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  smartSuggestionsLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  smartSuggestionsScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 12,
  },
  smartSuggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
    gap: 4,
  },
  smartSuggestionChipText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: Colors.gray[800],
  },
  smartSuggestionChipAccount: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
  },
  recurringContainer: {
    marginHorizontal: 16,
    marginVertical: 8,
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  recurringCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 8,
    borderWidth: 1.8,
    borderColor: Colors.gray[400],
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recurringTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  recurringSubtitle: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    marginTop: 1,
  },
  recurrencePeriodSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.gray[100],
  },
  recurrencePeriodLabel: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    color: Colors.gray[400],
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  recurrencePillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  recurrencePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  recurrencePillText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[700],
  },
  customRecurrenceBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  customRecurrenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  customRecurrenceLabel: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    color: Colors.gray[500],
    letterSpacing: 0.6,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customNumberInput: {
    width: 60,
    height: 38,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderRadius: 12,
    textAlign: 'center',
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    paddingHorizontal: 4,
  },
  customUnitPills: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  customUnitPill: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  customUnitPillText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[600],
  },
  quickPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.gray[200],
  },
  quickPresetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  quickPresetText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: Colors.gray[600],
  },
  recurrencePreviewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Colors.gray[100],
  },
  recurrencePreviewText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    flex: 1,
  },
});
