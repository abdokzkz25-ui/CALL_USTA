import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, Muted } from '../components/ui';
import { colors, radii } from '../theme';
import { updatePassword } from '../lib/demoAuth';
import { useI18n } from '../i18n';
import { supabase } from '../lib/supabase';

type Props = NativeStackScreenProps<RootStackParamList, 'ResetPassword'>;

// Reached from Settings' "Change password" row by a signed-in user, or from
// the emailed reset link (App.tsx signs the user in from the link first).
export default function ResetPasswordScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  const submit = async () => {
    setError(null);
    if (password.length < 8) {
      setError(t('resetPassword.tooShortError'));
      return;
    }
    if (password !== confirm) {
      setError(t('resetPassword.mismatchError'));
      return;
    }
    setStatus('saving');
    if (supabase) {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(t('auth.genericError'));
        setStatus('error');
        return;
      }
    } else {
      updatePassword(password);
    }
    setStatus('done');
  };

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('resetPassword.title')} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll}>
          {status === 'done' ? (
            <Muted center>{t('resetPassword.successMessage')}</Muted>
          ) : (
            <>
              <View>
                <Text style={[styles.label, { textAlign }]}>{t('resetPassword.newPassword')}</Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.line}
                  secureTextEntry
                />
              </View>
              <View>
                <Text style={[styles.label, { textAlign }]}>{t('resetPassword.confirmPassword')}</Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="••••••••"
                  placeholderTextColor={colors.line}
                  secureTextEntry
                />
              </View>

              {error && <Text style={styles.error}>{error}</Text>}

              <PrimaryButton
                label={status === 'saving' ? '…' : t('resetPassword.saveBtn')}
                onPress={submit}
                disabled={status === 'saving'}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16, flexGrow: 1 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600', marginBottom: 6 },
  input: { height: 50, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 14 },
  error: { color: '#c0392b', fontSize: 13 },
});
