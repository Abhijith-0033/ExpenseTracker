import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, Platform } from 'react-native';
import { Colors, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { BlurView } from 'expo-blur';

interface CardProps {
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    variant?: 'default' | 'elevated' | 'outlined' | 'glass';
}

export const Card: React.FC<CardProps> = ({ children, style, variant = 'elevated' }) => {
    const { colors, radius, isDark } = useTheme();
    const isGlass = variant === 'glass';

    const renderContent = () => (
        <View style={[
            styles.base,
            { backgroundColor: colors.white, borderRadius: radius.lg },
            variant === 'outlined' && [styles.outlined, { borderColor: colors.gray[200] }],
            variant === 'elevated' && styles.elevated,
            isGlass && (isDark
                ? [styles.glassBase, { backgroundColor: 'rgba(28, 28, 38, 0.78)', borderColor: 'rgba(255, 255, 255, 0.12)' }]
                : styles.glassBase),
            style
        ]}>
            {children}
        </View>
    );

    if (isGlass && Platform.OS === 'ios') {
        return (
            <BlurView
                intensity={20}
                tint={isDark ? 'dark' : 'light'}
                style={[
                    styles.glassWrapper,
                    { borderRadius: radius.lg },
                    isDark && { borderColor: 'rgba(255, 255, 255, 0.14)' },
                    style,
                ]}
            >
                {children}
            </BlurView>
        );
    }

    return renderContent();
};

const styles = StyleSheet.create({
    base: {
        borderRadius: Layout.radius.lg,
        padding: Layout.spacing.md,
        backgroundColor: Colors.white,
        marginVertical: 6,
    },
    elevated: {
        ...Layout.shadows.sm,
    },
    outlined: {
        borderWidth: 1,
        borderColor: Colors.gray[200],
    },
    glassBase: {
        backgroundColor: 'rgba(255, 255, 255, 0.7)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.3)',
        ...Layout.shadows.md,
    },
    glassWrapper: {
        borderRadius: Layout.radius.lg,
        padding: Layout.spacing.md,
        marginVertical: 6,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.5)',
        ...Layout.shadows.sm,
    },
    default: {
        // Just background and radius
    }
});
