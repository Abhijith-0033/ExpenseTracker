import React from 'react';
import {
  Modal as RNModal,
  View,
  Text,
  Pressable,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { Elevation, getDesignTokens, Radius, Spacing, TouchTarget, TypeScale } from '../../theme/tokens';

export interface DSModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<DSModalProps> = ({
  visible,
  onClose,
  title,
  description,
  children,
  footer,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={[styles.backdrop, { backgroundColor: tokens.overlay }]} />
        </TouchableWithoutFeedback>

        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[TypeScale.h3, styles.title, { color: tokens.textPrimary }]}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={`Close ${title}`}
              style={styles.closeBtn}
              hitSlop={8}
            >
              <X size={20} color={tokens.textSecondary} />
            </Pressable>
          </View>

          {description ? (
            <Text style={[TypeScale.body, styles.description, { color: tokens.textSecondary }]}>
              {description}
            </Text>
          ) : null}

          {children ? <View style={styles.body}>{children}</View> : null}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </RNModal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    ...Elevation.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
  },
  closeBtn: {
    minWidth: TouchTarget.compact,
    minHeight: TouchTarget.compact,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  description: {
    marginTop: Spacing.sm,
  },
  body: {
    marginTop: Spacing.base,
  },
  footer: {
    marginTop: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },
});
