import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { RootStackParamList } from '../navigation/types';
import { Screen, Card, PrimaryButton } from '../components/ui';
import { Check, Star } from '../components/Icon';
import { Bump, PopIn, Ripple, Rise } from '../components/Motion';
import { colors, radii } from '../theme';
import { jobsRepository, QuoteView } from '../data/jobsRepository';
import { paymentState, driverAccount, lineItemI18nKey } from '../data/fixtures';
import { describeIssue } from '../data/issues';
import { buildReceiptHtml } from '../lib/receiptHtml';
import { useI18n, localeFor } from '../i18n';
import { formatTRY } from '../lib/money';
import { notify } from '../components/Toast';

type Props = NativeStackScreenProps<RootStackParamList, 'Invoice'>;

export default function InvoiceScreen({ navigation }: Props) {
  const { t, isRTL, lang } = useI18n();
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [rating, setRating] = useState(4);
  const [note, setNote] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    jobsRepository.getQuote().then(setQuote);
  }, []);

  const issue = quote ? describeIssue(t, quote.categoryId, quote.subissueId, quote.description) : null;

  const downloadReceipt = async () => {
    if (!issue || !quote) return;
    setGenerating(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildReceiptHtml(t, quote, issue.summary, isRTL, lang), base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: t('invoice.receiptDialogTitle') });
      } else {
        Alert.alert(t('invoice.receiptSavedTitle'), t('invoice.receiptSavedBody', { uri }));
      }
    } catch (e) {
      Alert.alert(t('invoice.receiptErrorTitle'), String(e));
    } finally {
      setGenerating(false);
    }
  };

  const submitRating = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await jobsRepository.submitReview(rating, note.trim() || null);
      navigation.navigate('Home');
    } catch {
      notify(t('auth.genericError'));
    } finally {
      setSubmitting(false);
    }
  };

  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  if (!quote || !issue) {
    return (
      <Screen navigation={navigation}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentDark} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.doneWrap}>
          <Ripple size={64} count={2} duration={1200} scaleTo={2.4} loop={false} />
          <PopIn style={styles.doneIcon}>
            <Check size={30} color="#fff" />
          </PopIn>
        </View>
        <Rise i={3}>
          <Text style={styles.doneTitle}>{t('invoice.jobCompleted')}</Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            {new Date().toLocaleDateString(localeFor(lang), { month: 'short', day: 'numeric', year: 'numeric' })}
          </Text>
        </Rise>

        <Rise i={4}><Card>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.lineBold}>{quote.mechanicName}</Text>
            <Text />
          </View>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={[styles.muted, { flex: 1, textAlign }]}>{issue.summary}</Text>
          </View>
          {quote.lineItems.map((li) => (
            <View key={li.key} style={[styles.line, isRTL && styles.rowReverse]}>
              <Text style={styles.lineText}>{t(lineItemI18nKey[li.key] ?? li.key)}</Text>
              <Text style={styles.lineText}>{formatTRY(li.amount)}</Text>
            </View>
          ))}
          <View style={[styles.total, isRTL && styles.rowReverse]}>
            <Text style={styles.totalText}>{t('invoice.totalPaid')}</Text>
            <Text style={styles.totalText}>{formatTRY(quote.total)}</Text>
          </View>
        </Card></Rise>

        {paymentState.method === 'fleet' && (
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            {t('invoice.fleetCopyNote', { fleet: driverAccount.fleetName || t('common.yourFleetLower') })}
          </Text>
        )}

        <View>
          <Text style={[styles.sigLabel, { textAlign }]}>{t('invoice.digitalSignature')}</Text>
          <View style={styles.sigBox}>
            <Text style={styles.muted}>{t('invoice.signedOnCompletion')}</Text>
          </View>
        </View>

        <Pressable style={[styles.linkRow, isRTL && styles.rowReverse]} onPress={downloadReceipt} disabled={generating}>
          {generating && <ActivityIndicator size="small" color={colors.accent} />}
          <Text style={styles.link}>{generating ? t('invoice.generatingPdf') : t('invoice.downloadReceipt')}</Text>
        </Pressable>

        <Rise i={6} style={styles.rateSection}>
          <Text style={styles.rateTitle}>{t('invoice.rateMechanic', { name: quote.mechanicName })}</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setRating(n)} hitSlop={6}>
                <Bump trigger={n <= rating}>
                  <Star size={28} filled={n <= rating} color={n <= rating ? colors.accentDark : colors.line} />
                </Bump>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={[styles.noteField, { textAlign, color: colors.ink }]}
            value={note}
            onChangeText={setNote}
            placeholder={t('invoice.leaveNote')}
            placeholderTextColor={colors.muted}
            maxLength={500}
            multiline
          />
          <Pressable style={[styles.favRow, isRTL && styles.rowReverse]} onPress={() => setFavorite((f) => !f)}>
            <View style={[styles.checkbox, favorite && styles.checkboxChecked]} />
            <Text style={styles.muted}>{t('invoice.favoriteMechanic')}</Text>
          </Pressable>
        </Rise>

        <PrimaryButton label={t('invoice.submitRating')} onPress={submitRating} disabled={submitting} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 40, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  doneWrap: { width: 64, height: 64, alignSelf: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { textAlign: 'center', fontWeight: '700', fontSize: 18, color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  lineBold: { fontWeight: '700', color: colors.ink },
  lineText: { fontSize: 14, color: colors.ink },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
  totalText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  sigLabel: { color: colors.muted, fontSize: 13, marginBottom: 6 },
  sigBox: { height: 60, borderWidth: 2.5, borderColor: colors.line, borderStyle: 'dashed', borderRadius: radii.md, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  link: { textAlign: 'center', textDecorationLine: 'underline', fontSize: 13, color: colors.accent },
  rateSection: { borderTopWidth: 2, borderColor: colors.panelLine, paddingTop: 16, gap: 12 },
  rateTitle: { textAlign: 'center', fontWeight: '700', color: colors.ink },
  stars: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  noteField: { height: 64, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 10 },
  favRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: { width: 18, height: 18, borderWidth: 2, borderColor: colors.ink, borderRadius: 5 },
  checkboxChecked: { backgroundColor: colors.accent },
});
