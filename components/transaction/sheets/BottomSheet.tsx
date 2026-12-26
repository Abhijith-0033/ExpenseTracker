import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Dimensions,
  Animated,
} from 'react-native';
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
  const [shouldRender, setShouldRender] = React.useState(visible);
  const shouldRenderRef = React.useRef(visible);
  const translateY = React.useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  useEffect(() => {
    if (visible) {
      shouldRenderRef.current = true;
      setShouldRender(true);
      translateY.stopAnimation();
      Animated.spring(translateY, {
        toValue: 0,
        damping: 24,
        stiffness: 220,
        useNativeDriver: true,
      }).start();
    } else if (shouldRenderRef.current) {
      translateY.stopAnimation();
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 220,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          shouldRenderRef.current = false;
          setShouldRender(false);
        }
      });
    }
  }, [visible, translateY]);

  if (!shouldRender) return null;

  const sheetHeight = (SCREEN_HEIGHT * heightPercent) / 100;

  return (
    <Modal visible={shouldRender} transparent animationType="none" statusBarTranslucent onRequestClose={onClose} hardwareAccelerated>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: colors.white, height: sheetHeight, transform: [{ translateY }] },
        ]}
      >
        {/* Drag Handle */}
        <View style={[styles.handle, { backgroundColor: colors.gray[200] }]} />

        {/* Title Header */}
        <View style={[styles.header, { borderBottomColor: colors.gray[100] }]}>
          <Text style={[styles.title, { color: colors.gray[900] }]}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.gray[100] }]} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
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
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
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
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 16,
  },
  content: {
    flex: 1,
    paddingTop: 12,
  },
});
