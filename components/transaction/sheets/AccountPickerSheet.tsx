import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Wallet, Check } from 'lucide-react-native';
import { BottomSheet } from './BottomSheet';
import { Typography, Layout } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { formatCurrency } from '../../../utils/currency';

export interface AccountPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  accounts: any[];
  selectedAccountId?: number | null;
  onSelect: (account: any) => void;
  title?: string;
  excludeAccountId?: number | null;
  typeColor: string;
}

export const AccountPickerSheet: React.FC<AccountPickerSheetProps> = ({
  visible,
  onClose,
  accounts,
  selectedAccountId,
  onSelect,
  title = 'Select Account',
  excludeAccountId,
  typeColor,
}) => {
  const { colors } = useTheme();
  const filteredAccounts = excludeAccountId
    ? accounts.filter((acc) => acc.id !== excludeAccountId)
    : accounts;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} heightPercent={55}>
      <FlatList
        data={filteredAccounts}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const isSelected = item.id === selectedAccountId;
          return (
            <Pressable
              onPress={() => {
                onSelect(item);
                onClose();
              }}
              style={({ pressed }) => [
                styles.accountRow,
                { backgroundColor: colors.white, borderColor: colors.gray[100] },
                isSelected && [styles.selectedRow, { borderColor: typeColor, backgroundColor: typeColor + '0A' }],
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.iconCircle, { backgroundColor: colors.gray[100] }]}>
                <Wallet size={20} color={isSelected ? typeColor : colors.gray[500]} />
              </View>

              <View style={styles.info}>
                <Text style={[styles.name, { color: colors.gray[900] }]}>{item.name}</Text>
                <Text style={[styles.type, { color: colors.gray[400] }]}>{item.type || 'General'}</Text>
              </View>

              <View style={styles.right}>
                <Text style={[styles.balance, { color: colors.gray[900] }]}>{formatCurrency(item.balance)}</Text>
                {isSelected && (
                  <View style={[styles.checkCircle, { backgroundColor: typeColor }]}>
                    <Check size={12} color="#FFFFFF" />
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  list: {
    paddingVertical: 8,
    gap: 8,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    ...Layout.shadows.sm,
  },
  selectedRow: {
    borderWidth: 1.5,
  },
  pressed: {
    opacity: 0.8,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  type: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 8,
  },
  balance: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
