import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import { BottomSheet } from './BottomSheet';
import { Typography } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';

export interface NoteSheetProps {
  visible: boolean;
  onClose: () => void;
  value: string;
  onSave: (note: string) => void;
  typeColor: string;
}

export const NoteSheet: React.FC<NoteSheetProps> = ({
  visible,
  onClose,
  value,
  onSave,
  typeColor,
}) => {
  const { colors } = useTheme();
  const [text, setText] = useState(value);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    setText(value);
  }, [value, visible]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleConfirm = () => {
    onSave(text.trim());
    onClose();
  };

  const sheetHeight = keyboardHeight > 0 ? 60 : 42;

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Add Note" heightPercent={sheetHeight}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <View style={styles.container}>
          <TextInput
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
            value={text}
            onChangeText={setText}
            placeholder="What was this for? (optional)"
            placeholderTextColor={colors.gray[400]}
            multiline
            maxLength={200}
            autoFocus
            returnKeyType="done"
            blurOnSubmit={false}
          />

          <View style={styles.footer}>
            <Text style={[styles.charCount, { color: colors.gray[400] }]}>{text.length}/200</Text>
            <Pressable
              onPress={handleConfirm}
              style={[styles.saveBtn, { backgroundColor: typeColor }]}
            >
              <Text style={styles.saveBtnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  keyboardAvoid: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingTop: 8,
    justifyContent: 'space-between',
  },
  input: {
    borderRadius: 16,
    padding: 16,
    minHeight: 100,
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    textAlignVertical: 'top',
    borderWidth: 1,
    flexShrink: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingBottom: 8,
  },
  charCount: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  saveBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.sm,
  },
});
