import React from 'react';
import { Text, TextStyle, StyleProp } from 'react-native';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatAmount, getAmountColor } from '../../utils/formatUtils';

interface AmountTextProps {
    amount: number;
    type?: 'expense' | 'income' | 'transfer' | 'neutral';
    style?: StyleProp<TextStyle>;
    size?: keyof typeof Typography.size;
    weight?: keyof typeof Typography.family;
    showPrefix?: boolean;
}

export const AmountText: React.FC<AmountTextProps> = ({ 
    amount, 
    type = 'neutral', 
    style, 
    size = 'md', 
    weight = 'bold',
    showPrefix = true
}) => {
    const { colors, typography } = useTheme();
    const formattedText = showPrefix ? formatAmount(amount, type) : formatAmount(amount, 'neutral');
    const color = type === 'neutral' ? colors.gray[900] : getAmountColor(type);

    return (
        <Text style={[
            {
                fontSize: typography.size[size],
                fontFamily: typography.family[weight],
                color: color,
                fontVariant: ['tabular-nums'],
            },
            style
        ]}>
            {formattedText}
        </Text>
    );
};
