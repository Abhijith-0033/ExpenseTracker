import React from 'react';
import { View, Text, Modal, StyleSheet, Pressable } from 'react-native';
import { TrendingUp, Sparkles } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { applySalaryHikeUpdate } from '../../services/salary/salaryEngine';

interface HikeDetectedSheetProps {
  visible: boolean;
  oldSalary: number;
  newSalary: number;
  hikePct: number;
  onUpdateSalaryProfile: () => void;
  onDismiss: () => void;
}

export const HikeDetectedSheet: React.FC<HikeDetectedSheetProps> = ({
  visible,
  oldSalary,
  newSalary,
  hikePct,
  onUpdateSalaryProfile,
  onDismiss,
}) => {
  const { colors, radius } = useTheme();
  const delta = newSalary - oldSalary;

  const handleConfirm = async () => {
    await applySalaryHikeUpdate(newSalary);
    onUpdateSalaryProfile();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.xl }]}
          onPress={() => {}}
        >
          <View style={[styles.iconWrap, { backgroundColor: colors.success.bg }]}>
            <TrendingUp size={26} color={colors.success[600]} />
          </View>
          <Text style={[styles.title, { color: colors.gray[900] }]}>Salary Change Detected!</Text>
          <Text style={[styles.subtitle, { color: colors.gray[600] }]}>
            {formatCurrency(oldSalary)} → {formatCurrency(newSalary)} ({hikePct >= 0 ? '+' : ''}
            {hikePct}%)
          </Text>

          <View style={[styles.tipBox, { backgroundColor: colors.primary[50], borderRadius: radius.md }]}>
            <Sparkles size={15} color={colors.primary[600]} />
            <Text style={[styles.tipText, { color: colors.primary[700] }]}>
              Smart tip: Routing {delta > 0 ? `${formatCurrency(Math.round(delta * 0.5))}` : 'extra surplus'} directly to Investments or Savings keeps lifestyle inflation low.
            </Text>
          </View>

          <View style={styles.btnRow}>
            <Pressable
              onPress={onDismiss}
              style={({ pressed }) => [
                styles.btn,
                { backgroundColor: colors.gray[100], borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.btnTextDark, { color: colors.gray[700] }]}>One-Time Bonus</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              style={({ pressed }) => [
                styles.btn,
                { backgroundColor: colors.success[600], borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.btnTextLight}>Update Base Salary</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'center', padding: 24 },
  card: { padding: 22, alignItems: 'center', gap: 10, ...Layout.shadows.lg },
  iconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, textAlign: 'center' },
  subtitle: { fontSize: 15, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], textAlign: 'center' },
  tipBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, marginTop: 4 },
  tipText: { flex: 1, fontSize: 12, fontFamily: Typography.family.medium, lineHeight: 17 },
  btnRow: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 },
  btn: { flex: 1, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  btnTextDark: { fontSize: 12, fontFamily: Typography.family.bold },
  btnTextLight: { color: '#FFFFFF', fontSize: 12, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
