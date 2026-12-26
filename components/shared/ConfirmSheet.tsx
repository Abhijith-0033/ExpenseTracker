import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable } from 'react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface ConfirmSheetProps {
    visible: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    destructive?: boolean;
}

export const ConfirmSheet: React.FC<ConfirmSheetProps> = ({
    visible,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    onConfirm,
    onCancel,
    destructive = false
}) => {
    const { colors, radius } = useTheme();
    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onCancel}
        >
            <Pressable style={styles.overlay} onPress={onCancel}>
                <Pressable style={[styles.sheet, { backgroundColor: colors.white, borderRadius: radius.xl }]} onPress={() => {}}>
                    <Text style={[styles.title, { color: colors.gray[900] }]}>{title}</Text>
                    <Text style={[styles.message, { color: colors.gray[600] }]}>{message}</Text>
                    
                    <View style={styles.buttonContainer}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.button,
                                { backgroundColor: colors.gray[100], borderRadius: radius.lg },
                                pressed && styles.pressed,
                            ]}
                            onPress={onCancel}
                        >
                            <Text style={[styles.cancelText, { color: colors.gray[700] }]}>{cancelLabel}</Text>
                        </Pressable>
                        <Pressable 
                            style={({ pressed }) => [
                                styles.button,
                                {
                                    backgroundColor: destructive ? colors.danger[500] : colors.primary[600],
                                    borderRadius: radius.lg,
                                },
                                pressed && styles.pressed,
                            ]} 
                            onPress={onConfirm}
                        >
                            <Text style={styles.confirmText}>{confirmLabel}</Text>
                        </Pressable>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: Layout.spacing.xl,
    },
    sheet: {
        padding: Layout.spacing.xl,
        width: '100%',
        maxWidth: 400,
        ...Layout.shadows.lg,
    },
    title: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        marginBottom: Layout.spacing.sm,
        textAlign: 'center',
    },
    message: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.regular,
        marginBottom: Layout.spacing.xl,
        textAlign: 'center',
        lineHeight: 22,
    },
    buttonContainer: {
        flexDirection: 'row',
        gap: Layout.spacing.md,
    },
    button: {
        flex: 1,
        paddingVertical: Layout.spacing.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        opacity: 0.92,
        transform: [{ scale: 0.97 }],
    },
    cancelText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
    },
    confirmText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: '#FFFFFF',
    }
});
