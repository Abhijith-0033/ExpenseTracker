import React, { useEffect } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { CheckCircle2 } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

interface SuccessAnimationProps {
  visible: boolean;
  onAnimationFinish: () => void;
  message?: string;
}

export const SuccessAnimation = ({ visible, onAnimationFinish, message = 'Success!' }: SuccessAnimationProps) => {
  const { colors, isDark } = useTheme();
  useEffect(() => {
    if (!visible) return;

    const timer = setTimeout(onAnimationFinish, 900);
    return () => clearTimeout(timer);
  }, [visible, onAnimationFinish]);

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onAnimationFinish}>
      <View style={[styles.overlay, { backgroundColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.8)' }]}>
        <Animated.View
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(180)}
          style={[styles.container, { backgroundColor: colors.white }]}
        >
          <Animated.View entering={ZoomIn.springify().damping(12)} style={styles.iconWrap}>
            <CheckCircle2 size={86} color={colors.success[600]} strokeWidth={2.5} />
          </Animated.View>
          <Text style={[styles.message, { color: colors.gray[900] }]}>{message}</Text>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  container: {
    width: 250,
    height: 250,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
  },
  iconWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: -10,
  },
});
