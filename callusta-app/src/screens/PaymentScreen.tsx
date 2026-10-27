import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton } from '../components/ui';
import { Lock } from '../components/Icon';
import { Bump, Rise } from '../components/Motion';
import { colors, radii } from '../theme';
import { jobsRepository, QuoteView } from '../data/jobsRepository';
import { paymentMethodIds, driverAccount, lineItemI18nKey } from '../data/fixtures';
import { describeIssue } from '../data/issues';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

type Props = NativeStackScreenProps<RootStackParamList, 'Payment'>;

const methodLabelKey: Record<string, { label: string; sub: string }> = {
  card: { label: 'payment.cardLabel', sub: 'payment.cardSub' },
  comcheck: { label: 'payment.comcheckLabel', sub: 'payment.comcheckSub' },
  fleet: { label: 'payment.fleetLabel', sub: 'payment.fleetSub' },
};

export default function PaymentScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  // A company driver has no spending authority of their own — default them
  // toward the fleet rail instead of a personal card (SAD ADR-7).
  const [selected, setSelected] = useState(
    driverAccount.employmentType === 'company-driver' ? 'fleet' : paymentMethodIds[0]
  );
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [paying, setPaying] = useState(false);
  const [comcheckCode, setComcheckCode] = useState('');
  const [codeError, setCodeError] = useState(false);

  useEffect(() => {
    jobsRepository.getQuote().then(setQuote);
  }, []);

  const issue = quote ? describeIssue(t, quote.categoryId, quote.subissueId, quote.description) : null;

  const handlePay = async () => {
    setPaying(true);
    if (selected === 'comcheck') {
      const { verified } = await jobsRepository.verifyComcheckCode(comcheckCode);
      if (!verified) {
        setCodeError(true);
        setPaying(false);
        return;
      }
      setCodeError(false);
    }
    // pay() writes the real payments row for all three rails — the fleet
    // path stays 'pending' inside it (no fleet_invoices insert: that table
    // has no client insert policy by design, ADR-7 — needs a service-role
    // Edge Function that doesn't exist yet).
    await jobsRepository.pay(selected);
    setPaying(false);
    notify(t('toast.paymentComplete'));
    navigation.navigate('Invoice');
  };

  const payLabel = () => {
    const amount = formatTRY(quote?.total ?? 0);
    if (paying) return selected === 'fleet' ? t('payment.sendingInvoice') : t('payment.processing');
    if (selected === 'fleet') return t('payment.sendInvoiceBtn');
    if (selected === 'comcheck') return t('payment.verifyBtn', { amount });
    return t('payment.payBtn', { amount });
  };

  if (!quote || !issue) {
    return (
      <Screen navigation={navigation}>
        <TopBar title={t('payment.title')} onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentDark} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('payment.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise><Card>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.lineBold}>{quote.mechanicName}</Text>
            <Text />
          </View>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.muted}>{issue.summary}</Text>
            <Text />
          </View>
          {quote.lineItems.map((li) => (
            <View key={li.key} style={[styles.line, { marginTop: 8 }, isRTL && styles.rowReverse]}>
              <Text style={styles.lineText}>{t(lineItemI18nKey[li.key] ?? li.key)}</Text>
              <Text style={styles.lineText}>{formatTRY(li.amount)}</Text>
            </View>
          ))}
          <View style={[styles.total, isRTL && styles.rowReverse]}>
            <Text style={styles.totalText}>{t('payment.total')}</Text>
            <Text style={styles.totalText}>{formatTRY(quote.total)}</Text>
          </View>
        </Card></Rise>

        <View style={{ gap: 10 }}>
          {paymentMethodIds.map((id, k) => (
            <Rise key={id} i={k + 1}>
              <Bump trigger={selected === id}>
              <Pressable
                style={[styles.method, selected === id && styles.methodSel, isRTL && styles.rowReverse]}
                onPress={() => { setSelected(id); setCodeError(false); }}
              >
                <View style={styles.radio}>{selected === id && <View style={styles.radioDot} />}</View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.methodLabel, isRTL && styles.textRight]}>{t(methodLabelKey[id].label)}</Text>
                  <Text style={[styles.muted, isRTL && styles.textRight]}>{t(methodLabelKey[id].sub)}</Text>
                </View>
              </Pressable>
              </Bump>

              {id === 'comcheck' && selected === 'comcheck' && (
                <View style={styles.codeBox}>
                  <TextInput
                    style={[styles.codeInput, codeError && styles.codeInputError, { textAlign: isRTL ? 'right' : 'left' }]}
                    value={comcheckCode}
                    onChangeText={(v) => { setComcheckCode(v); setCodeError(false); }}
                    placeholder={t('payment.comcheckPlaceholder')}
                    placeholderTextColor={colors.line}
                    autoCapitalize="characters"
                  />
                  {codeError && <Text style={styles.errorText}>{t('payment.codeError')}</Text>}
                </View>
              )}

              {id === 'fleet' && selected === 'fleet' && (
                <View style={styles.codeBox}>
                  <Text style={styles.muted}>
                    {driverAccount.fleetName
                      ? t('payment.fleetNoteNamed', { fleet: driverAccount.fleetName })
                      : t('payment.fleetNoteGeneric')}
                  </Text>
                </View>
              )}
            </Rise>
          ))}
        </View>

        <View style={{ flex: 1 }} />
        <PrimaryButton
          label={payLabel()}
          onPress={handlePay}
          disabled={paying || (selected === 'comcheck' && comcheckCode.trim().length === 0)}
        />
        <View style={[styles.secureRow, isRTL && styles.rowReverse]}>
          <Lock size={14} />
          <Text style={styles.muted}>
            {selected === 'fleet' ? t('payment.billedToFleet') : selected === 'comcheck' ? t('payment.verifiedBeforePaid') : t('payment.securedByStripe')}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lineBold: { fontWeight: '700', color: colors.ink },
  lineText: { fontSize: 14, color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
  totalText: { fontSize: 18, fontWeight: '700', color: colors.ink },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.lg },
  methodSel: { borderColor: colors.ink, backgroundColor: colors.panel },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentDark },
  methodLabel: { fontWeight: '600', color: colors.ink },
  secureRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, alignItems: 'center' },
  codeBox: { marginTop: 8, marginLeft: 4, gap: 6 },
  codeInput: { height: 48, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 14, letterSpacing: 1 },
  codeInputError: { borderColor: colors.accentDark },
  errorText: { color: colors.accentDark, fontSize: 12 },
});
