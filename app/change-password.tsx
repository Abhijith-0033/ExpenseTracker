import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Lock, ShieldAlert } from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useAuth } from '../context/AuthContext';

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
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <ShieldAlert size={24} color="#D97706" />
          </View>
          <Text style={styles.title}>Update Temporary Password</Text>
          <Text style={styles.sub}>
            Your account was provisioned with a temporary password. Please set a private password to continue.
          </Text>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.inputRow}>
            <Lock size={17} color="#64748B" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="New password (8+ chars)"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              style={styles.input}
            />
          </View>

          <View style={styles.inputRow}>
            <Lock size={17} color="#64748B" />
            <TextInput
              value={confirm}
              onChangeText={setConfirm}
              placeholder="Confirm new password"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              style={styles.input}
            />
          </View>

          <Pressable onPress={handleSave} disabled={saving} style={styles.primaryBtn}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Save Password</Text>}
          </Pressable>

          <Pressable onPress={() => signOutSafely()} style={styles.signOutBtn}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: Layout.spacing.lg },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, gap: 14, ...Layout.shadows.lg },
  iconBox: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontFamily: Typography.family.bold, color: '#0F172A' },
  sub: { fontSize: 13, fontFamily: Typography.family.regular, color: '#475569', lineHeight: 19 },
  errorBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, padding: 10, borderRadius: 10 },
  errorText: { color: '#B91C1C', fontSize: 12, fontFamily: Typography.family.medium },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  input: { flex: 1, fontSize: 14, fontFamily: Typography.family.medium, color: '#0F172A' },
  primaryBtn: { backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: Typography.family.bold },
  signOutBtn: { alignItems: 'center', paddingVertical: 6 },
  signOutText: { fontSize: 13, fontFamily: Typography.family.bold, color: '#64748B' },
});
