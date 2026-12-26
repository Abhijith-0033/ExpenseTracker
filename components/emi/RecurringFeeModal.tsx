import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { FormField } from '../FormField';

interface RecurringFeeModalProps {
  visible: boolean;
  onClose: () => void;
  onAddFee: (fee: { fee_name: string; amount: number; frequency: 'monthly' | 'quarterly' | 'annually' | 'once' }) => void;
}

export const RecurringFeeModal: React.FC<RecurringFeeModalProps> = ({
  visible,
  onClose,
  onAddFee,
}) => {
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const [feeName, setFeeName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<'monthly' | 'quarterly' | 'annually' | 'once'>('monthly');

  const handleSave = () => {
    const parsedAmount = parseFloat(amount);
    if (!feeName.trim() || isNaN(parsedAmount) || parsedAmount <= 0) {
      return;
    }
    onAddFee({
      fee_name: feeName.trim(),
      amount: parsedAmount,
      frequency,
    });
    setFeeName('');
    setAmount('');
    setFrequency('monthly');
    onClose();
  };

  const frequencies: ('monthly' | 'quarterly' | 'annually' | 'once')[] = [
    'monthly',
    'quarterly',
    'annually',
    'once',
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Recurring Fee / Charge</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
          </View>

          <FormField
            label="Fee Name"
            value={feeName}
            onChangeText={setFeeName}
            placeholder="e.g. Service Charge, Loan Insurance"
            required
          />

          <FormField
            label="Amount (₹)"
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            keyboardType="decimal-pad"
            required
          />

          <Text style={styles.fieldLabel}>Frequency</Text>
          <View style={styles.freqContainer}>
            {frequencies.map((freq) => (
              <TouchableOpacity
                key={freq}
                style={[
                  styles.freqOption,
                  frequency === freq && styles.freqOptionSelected,
                ]}
                onPress={() => setFrequency(freq)}
              >
                <Text
                  style={[
                    styles.freqText,
                    frequency === freq && styles.freqTextSelected,
                  ]}
                >
                  {freq.charAt(0).toUpperCase() + freq.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Text style={styles.saveBtnText}>Add Fee</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: Layout.radius.xl,
    borderTopRightRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    paddingBottom: Layout.spacing.xxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.lg,
  },
  modalTitle: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  modalCloseText: {
    fontSize: Typography.size.lg,
    color: colors.gray[500],
    fontFamily: Typography.family.medium,
  },
  fieldLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[700],
    marginBottom: Layout.spacing.sm,
  },
  freqContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.sm,
    marginBottom: Layout.spacing.xl,
  },
  freqOption: {
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
    backgroundColor: colors.gray[50],
  },
  freqOptionSelected: {
    backgroundColor: colors.primary[600],
    borderColor: colors.primary[600],
  },
  freqText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[700],
  },
  freqTextSelected: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
  },
  saveBtn: {
    backgroundColor: colors.primary[600],
    paddingVertical: Layout.spacing.md,
    borderRadius: Layout.radius.md,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
});
