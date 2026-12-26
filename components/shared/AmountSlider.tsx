import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { sliderRatioToAmount } from '../../utils/debtUtils';

export interface AmountSliderProps {
  value: number;
  maxAmount: number;
  onChange: (nextAmount: number) => void;
  accentColor?: string;
  label?: string;
}

const THUMB_SIZE = 24;
const PRESET_PERCENTAGES = [0.25, 0.5, 0.75, 1] as const;

/**
 * Interactive horizontal drag bar + quick percentage chips for selecting
 * an amount strictly within [0, maxAmount].
 */
export const AmountSlider: React.FC<AmountSliderProps> = ({
  value,
  maxAmount,
  onChange,
  accentColor,
  label = 'Drag to adjust amount',
}) => {
  const { colors, radius } = useTheme();
  const safeMax = Math.max(0, maxAmount);
  const effectiveAccent = accentColor || colors.primary[600];

  const [trackWidth, setTrackWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const trackWidthRef = useRef(0);
  const startRatioRef = useRef(0);
  const maxRef = useRef(safeMax);
  maxRef.current = safeMax;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const clampedValue = Math.max(0, Math.min(safeMax, Number.isFinite(value) ? value : 0));
  const ratio = safeMax > 0 ? clampedValue / safeMax : 0;
  const pct = Math.round(ratio * 100);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => maxRef.current > 0,
        onMoveShouldSetPanResponder: () => maxRef.current > 0,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const w = trackWidthRef.current;
          if (w <= 0 || maxRef.current <= 0) return;
          setIsDragging(true);
          const localX = Math.max(0, Math.min(w, evt.nativeEvent.locationX));
          const nextRatio = localX / w;
          startRatioRef.current = nextRatio;
          onChangeRef.current(sliderRatioToAmount(nextRatio, maxRef.current));
        },
        onPanResponderMove: (_evt, gestureState) => {
          const w = trackWidthRef.current;
          if (w <= 0 || maxRef.current <= 0) return;
          const nextRatio = Math.max(0, Math.min(1, startRatioRef.current + gestureState.dx / w));
          onChangeRef.current(sliderRatioToAmount(nextRatio, maxRef.current));
        },
        onPanResponderRelease: () => {
          setIsDragging(false);
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
        },
      }),
    []
  );

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    trackWidthRef.current = width;
    setTrackWidth(width);
  };

  const thumbLeft =
    trackWidth > 0
      ? Math.max(0, Math.min(trackWidth - THUMB_SIZE, ratio * trackWidth - THUMB_SIZE / 2))
      : 0;

  return (
    <View style={[styles.wrapper, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: colors.gray[600] }]}>{label}</Text>
        <View style={[styles.pctPill, { backgroundColor: `${effectiveAccent}18`, borderRadius: radius.full }]}>
          <Text style={[styles.pctText, { color: effectiveAccent }]}>
            {pct === 100 && safeMax > 0 ? '100% · Full' : `${pct}%`}
          </Text>
        </View>
      </View>

      {/* Interactive Scrubbing Track */}
      <View
        style={styles.touchArea}
        onLayout={handleTrackLayout}
        {...panResponder.panHandlers}
      >
        <View style={[styles.track, { backgroundColor: colors.gray[200] }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${Math.min(100, Math.max(0, ratio * 100))}%`,
                backgroundColor: effectiveAccent,
              },
            ]}
          />
        </View>

        {trackWidth > 0 && (
          <View
            pointerEvents="none"
            style={[
              styles.thumb,
              {
                left: thumbLeft,
                backgroundColor: colors.white,
                borderColor: effectiveAccent,
                transform: [{ scale: isDragging ? 1.18 : 1 }],
                shadowColor: effectiveAccent,
              },
            ]}
          >
            <View style={[styles.thumbInner, { backgroundColor: effectiveAccent }]} />
          </View>
        )}
      </View>

      <View style={styles.scaleRow}>
        <Text style={[styles.scaleText, { color: colors.gray[400] }]}>{formatCurrency(0)}</Text>
        <Text style={[styles.scaleText, { color: colors.gray[500] }]}>
          Max {formatCurrency(safeMax)}
        </Text>
      </View>

      {/* Quick Fraction Presets */}
      <View style={styles.presetRow}>
        {PRESET_PERCENTAGES.map((fraction) => {
          const presetVal =
            fraction === 1
              ? safeMax
              : Math.min(safeMax, Math.round(safeMax * fraction));
          const isSelected = safeMax > 0 && Math.abs(clampedValue - presetVal) < 0.01;
          return (
            <Pressable
              key={fraction}
              disabled={safeMax <= 0}
              onPress={() => onChange(presetVal)}
              style={({ pressed }) => [
                styles.presetChip,
                {
                  backgroundColor: isSelected ? effectiveAccent : colors.white,
                  borderColor: isSelected ? effectiveAccent : colors.gray[200],
                  borderRadius: radius.full,
                },
                pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
              ]}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: isSelected ? '#FFFFFF' : colors.gray[700] },
                ]}
              >
                {fraction === 1 ? 'Full' : `${fraction * 100}%`}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    padding: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  pctPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pctText: {
    fontSize: 11,
    fontWeight: '700',
  },
  touchArea: {
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  track: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  thumbInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 10,
  },
  scaleText: {
    fontSize: 11,
    fontWeight: '500',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderWidth: 1,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
