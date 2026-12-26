import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface SectionHeaderProps {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
    style?: ViewStyle;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ 
    title, 
    actionLabel, 
    onAction,
    style
}) => {
    const { colors, typography } = useTheme();
    return (
        <View style={[styles.container, style]}>
            <Text style={[styles.title, { color: colors.gray[900], fontSize: typography.size.lg }]}>{title}</Text>
            {actionLabel && onAction && (
                <Pressable
                    style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                    onPress={onAction}
                >
                    <Text style={[styles.actionText, { color: colors.primary[600], fontSize: typography.size.sm }]}>{actionLabel}</Text>
                    <ChevronRight size={16} color={colors.primary[600]} />
                </Pressable>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Layout.spacing.md,
    },
    title: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    actionText: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.medium,
        marginRight: 4,
    },
    pressed: {
        opacity: 0.85,
        transform: [{ scale: 0.97 }],
    },
});
