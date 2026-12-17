import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton } from '../components/ui';
import { Rise } from '../components/Motion';
import { colors, radii } from '../theme';
import { jobsRepository, QuoteView } from '../data/jobsRepository';
import { driverAccount, lineItemI18nKey, PaymentMethod } from '../data/fixtures';
import { describeIssue } from '../data/issues';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

type Props = NativeStackScreenProps<RootStackParamList, 'Payment'>;

// ADR-004: no online payment at launch. The driver pays the usta in cash; a
// fleet job, approved by the fleet manager, is billed to the fleet. The job
// decides which one applies, so there is nothing to choose here.
export default function PaymentScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    jobsRepository.getQuote().then(setQuote);
    jobsRepository.getJob().then((j) => j && setMethod(j.fleet_id ? 'fleet' : 'cash'));
  }, []);

  const issue = quote ? describeIssue(t, quote.categoryId, quote.subissueId, quote.description) : null;

  const confirm = async () => {
    if (!method || saving) return;
    setSaving(true);
    await jobsRepository.pay(method);
    setSaving(false);
    navigation.navigate('Invoice');
  };

  if (!quote || !issue || !method) {
    return (
      <Screen navigation={navigation}>
        <TopBar title={t('payment.title')} onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentDark} />
        </View>
      </Screen>
    );
  }

  const fleet = method === 'fleet';
  return (
    <Screen navigation={navigation}>
      <TopBar title={t('payment.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise><Card>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.lineBold}>{quote.mechanicName}</Text>
          </View>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.muted}>{issue.summary}</Text>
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

        <Rise i={1} style={styles.method}>
          <Text style={[styles.methodLabel, isRTL && styles.textRight]}>{t(fleet ? 'payment.fleetLabel' : 'payment.cashLabel')}</Text>
          <Text style={[styles.muted, isRTL && styles.textRight]}>
            {!fleet
              ? t('payment.cashSub')
              : driverAccount.fleetName
                ? t('payment.fleetNoteNamed', { fleet: driverAccount.fleetName })
                : t('payment.fleetNoteGeneric')}
          </Text>
        </Rise>

        <View style={{ flex: 1 }} />
        <PrimaryButton
          label={saving ? '…' : fleet ? t('payment.fleetBtn') : t('payment.cashBtn', { amount: formatTRY(quote.total) })}
          onPress={confirm}
          disabled={saving}
        />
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
  method: { gap: 4, padding: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.lg, backgroundColor: colors.panel },
  methodLabel: { fontWeight: '600', color: colors.ink },
});
