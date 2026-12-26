import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface FormSectionProps {
    title: string;
    children: React.ReactNode;
    style?: ViewStyle;
}

export const FormSection: React.FC<FormSectionProps> = ({ title, children, style }) => {
    const { colors, radius } = useTheme();
    return (
        <View style={[styles.container, style]}>
            <Text style={[styles.title, { color: colors.gray[600] }]}>{title}</Text>
            <View
                style={[
                    styles.content,
                    {
                        backgroundColor: colors.white,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.gray[200],
                    },
                ]}
            >
                {children}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: Layout.spacing.xl,
    },
    title: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        marginBottom: Layout.spacing.sm + 2,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    content: {
        ...Layout.shadows.sm,
        overflow: 'hidden',
    }
});
