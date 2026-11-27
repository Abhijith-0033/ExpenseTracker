import React from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface LoadingOverlayProps {
    visible: boolean;
    message?: string;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ visible, message = 'Loading...' }) => {
    const { colors, radius, isDark } = useTheme();
    if (!visible) return null;
    
    return (
        <View
            style={[
                styles.overlay,
                { backgroundColor: isDark ? 'rgba(15, 15, 20, 0.8)' : 'rgba(255, 255, 255, 0.8)' },
            ]}
        >
            <View style={[styles.container, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                <ActivityIndicator size="large" color={colors.primary[500]} />
                {message && <Text style={[styles.message, { color: colors.gray[700] }]}>{message}</Text>}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
    },
    container: {
        padding: Layout.spacing.xl,
        alignItems: 'center',
        ...Layout.shadows.md,
    },
    message: {
        marginTop: Layout.spacing.md,
        fontSize: Typography.size.md,
        fontFamily: Typography.family.medium,
    }
});
