import React from 'react';
import { View, Text, StyleSheet, Pressable, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface PressableRowProps {
    leftIcon?: React.ReactNode;
    title: string;
    subtitle?: string;
    rightElement?: React.ReactNode;
    onPress?: () => void;
    showChevron?: boolean;
    style?: ViewStyle;
}

export const PressableRow: React.FC<PressableRowProps> = ({
    leftIcon,
    title,
    subtitle,
    rightElement,
    onPress,
    showChevron = true,
    style
}) => {
    const { colors } = useTheme();
    return (
        <Pressable
            style={({ pressed }) => [
                styles.container,
                { backgroundColor: colors.white, borderBottomColor: colors.gray[100] },
                pressed && onPress && styles.pressed,
                style,
            ]}
            onPress={onPress}
            disabled={!onPress}
        >
            {leftIcon && <View style={[styles.iconContainer, { backgroundColor: colors.gray[50] }]}>{leftIcon}</View>}
            
            <View style={styles.textContainer}>
                <Text style={[styles.title, { color: colors.gray[900] }]}>{title}</Text>
                {subtitle && <Text style={[styles.subtitle, { color: colors.gray[500] }]}>{subtitle}</Text>}
            </View>

            <View style={styles.rightContainer}>
                {rightElement}
                {showChevron && onPress && !rightElement && (
                    <ChevronRight size={20} color={colors.gray[400]} />
                )}
            </View>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Layout.spacing.md,
        paddingHorizontal: Layout.spacing.lg,
        borderBottomWidth: 1,
    },
    pressed: {
        opacity: 0.92,
        transform: [{ scale: 0.98 }],
    },
    iconContainer: {
        marginRight: Layout.spacing.md,
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    textContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    title: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.medium,
    },
    subtitle: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.regular,
        marginTop: 2,
    },
    rightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: Layout.spacing.sm,
    }
});
