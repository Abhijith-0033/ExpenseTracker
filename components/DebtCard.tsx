import React from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { CheckCircle2, Clock, Trash2, TrendingDown, TrendingUp } from 'lucide-react-native';
import { Layout } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency } from '../utils/currency';
import { formatDistanceToNow } from 'date-fns';
import { Debt } from '../services/database';

interface DebtCardProps {
  item: Debt;
  onPress: () => void;
  onIncrease: () => void;
  onReduce: () => void;
  onSettle?: () => void;
  onDelete: () => void;
}

export const DebtCard: React.FC<DebtCardProps> = ({
  item,
  onPress,
  onIncrease,
  onReduce,
  onSettle,
  onDelete,
}) => {
  const { colors, radius } = useTheme();
  const isDebt = item.type === 'debt';
  const isSettled = (item.amount ?? 0) <= 0;
  const color = isSettled
    ? colors.success[600]
    : isDebt
      ? colors.danger[500]
      : colors.success[500];
  const bg = isSettled
    ? `${colors.success[500]}16`
    : isDebt
      ? `${colors.danger[500]}14`
      : `${colors.success[500]}14`;

  const renderRightActions = () => (
    <View style={styles.actionsContainer}>
      {!isSettled && (
        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: color }]} onPress={onReduce}>
          <TrendingDown size={20} color="white" />
          <Text style={styles.actionText}>{isDebt ? 'Pay' : 'Receive'}</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[
          styles.actionBtn,
          { backgroundColor: isDebt ? colors.success[500] : colors.danger[500] },
        ]}
        onPress={onIncrease}
      >
        <TrendingUp size={20} color="white" />
        <Text style={styles.actionText}>{isDebt ? 'Borrow+' : 'Lend+'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.actionBtn, { backgroundColor: colors.gray[200] }]}
        onPress={onDelete}
      >
        <Trash2 size={20} color={colors.gray[600]} />
      </TouchableOpacity>
    </View>
  );

  return (
    <Swipeable renderRightActions={renderRightActions}>
      <Pressable
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.white, borderRadius: radius.lg },
          pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] },
        ]}
        onPress={onPress}
      >
        <View style={[styles.iconContainer, { backgroundColor: bg }]}>
          {isSettled ? (
            <CheckCircle2 size={24} color={colors.success[600]} />
          ) : isDebt ? (
            <TrendingDown size={24} color={color} />
          ) : (
            <TrendingUp size={24} color={color} />
          )}
        </View>

        <View style={styles.details}>
          <View style={styles.header}>
            <Text style={[styles.name, { color: colors.gray[900] }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.amount, { color }]}>
              {isSettled ? 'Settled' : formatCurrency(item.amount)}
            </Text>
          </View>

          <View style={styles.footer}>
            <View style={styles.timeContainer}>
              <Clock size={12} color={colors.gray[400]} />
              <Text style={[styles.timeText, { color: colors.gray[500] }]}>
                {item.last_updated ? `${formatDistanceToNow(item.last_updated)} ago` : 'Just now'}
              </Text>
            </View>

            {!isSettled && onSettle ? (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  onSettle();
                }}
                style={({ pressed }) => [
                  styles.settleChip,
                  {
                    backgroundColor: `${colors.success[500]}16`,
                    borderColor: `${colors.success[500]}40`,
                    borderRadius: radius.full,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <CheckCircle2 size={12} color={colors.success[600]} />
                <Text style={[styles.settleChipText, { color: colors.success[600] }]}>
                  Settle
                </Text>
              </Pressable>
            ) : item.notes ? (
              <Text style={[styles.notes, { color: colors.gray[400] }]} numberOfLines={1}>
                {item.notes}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Swipeable>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    ...Layout.shadows.sm,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  details: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 12,
    marginLeft: 4,
  },
  notes: {
    fontSize: 12,
    maxWidth: 140,
  },
  settleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
  },
  settleChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    marginLeft: 12,
  },
  actionBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 70,
    height: '100%',
    marginLeft: 4,
    borderRadius: 12,
  },
  actionText: {
    color: 'white',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
  },
});
