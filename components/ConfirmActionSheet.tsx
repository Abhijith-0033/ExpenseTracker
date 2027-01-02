import React, { useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal,
  Animated, Dimensions, TouchableWithoutFeedback
} from 'react-native';
import { Trash2, Edit2, CheckCircle2, AlertTriangle, Info } from 'lucide-react-native';
import { Colors, Typography, Layout } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export type ConfirmActionType = 'delete' | 'edit' | 'approve' | 'warning' | 'pay' | 'info';

interface ConfirmActionSheetProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmColor?: string;
  actionType?: ConfirmActionType;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionSheet: React.FC<ConfirmActionSheetProps> = ({
  visible,
  title,
  description,
  confirmLabel,
  confirmColor,
  actionType = 'warning',
  onConfirm,
  onCancel,
}) => {
  const { colors, typography, radius, isDark } = useTheme();
  const [shouldRender, setShouldRender] = React.useState(visible);
  const shouldRenderRef = React.useRef(visible);
  const slideAnim = React.useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  const icons = React.useMemo<Record<ConfirmActionType, React.ReactNode>>(() => ({
    delete:  <Trash2 size={28} color={isDark ? colors.danger[400] : colors.danger[600]} />,
    edit:    <Edit2 size={28} color={isDark ? colors.primary[400] : colors.primary[600]} />,
    approve: <CheckCircle2 size={28} color={isDark ? colors.success[400] : colors.success[600]} />,
    warning: <AlertTriangle size={28} color={isDark ? colors.warning[400] : colors.warning[600]} />,
    pay:     <CheckCircle2 size={28} color={isDark ? colors.success[400] : colors.success[600]} />,
    info:    <Info size={28} color={isDark ? colors.primary[400] : colors.primary[600]} />,
  }), [colors, isDark]);

  const iconBg = React.useMemo<Record<ConfirmActionType, string>>(() => ({
    delete:  isDark ? 'rgba(212, 77, 77, 0.18)' : colors.danger[50],
    edit:    isDark ? `${colors.primary[500]}24` : colors.primary[50],
    approve: isDark ? 'rgba(77, 150, 111, 0.18)' : colors.success[50],
    warning: isDark ? 'rgba(207, 141, 50, 0.18)' : '#FEF9C3',
    pay:     isDark ? 'rgba(77, 150, 111, 0.18)' : colors.success[50],
    info:    isDark ? `${colors.primary[500]}24` : colors.primary[50],
  }), [colors, isDark]);

  useEffect(() => {
    if (visible) {
      shouldRenderRef.current = true;
      setShouldRender(true);
      slideAnim.stopAnimation();
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 20,
        stiffness: 200,
        useNativeDriver: true,
      }).start();
    } else if (shouldRenderRef.current) {
      slideAnim.stopAnimation();
      Animated.timing(slideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 250,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          shouldRenderRef.current = false;
          setShouldRender(false);
        }
      });
    }
  }, [visible, slideAnim]);

  if (!shouldRender) return null;

  const btnColor = confirmColor || (actionType === 'delete' ? colors.danger[600] : colors.primary[600]);

  return (
    <Modal visible={shouldRender} transparent animationType="none" statusBarTranslucent onRequestClose={onCancel}>
      <TouchableWithoutFeedback onPress={onCancel}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: colors.white, transform: [{ translateY: slideAnim }] },
        ]}
      >
        {/* Drag Handle */}
        <View style={[styles.handle, { backgroundColor: colors.gray[200] }]} />

        {/* Icon */}
        <View style={[styles.iconBox, { backgroundColor: iconBg[actionType], borderRadius: radius.lg }]}>
          {icons[actionType]}
        </View>

        {/* Title */}
        <Text style={[styles.title, { color: colors.gray[900], fontSize: typography.size.xl }]}>{title}</Text>

        {/* Description */}
        <Text style={[styles.description, { color: colors.gray[500], fontSize: typography.size.sm }]}>{description}</Text>

        {/* NOTE: This cannot be undone — shown ONLY for delete/warning */}
        {(actionType === 'delete' || actionType === 'warning') && (
          <View
            style={[
              styles.irreversibleRow,
              {
                backgroundColor: isDark ? 'rgba(212, 77, 77, 0.16)' : colors.danger[50],
                borderRadius: radius.sm,
              },
            ]}
          >
            <AlertTriangle size={12} color={isDark ? colors.danger[400] : colors.danger[500]} />
            <Text
              style={[
                styles.irreversibleText,
                {
                  color: isDark ? colors.danger[400] : colors.danger[600],
                  fontSize: typography.size.xs,
                },
              ]}
            >
              This action cannot be undone.
            </Text>
          </View>
        )}

        {/* Buttons */}
        <View style={styles.btnRow}>
          {actionType !== 'info' && (
            <TouchableOpacity
              style={[styles.cancelBtn, { backgroundColor: colors.gray[100], borderRadius: radius.lg }]}
              onPress={onCancel}
              activeOpacity={0.8}
            >
              <Text style={[styles.cancelBtnText, { color: colors.gray[700], fontSize: typography.size.md }]}>Cancel</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.confirmBtn, { backgroundColor: btnColor, borderRadius: radius.lg }]}
            onPress={onConfirm}
            activeOpacity={0.8}
          >
            <Text style={[styles.confirmBtnText, { color: '#FFFFFF', fontSize: typography.size.md }]}>{confirmLabel}</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 40,           // Safe area for bottom nav phones
    alignItems: 'center',
    ...Layout.shadows.lg,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.gray[200],
    borderRadius: 2,
    marginBottom: 24,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  irreversibleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.danger[50],
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 24,
  },
  irreversibleText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: Colors.danger[600],
  },
  btnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: Colors.gray[100],
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[700],
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.white,
  },
});
