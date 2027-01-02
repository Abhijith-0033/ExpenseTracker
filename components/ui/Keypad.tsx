
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { Delete, Check } from 'lucide-react-native';
import { Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface KeypadProps {
    onPress: (val: string) => void;
    onDelete: () => void;
    onSubmit: () => void;
    onClear: () => void;
    onEvaluate?: () => void;
    disabled?: boolean;
    submitColor?: string;
    submitLabel?: string;
}

export const Keypad: React.FC<KeypadProps> = ({
    onPress,
    onDelete,
    onSubmit,
    onClear,
    onEvaluate,
    disabled,
    submitColor,
    submitLabel = "Save Expense"
}) => {
    const { colors, isDark } = useTheme();
    const keys = [
        '7', '8', '9', '/',
        '4', '5', '6', '*',
        '1', '2', '3', '-',
        '.', '0', 'C', '+'
    ];

    const handlePress = (key: string) => {
        if (key === 'C') {
            onClear();
        } else {
            onPress(key);
        }
    };

    const handleDelete = () => {
        onDelete();
    };

    const handleSubmit = () => {
        onSubmit();
    };

    return (
        <View style={[styles.container, { backgroundColor: colors.white }]}>
            <View style={styles.grid}>
                {keys.map((key) => {
                    const isOp = ['/', '*', '-', '+', 'C'].includes(key);
                    return (
                        <TouchableOpacity
                            key={key}
                            style={[styles.key, isOp && { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}
                            onPress={() => handlePress(key)}
                            activeOpacity={0.6}
                        >
                            <Text style={[styles.keyText, { color: colors.gray[900] }, isOp && [styles.opKeyText, { color: colors.primary[600] }]]}>
                                {key === '/' ? '÷' : key === '*' ? '×' : key}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            <View style={styles.actionsRow}>
                <TouchableOpacity
                    style={[styles.actionKey, styles.circleActionKey, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }]}
                    onPress={handleDelete}
                    onLongPress={onClear}
                >
                    <Delete size={24} color={colors.danger[500]} />
                </TouchableOpacity>

                {onEvaluate && (
                    <TouchableOpacity
                        style={[
                            styles.actionKey,
                            styles.circleActionKey,
                            { 
                                borderColor: colors.primary[600], 
                                borderWidth: 1, 
                                backgroundColor: colors.white,
                                marginLeft: 16
                            }
                        ]}
                        onPress={onEvaluate}
                    >
                        <Text style={[styles.keyText, { color: colors.primary[600] }]}>=</Text>
                    </TouchableOpacity>
                )}

                <TouchableOpacity
                    style={[
                        styles.actionKey,
                        styles.submitKey,
                        { backgroundColor: submitColor || colors.primary[600] },
                        disabled && { backgroundColor: colors.gray[300], opacity: 0.7 }
                    ]}
                    onPress={handleSubmit}
                    disabled={disabled}
                >
                    <Text style={styles.submitText}>{submitLabel}</Text>
                    <Check size={20} color="#FFFFFF" />
                </TouchableOpacity>
            </View>
        </View>
    );
};

const windowWidth = Dimensions.get('window').width;
const keySize = (windowWidth - 48) / 4; // 4 cols, padding

const styles = StyleSheet.create({
    container: {
        padding: Layout.spacing.md,
        borderTopLeftRadius: Layout.radius.xl,
        borderTopRightRadius: Layout.radius.xl,
        ...Layout.shadows.lg,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: Layout.spacing.md,
    },
    key: {
        width: keySize,
        height: 60,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: Layout.radius.full,
        marginBottom: 12,
    },
    keyText: {
        fontSize: 24,
        fontWeight: '600',
    },
    opKeyText: {
        fontSize: 26,
        fontWeight: '700',
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    actionKey: {
        height: 60,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: Layout.radius.full,
    },
    circleActionKey: {
        width: 60,
    },
    submitKey: {
        flex: 1,
        marginLeft: 16,
        flexDirection: 'row',
        ...Layout.shadows.md,
    },
    submitText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 18,
        marginRight: 8,
    },
});
