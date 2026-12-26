import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { FallbackProps } from 'react-error-boundary';

export const TabErrorFallback: React.FC<FallbackProps> = ({
    error,
    resetErrorBoundary
}) => {
    const { colors, isDark } = useTheme();
    const err = error as any;
    return (
        <View style={[styles.tabContainer, { backgroundColor: colors.gray[50] }]}>
            <View style={[styles.card, { backgroundColor: colors.white }]}>
                <AlertTriangle size={36} color={colors.danger[500]} style={styles.icon} />
                <Text style={[styles.title, { color: colors.gray[800] }]}>Section Error</Text>
                <Text style={[styles.message, { color: colors.gray[500] }]}>
                    Something went wrong while rendering this section.
                </Text>
                <Text style={[styles.errorText, { color: colors.danger[700], backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }]}>{err?.message || String(error)}</Text>
                <TouchableOpacity style={[styles.button, { backgroundColor: colors.primary[600] }]} onPress={resetErrorBoundary}>
                    <RotateCcw size={16} color="#FFFFFF" style={styles.buttonIcon} />
                    <Text style={styles.buttonText}>Try Again</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
};

export const RootErrorFallback: React.FC<FallbackProps> = ({
    error,
    resetErrorBoundary
}) => {
    const { colors } = useTheme();
    const err = error as any;
    return (
        <ScrollView contentContainerStyle={[styles.rootContainer, { backgroundColor: colors.gray[50] }]}>
            <View style={styles.rootContent}>
                <AlertTriangle size={64} color={colors.danger[500]} style={styles.rootIcon} />
                <Text style={[styles.rootTitle, { color: colors.gray[900] }]}>App Encountered an Error</Text>
                <Text style={[styles.rootMessage, { color: colors.gray[500] }]}>
                    ExpenseTracker has encountered a critical error and needs to restart.
                </Text>
                <View style={[styles.errorDetailsContainer, { backgroundColor: colors.gray[100], borderColor: colors.gray[200] }]}>
                    <Text style={[styles.errorDetailsTitle, { color: colors.gray[800] }]}>Error Details:</Text>
                    <Text style={[styles.errorDetailsText, { color: colors.danger[700] }]}>{err?.message || String(error)}</Text>
                    {err?.stack && (
                        <Text style={[styles.stackText, { color: colors.gray[400] }]} numberOfLines={8}>
                            {err.stack}
                        </Text>
                    )}
                </View>
                <TouchableOpacity style={[styles.rootButton, { backgroundColor: colors.primary[600] }]} onPress={resetErrorBoundary}>
                    <RotateCcw size={20} color="#FFFFFF" style={styles.buttonIcon} />
                    <Text style={styles.rootButtonText}>Restart Application</Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    tabContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: Layout.spacing.lg,
    },
    card: {
        width: '100%',
        borderRadius: Layout.radius.lg,
        padding: Layout.spacing.lg,
        alignItems: 'center',
        ...Layout.shadows.md,
    },
    icon: {
        marginBottom: Layout.spacing.sm,
    },
    title: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        marginBottom: Layout.spacing.xs,
    },
    message: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.regular,
        textAlign: 'center',
        marginBottom: Layout.spacing.md,
    },
    errorText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.regular,
        padding: Layout.spacing.sm,
        borderRadius: Layout.radius.sm,
        width: '100%',
        textAlign: 'center',
        marginBottom: Layout.spacing.lg,
    },
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Layout.spacing.md,
        paddingVertical: Layout.spacing.sm,
        borderRadius: Layout.radius.md,
    },
    buttonIcon: {
        marginRight: Layout.spacing.xs,
    },
    buttonText: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.medium,
        color: '#FFFFFF',
    },
    rootContainer: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: Layout.spacing.xl,
    },
    rootContent: {
        alignItems: 'center',
    },
    rootIcon: {
        marginBottom: Layout.spacing.lg,
    },
    rootTitle: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        textAlign: 'center',
        marginBottom: Layout.spacing.sm,
    },
    rootMessage: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.regular,
        textAlign: 'center',
        marginBottom: Layout.spacing.xl,
    },
    errorDetailsContainer: {
        width: '100%',
        padding: Layout.spacing.md,
        borderRadius: Layout.radius.md,
        borderWidth: 1,
        marginBottom: Layout.spacing.xl,
    },
    errorDetailsTitle: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        marginBottom: Layout.spacing.xs,
    },
    errorDetailsText: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.regular,
        marginBottom: Layout.spacing.sm,
    },
    stackText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.regular,
    },
    rootButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Layout.spacing.lg,
        paddingVertical: Layout.spacing.md,
        borderRadius: Layout.radius.lg,
        ...Layout.shadows.xl,
    },
    rootButtonText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: '#FFFFFF',
    },
});
