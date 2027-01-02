import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Lock, ShieldAlert } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Input } from '../components/design-system';
import { LightTokens, Radius, Spacing, TypeScale } from '../theme/tokens';

export default function ChangePasswordScreen() {
  const { updatePassword, signOutSafely } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setSaving(true);
    const res = await updatePassword(password);
    setSaving(false);
    if (res.error) setError(res.error);
  };

  return (
    <LinearGradient colors={['#141522', '#1E2235']} style={styles.flex}>
      <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
        <Card variant="elevated" padding="lg" style={styles.card}>
          <View style={styles.iconBox}>
            <ShieldAlert size={24} color={LightTokens.warning} />
          </View>
          <Text style={[TypeScale.h2, { color: LightTokens.textPrimary }]}>
            Update Temporary Password
          </Text>
          <Text style={[TypeScale.body, { color: LightTokens.textSecondary }]}>
            Your account was provisioned with a temporary password. Please set a private password to continue.
          </Text>

          {error ? (
            <View
              accessibilityLiveRegion="polite"
              style={styles.errorBox}
            >
              <Text style={[TypeScale.caption, { color: LightTokens.onDangerSoft }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <Input
            label="New Password"
            value={password}
            onChangeText={setPassword}
            placeholder="New password (8+ chars)"
            secureTextEntry
            autoCapitalize="none"
            required
            leftAdornment={<Lock size={16} color={LightTokens.textMuted} />}
            containerStyle={styles.fieldSpacing}
          />

          <Input
            label="Confirm New Password"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="Confirm new password"
            secureTextEntry
            autoCapitalize="none"
            required
            leftAdornment={<Lock size={16} color={LightTokens.textMuted} />}
            containerStyle={styles.fieldSpacing}
          />

          <Button
            title="Save Password"
            onPress={handleSave}
            loading={saving}
            fullWidth
            variant="primary"
          />

          <Button
            title="Sign out"
            onPress={() => signOutSafely()}
            variant="ghost"
            fullWidth
          />
        </Card>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    gap: Spacing.md,
    borderRadius: Radius.xl,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: LightTokens.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    backgroundColor: LightTokens.dangerSoft,
    borderColor: LightTokens.danger,
    borderWidth: 1,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  fieldSpacing: {
    marginBottom: 0,
  },
});
