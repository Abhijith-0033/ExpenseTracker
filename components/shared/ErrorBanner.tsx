import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { AlertCircle, RefreshCw } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface ErrorBannerProps {
    visible: boolean;
    message: string;
    onRetry?: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ visible, message, onRetry }) => {
    const { colors, radius } = useTheme();
    if (!visible) return null;

    return (
        <View
            style={[
                styles.container,
                {
                    backgroundColor: `${colors.danger[500]}1A`,
                    borderColor: `${colors.danger[500]}33`,
                    borderRadius: radius.md,
                },
            ]}
        >
            <AlertCircle size={20} color={colors.danger[500]} />
            <Text style={[styles.message, { color: colors.danger[500] }]}>{message}</Text>
            {onRetry && (
                <Pressable
                    style={({ pressed }) => [
                        styles.retryBtn,
                        { backgroundColor: colors.white, borderRadius: radius.sm },
                        pressed && styles.pressed,
                    ]}
                    onPress={onRetry}
                >
                    <RefreshCw size={14} color={colors.danger[500]} />
                    <Text style={[styles.retryText, { color: colors.danger[500] }]}>Retry</Text>
                </Pressable>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Layout.spacing.md,
        marginBottom: Layout.spacing.md,
        borderWidth: 1,
    },
    message: {
        flex: 1,
        marginLeft: Layout.spacing.sm,
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.medium,
    },
    retryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Layout.spacing.sm,
        paddingVertical: Layout.spacing.xs + 2,
        marginLeft: Layout.spacing.sm,
    },
    pressed: {
        opacity: 0.88,
        transform: [{ scale: 0.96 }],
    },
    retryText: {
        marginLeft: 4,
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
    }
});
