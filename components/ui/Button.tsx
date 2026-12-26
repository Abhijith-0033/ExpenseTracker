
import React from 'react';
import { Text, StyleSheet, ActivityIndicator, ViewStyle, TextStyle , Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface ButtonProps {
    onPress: () => void;
    title: string;
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    loading?: boolean;
    style?: ViewStyle;
    containerStyle?: ViewStyle;
    textStyle?: TextStyle;
    icon?: React.ReactNode;
    disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
    onPress,
    title,
    variant = 'primary',
    loading = false,
    style,
    containerStyle,
    textStyle,
    icon,
    disabled = false
}) => {
    const { colors } = useTheme();
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const handlePressIn = () => {
        scale.value = withSpring(0.96);
    };

    const handlePressOut = () => {
        scale.value = withSpring(1);
    };

    const getBackgroundColor = () => {
        switch (variant) {
            case 'primary': return colors.primary[600];
            case 'secondary': return colors.gray[100];
            case 'danger': return colors.danger[500];
            case 'ghost': return 'transparent';
            default: return colors.primary[600];
        }
    };

    const getTextColor = () => {
        if (variant === 'secondary') return colors.gray[800];
        if (variant === 'ghost') return colors.primary[600];
        return '#FFFFFF';
    };

    return (
        <Pressable
            onPress={onPress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={loading || disabled}
            style={[containerStyle]}
        >
            <Animated.View style={[
                styles.button,
                { backgroundColor: getBackgroundColor() },
                variant === 'primary' && Layout.shadows.md, // Shadow for primary
                style,
                animatedStyle
            ]}>
                {loading ? (
                    <ActivityIndicator color={getTextColor()} />
                ) : (
                    <>
                        {icon && icon}
                        <Text style={[
                            styles.text, 
                            { color: getTextColor(), marginLeft: icon ? 8 : 0 },
                            textStyle
                        ]}>
                            {title}
                        </Text>
                    </>
                )}
            </Animated.View>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    button: {
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: Layout.radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        minHeight: 52,
    },
    text: {
        fontSize: 16,
        fontFamily: Typography.family.bold,
        letterSpacing: 0.5,
    },
});

