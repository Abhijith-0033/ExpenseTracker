import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import { Mail, Lock, ShieldCheck, ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const OTP_LENGTH = 8;

type AuthMode =
  | 'sign_in'
  | 'sign_up'
  | 'verify_signup_otp'
  | 'forgot_password'
  | 'verify_reset_otp'
  | 'set_new_password';

type OtpVisualStatus = 'idle' | 'error' | 'success';

export default function AuthScreen() {
  const { colors, radius } = useTheme();
  const { signIn, signUp, verifyEmailOtp, resendSignupOtp, requestPasswordReset, updatePassword } = useAuth();

  const [mode, setMode] = useState<AuthMode>('sign_in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpStatus, setOtpStatus] = useState<OtpVisualStatus>('idle');
  const [otpFocused, setOtpFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const otpInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleOtpChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    setOtp(cleaned);
    if (otpStatus !== 'idle') setOtpStatus('idle');
    if (error) setError(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setInfo(null);

    if (mode === 'sign_in') {
      if (!validateEmail(email)) return setError('Enter a valid email address.');
      if (password.length < 6) return setError('Password must be at least 6 characters.');
      setSubmitting(true);
      const res = await signIn(email, password);
      setSubmitting(false);
      if (res.error) setError(res.error);
      return;
    }

    if (mode === 'sign_up') {
      if (!validateEmail(email)) return setError('Enter a valid email address.');
      if (password.length < 8) return setError('Use a strong password of at least 8 characters.');
      if (password !== confirmPassword) return setError('Passwords do not match.');
      setSubmitting(true);
      const res = await signUp(email, password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsOtp) {
        setOtp('');
        setOtpStatus('idle');
        setResendCooldown(60);
        setInfo(`We sent a verification code to ${email.trim().toLowerCase()}.`);
        setMode('verify_signup_otp');
        setTimeout(() => otpInputRef.current?.focus(), 200);
      }
      return;
    }

    if (mode === 'verify_signup_otp') {
      if (otp.trim().length < 6) {
        setOtpStatus('error');
        return setError('Enter the verification code sent to your email.');
      }
      setSubmitting(true);
      const res = await verifyEmailOtp(email, otp, 'signup');
      setSubmitting(false);
      if (res.error) {
        setOtpStatus('error');
        setError(res.error);
        return;
      }
      setOtpStatus('success');
      return;
    }

    if (mode === 'forgot_password') {
      if (!validateEmail(email)) return setError('Enter the email registered with your account.');
      setSubmitting(true);
      const res = await requestPasswordReset(email);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      setOtp('');
      setOtpStatus('idle');
      setResendCooldown(60);
      setInfo(`Recovery code sent to ${email.trim().toLowerCase()}.`);
      setMode('verify_reset_otp');
      setTimeout(() => otpInputRef.current?.focus(), 200);
      return;
    }

    if (mode === 'verify_reset_otp') {
      if (otp.trim().length < 6) {
        setOtpStatus('error');
        return setError('Enter the recovery code sent to your email.');
      }
      setSubmitting(true);
      const res = await verifyEmailOtp(email, otp, 'recovery');
      setSubmitting(false);
      if (res.error) {
        setOtpStatus('error');
        setError(res.error);
        return;
      }
      setOtpStatus('success');
      setInfo('Code verified!');
      setTimeout(() => {
        setPassword('');
        setConfirmPassword('');
        setOtpStatus('idle');
        setInfo(null);
        setMode('set_new_password');
      }, 1100);
      return;
    }

    if (mode === 'set_new_password') {
      if (password.length < 8) return setError('Use a password of at least 8 characters.');
      if (password !== confirmPassword) return setError('Passwords do not match.');
      setSubmitting(true);
      const res = await updatePassword(password);
      setSubmitting(false);
      if (res.error) setError(res.error);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setOtpStatus('idle');
    setSubmitting(true);
    const res =
      mode === 'verify_reset_otp'
        ? await requestPasswordReset(email)
        : await resendSignupOtp(email);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
    } else {
      setResendCooldown(60);
      setInfo('A new verification code has been sent.');
    }
  };

  const isOtpMode = mode === 'verify_signup_otp' || mode === 'verify_reset_otp';

  const heading =
    mode === 'sign_in'
      ? 'Sign in to Gastos'
      : mode === 'sign_up'
        ? 'Create your account'
        : mode === 'verify_signup_otp'
          ? 'Verify your email'
          : mode === 'forgot_password'
            ? 'Reset password'
            : mode === 'verify_reset_otp'
              ? 'Enter recovery code'
              : 'Choose a new password';

  const buttonLabel =
    mode === 'sign_in'
      ? 'Sign In'
      : mode === 'sign_up'
        ? 'Send Verification Code'
        : isOtpMode
          ? otpStatus === 'success'
            ? 'Verified!'
            : 'Verify Code'
          : mode === 'forgot_password'
            ? 'Send Recovery Code'
            : 'Update Password';

  return (
    <LinearGradient colors={['#141522', '#1E2235', '#141522']} style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.brandBlock}>
              <View style={styles.brandBadge}>
                <ShieldCheck size={28} color="#38BDF8" />
              </View>
              <Text style={styles.brandTitle}>Gastos</Text>
              <Text style={styles.brandSub}>
                Offline-first expense tracker synced across all your devices
              </Text>
            </View>

            <View style={[styles.card, { borderRadius: radius.xl }]}>
              {mode !== 'sign_in' && (
                <Pressable
                  onPress={() => {
                    setError(null);
                    setInfo(null);
                    setOtpStatus('idle');
                    setMode('sign_in');
                  }}
                  style={styles.backRow}
                >
                  <ArrowLeft size={16} color={colors.gray[600]} />
                  <Text style={styles.backText}>Back to Sign In</Text>
                </Pressable>
              )}

              <Text style={styles.heading}>{heading}</Text>

              {info && (
                <View style={otpStatus === 'success' ? styles.successBox : styles.infoBox}>
                  <Text style={otpStatus === 'success' ? styles.successText : styles.infoText}>
                    {info}
                  </Text>
                </View>
              )}
              {error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {(mode === 'sign_in' || mode === 'sign_up' || mode === 'forgot_password') && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Email</Text>
                  <View style={styles.inputRow}>
                    <Mail size={17} color="#64748B" />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      placeholderTextColor="#94A3B8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                    />
                  </View>
                </View>
              )}

              {isOtpMode && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Verification Code (8 Digits)</Text>

                  <Pressable
                    onPress={() => otpInputRef.current?.focus()}
                    style={styles.otpBoxesRow}
                  >
                    {Array.from({ length: OTP_LENGTH }).map((_, idx) => {
                      const char = otp[idx] || '';
                      const isActive = otpFocused && idx === Math.min(otp.length, OTP_LENGTH - 1);
                      const boxBorderColor =
                        otpStatus === 'success'
                          ? '#16A34A'
                          : otpStatus === 'error'
                            ? '#DC2626'
                            : isActive
                              ? '#2563EB'
                              : char
                                ? '#64748B'
                                : '#CBD5E1';
                      const boxBg =
                        otpStatus === 'success'
                          ? '#F0FDF4'
                          : otpStatus === 'error'
                            ? '#FEF2F2'
                            : '#F8FAFC';

                      return (
                        <View
                          key={idx}
                          style={[
                            styles.otpBox,
                            { borderColor: boxBorderColor, backgroundColor: boxBg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.otpBoxText,
                              otpStatus === 'success' && { color: '#15803D' },
                              otpStatus === 'error' && { color: '#B91C1C' },
                            ]}
                          >
                            {char}
                          </Text>
                        </View>
                      );
                    })}

                    <TextInput
                      ref={otpInputRef}
                      value={otp}
                      onChangeText={handleOtpChange}
                      onFocus={() => setOtpFocused(true)}
                      onBlur={() => setOtpFocused(false)}
                      keyboardType="number-pad"
                      maxLength={OTP_LENGTH}
                      autoComplete="one-time-code"
                      textContentType="oneTimeCode"
                      caretHidden
                      style={styles.hiddenOtpInput}
                    />
                  </Pressable>

                  {otpStatus === 'success' && (
                    <View style={styles.tickWrap}>
                      <LottieView
                        source={require('../assets/animations/check-mark.json')}
                        autoPlay
                        loop={false}
                        style={styles.tickAnim}
                      />
                    </View>
                  )}

                  {otpStatus !== 'success' && (
                    <Pressable
                      onPress={handleResend}
                      disabled={resendCooldown > 0 || submitting}
                      style={styles.resendBtn}
                    >
                      <Text style={[styles.resendText, resendCooldown > 0 && { color: '#94A3B8' }]}>
                        {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {(mode === 'sign_in' || mode === 'sign_up' || mode === 'set_new_password') && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>
                    {mode === 'set_new_password' ? 'New Password' : 'Password'}
                  </Text>
                  <View style={styles.inputRow}>
                    <Lock size={17} color="#64748B" />
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      style={styles.input}
                    />
                    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                      {showPassword ? <Eye size={17} color="#64748B" /> : <EyeOff size={17} color="#64748B" />}
                    </Pressable>
                  </View>
                </View>
              )}

              {(mode === 'sign_up' || mode === 'set_new_password') && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Confirm Password</Text>
                  <View style={styles.inputRow}>
                    <Lock size={17} color="#64748B" />
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="••••••••"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      style={styles.input}
                    />
                  </View>
                </View>
              )}

              <Pressable
                onPress={handleSubmit}
                disabled={submitting || otpStatus === 'success'}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  otpStatus === 'success' && { backgroundColor: '#16A34A' },
                  pressed && styles.pressed,
                  submitting && { opacity: 0.7 },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>{buttonLabel}</Text>
                )}
              </Pressable>

              {mode === 'sign_in' && (
                <View style={styles.linksRow}>
                  <Pressable onPress={() => { setError(null); setInfo(null); setMode('forgot_password'); }}>
                    <Text style={styles.linkText}>Forgot password?</Text>
                  </Pressable>
                  <Pressable onPress={() => { setError(null); setInfo(null); setMode('sign_up'); }}>
                    <Text style={styles.linkBold}>Create account</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: Layout.spacing.lg, gap: 22 },
  brandBlock: { alignItems: 'center', gap: 8 },
  brandBadge: { width: 58, height: 58, borderRadius: 18, backgroundColor: 'rgba(56,189,248,0.14)', alignItems: 'center', justifyContent: 'center' },
  brandTitle: { color: '#FFFFFF', fontSize: 28, fontFamily: Typography.family.bold },
  brandSub: { color: 'rgba(255,255,255,0.68)', fontSize: 13, fontFamily: Typography.family.regular, textAlign: 'center', maxWidth: 280 },
  card: { backgroundColor: '#FFFFFF', padding: 20, gap: 14, ...Layout.shadows.lg },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  backText: { fontSize: 12, fontFamily: Typography.family.bold, color: '#475569' },
  heading: { fontSize: 20, fontFamily: Typography.family.bold, color: '#0F172A' },
  infoBox: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, padding: 10, borderRadius: 10 },
  infoText: { color: '#1E40AF', fontSize: 12, fontFamily: Typography.family.medium },
  successBox: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', borderWidth: 1, padding: 10, borderRadius: 10 },
  successText: { color: '#15803D', fontSize: 12, fontFamily: Typography.family.bold },
  errorBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, padding: 10, borderRadius: 10 },
  errorText: { color: '#B91C1C', fontSize: 12, fontFamily: Typography.family.medium },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontFamily: Typography.family.bold, color: '#334155' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 8 },
  input: { flex: 1, fontSize: 14, fontFamily: Typography.family.medium, color: '#0F172A' },
  otpBoxesRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, position: 'relative' },
  otpBox: { flex: 1, height: 48, borderWidth: 2, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  otpBoxText: { fontSize: 18, fontFamily: Typography.family.bold, color: '#0F172A' },
  hiddenOtpInput: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  tickWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 4 },
  tickAnim: { width: 64, height: 64 },
  resendBtn: { alignSelf: 'flex-end', paddingTop: 2 },
  resendText: { fontSize: 12, fontFamily: Typography.family.bold, color: '#2563EB' },
  primaryBtn: { backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: Typography.family.bold },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  linkText: { fontSize: 13, fontFamily: Typography.family.medium, color: '#64748B' },
  linkBold: { fontSize: 13, fontFamily: Typography.family.bold, color: '#2563EB' },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
});
