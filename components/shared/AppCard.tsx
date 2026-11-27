import React from 'react';
import { View, StyleSheet, Pressable, ViewStyle, StyleProp } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface AppCardProps {
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    onPress?: () => void;
    pressable?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const AppCard: React.FC<AppCardProps> = ({ children, style, onPress, pressable = false }) => {
    const { colors, radius, isDark } = useTheme();
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }]
    }));

    const handlePressIn = () => {
        scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
    };

    const handlePressOut = () => {
        scale.value = withSpring(1, { damping: 15, stiffness: 300 });
    };

    const themedSurface = {
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: isDark ? colors.gray[200] : colors.gray[200],
    };

    if (pressable || onPress) {
        return (
            <AnimatedPressable
                onPress={onPress}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                style={[styles.card, themedSurface, style, animatedStyle]}
            >
                {children}
            </AnimatedPressable>
        );
    }

    return (
        <View style={[styles.card, themedSurface, style]}>
            {children}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        padding: 16,
        ...Layout.shadows.sm,
    }
});
