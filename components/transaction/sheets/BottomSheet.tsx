import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Dimensions,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import { Typography, Layout } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  heightPercent?: number; // 0 - 100, default 55
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  heightPercent = 55,
  children,
}) => {
  const { colors } = useTheme();
  const [shouldRender, setShouldRender] = useState(visible);
  const shouldRenderRef = useRef(visible);

  const translateY = useSharedValue(SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);

  const hideSheet = () => {
    shouldRenderRef.current = false;
    setShouldRender(false);
  };

  useEffect(() => {
    if (visible) {
      shouldRenderRef.current = true;
      setShouldRender(true);
      backdropOpacity.value = withTiming(1, { duration: 180 });
      translateY.value = withSpring(0, {
        damping: 26,
        stiffness: 260,
        mass: 0.8,
      });
    } else if (shouldRenderRef.current) {
      backdropOpacity.value = withTiming(0, { duration: 170 });
      translateY.value = withTiming(SCREEN_HEIGHT, { duration: 190 }, (finished) => {
        if (finished) {
          runOnJS(hideSheet)();
        }
      });
    }
  }, [visible, translateY, backdropOpacity]);

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  if (!shouldRender) return null;

  const sheetHeight = (SCREEN_HEIGHT * heightPercent) / 100;

  return (
    <Modal
      visible={shouldRender}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
      hardwareAccelerated
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.backdrop, backdropAnimatedStyle]} />
      </TouchableWithoutFeedback>
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: colors.white, height: sheetHeight },
          sheetAnimatedStyle,
        ]}
      >
        {/* Drag Handle */}
        <View style={[styles.handle, { backgroundColor: colors.gray[200] }]} />

        {/* Title Header */}
        <View style={[styles.header, { borderBottomColor: colors.gray[100] }]}>
          <Text style={[styles.title, { color: colors.gray[900] }]}>{title}</Text>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={`Close ${title}`}
            style={[styles.closeBtn, { backgroundColor: colors.gray[100] }]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <X size={20} color={colors.gray[500]} />
          </TouchableOpacity>
        </View>

        {/* Content */}
        <View style={styles.content}>{children}</View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 24,
    ...Layout.shadows.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  content: {
    flex: 1,
    paddingTop: 8,
  },
});
