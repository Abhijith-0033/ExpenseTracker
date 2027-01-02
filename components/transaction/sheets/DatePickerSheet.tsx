import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import {
  subDays,
  isSameDay,
  isSameMonth,
  isAfter,
  startOfDay,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  format,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react-native';
import { BottomSheet } from './BottomSheet';
import { Typography } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';

export interface DatePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  typeColor: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const DatePickerSheet: React.FC<DatePickerSheetProps> = ({
  visible,
  onClose,
  selectedDate,
  onSelectDate,
  typeColor,
}) => {
  const { colors, isDark } = useTheme();
  const [viewMonth, setViewMonth] = useState<Date>(() => startOfMonth(selectedDate || new Date()));

  const today = useMemo(() => startOfDay(new Date()), []);
  const yesterday = useMemo(() => subDays(today, 1), [today]);
  const twoDaysAgo = useMemo(() => subDays(today, 2), [today]);

  // Always sync displayed month to the currently selected date when opening
  useEffect(() => {
    if (visible) {
      setViewMonth(startOfMonth(selectedDate || new Date()));
    }
  }, [visible, selectedDate]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [viewMonth]);

  const isNextMonthDisabled = useMemo(() => {
    const nextMonthStart = startOfMonth(addMonths(viewMonth, 1));
    return isAfter(nextMonthStart, today);
  }, [viewMonth, today]);

  const handleSelectDay = (day: Date) => {
    if (isAfter(startOfDay(day), today)) return;
    // Preserve current time-of-day only when selecting today, otherwise keep clean local date
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12, 0, 0);
    if (isSameDay(day, today)) {
      const now = new Date();
      next.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
    }
    onSelectDate(next);
    onClose();
  };

  const isTodaySelected = isSameDay(selectedDate, today);
  const isYesterdaySelected = isSameDay(selectedDate, yesterday);
  const isTwoDaysAgoSelected = isSameDay(selectedDate, twoDaysAgo);

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Select Date" heightPercent={62}>
      <View style={styles.container}>
        {/* Quick Selection Pills */}
        <View style={styles.pillsRow}>
          {[
            { label: 'Today', date: today, active: isTodaySelected },
            { label: 'Yesterday', date: yesterday, active: isYesterdaySelected },
            { label: '2 Days Ago', date: twoDaysAgo, active: isTwoDaysAgoSelected },
          ].map((item) => (
            <Pressable
              key={item.label}
              onPress={() => handleSelectDay(item.date)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: item.active }}
              style={({ pressed }) => [
                styles.pill,
                {
                  backgroundColor: item.active
                    ? typeColor
                    : isDark
                    ? colors.gray[100]
                    : colors.gray[100],
                  borderColor: item.active ? typeColor : colors.gray[200],
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: item.active ? '#FFFFFF' : colors.gray[700] },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Inline Calendar Card (no nested native popup!) */}
        <View
          style={[
            styles.calendarCard,
            {
              backgroundColor: isDark ? colors.gray[50] : '#F8FAFC',
              borderColor: colors.gray[200],
            },
          ]}
        >
          {/* Month Header */}
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() => setViewMonth((m) => subMonths(m, 1))}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={({ pressed }) => [
                styles.navBtn,
                { backgroundColor: colors.white, borderColor: colors.gray[200] },
                pressed && styles.pressed,
              ]}
              hitSlop={8}
            >
              <ChevronLeft size={18} color={colors.gray[700]} />
            </Pressable>

            <Text style={[styles.monthTitle, { color: colors.gray[900] }]}>
              {format(viewMonth, 'MMMM yyyy')}
            </Text>

            <Pressable
              onPress={() => !isNextMonthDisabled && setViewMonth((m) => addMonths(m, 1))}
              disabled={isNextMonthDisabled}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: isNextMonthDisabled }}
              style={({ pressed }) => [
                styles.navBtn,
                {
                  backgroundColor: colors.white,
                  borderColor: colors.gray[200],
                  opacity: isNextMonthDisabled ? 0.35 : 1,
                },
                pressed && !isNextMonthDisabled && styles.pressed,
              ]}
              hitSlop={8}
            >
              <ChevronRight size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          {/* Weekday Labels */}
          <View style={styles.weekdaysRow}>
            {WEEKDAYS.map((wd) => (
              <Text key={wd} style={[styles.weekdayText, { color: colors.gray[400] }]}>
                {wd}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.daysGrid}>
            {calendarDays.map((day) => {
              const inCurrentMonth = isSameMonth(day, viewMonth);
              const isFuture = isAfter(startOfDay(day), today);
              const isSelected = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, today);

              return (
                <Pressable
                  key={day.toISOString()}
                  onPress={() => handleSelectDay(day)}
                  disabled={isFuture}
                  accessibilityRole="button"
                  accessibilityLabel={format(day, 'EEEE, MMMM d, yyyy')}
                  accessibilityState={{ selected: isSelected, disabled: isFuture }}
                  style={({ pressed }) => [
                    styles.dayCell,
                    pressed && !isFuture && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.dayCircle,
                      isToday && !isSelected && {
                        borderWidth: 1.5,
                        borderColor: typeColor,
                      },
                      isSelected && { backgroundColor: typeColor },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        { color: inCurrentMonth ? colors.gray[900] : colors.gray[300] },
                        isFuture && { color: colors.gray[300], opacity: 0.45 },
                        isToday && !isSelected && { color: typeColor, fontFamily: Typography.family.bold },
                        isSelected && { color: '#FFFFFF', fontFamily: Typography.family.bold },
                      ]}
                    >
                      {format(day, 'd')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Selected Date Summary Footer */}
        <View style={styles.footerRow}>
          <View style={styles.selectedInfo}>
            <CalendarIcon size={14} color={typeColor} />
            <Text style={[styles.selectedLabel, { color: colors.gray[600] }]}>
              {format(selectedDate, 'EEE, MMM d, yyyy')}
            </Text>
          </View>

          {!isTodaySelected && (
            <Pressable
              onPress={() => setViewMonth(startOfMonth(today))}
              style={({ pressed }) => [styles.jumpTodayBtn, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Text style={[styles.jumpTodayText, { color: typeColor }]}>Jump to Today</Text>
            </Pressable>
          )}
        </View>
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingTop: 4,
    paddingBottom: 8,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  pill: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  pillText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
  calendarCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  weekdaysRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontFamily: Typography.family.bold,
    textTransform: 'uppercase',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 4,
  },
  selectedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectedLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  jumpTodayBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  jumpTodayText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
});
