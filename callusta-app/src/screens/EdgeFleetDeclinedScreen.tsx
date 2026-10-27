import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton, OutlineButton } from '../components/ui';
import { colors } from '../theme';
import { activeQuote, driverAccount, matchedMechanic, lineItemI18nKey } from '../data/fixtures';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

// Workflow blueprint §4: "Fleet Approves? No → Job Cancelled — Driver
// Notified." Doesn't happen on the scripted quote (it's approved by
// default, see FleetApprovalScreen), so this is reachable via the demo
// menu — same pattern as EdgeNoMechanic / EdgeDeclined.
type Props = NativeStackScreenProps<RootStackParamList, 'EdgeFleetDeclined'>;

export default function EdgeFleetDeclinedScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const fleetName = driverAccount.fleetName || t('common.yourFleet');

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('edgeFleetDeclined.title')} onBack={() => navigation.goBack()} />
      <View style={styles.body}>
        <Text style={styles.headline}>{t('edgeFleetDeclined.headline', { fleet: fleetName })}</Text>
        <Text style={styles.muted}>{t('edgeFleetDeclined.note', { name: matchedMechanic.name })}</Text>

        <Card>
          <View style={[styles.line, isRTL && styles.rowReverse]}>
            <Text style={styles.lineBold}>{matchedMechanic.name}</Text>
          </View>
          {activeQuote.lineItems.map((li) => (
            <View key={li.key} style={styles.line}>
              <Text style={styles.lineText}>{t(lineItemI18nKey[li.key] ?? li.key)}</Text>
              <Text style={styles.lineText}>{formatTRY(li.amount)}</Text>
            </View>
          ))}
          <View style={styles.total}>
            <Text style={styles.totalText}>{t('edgeFleetDeclined.declinedTotal')}</Text>
            <Text style={styles.totalText}>{formatTRY(activeQuote.total)}</Text>
          </View>
        </Card>

        <View style={styles.actions}>
          <PrimaryButton label={t('edgeFleetDeclined.requestNewQuote')} onPress={() => navigation.navigate('Home')} />
          <OutlineButton label={t('edgeFleetDeclined.backToHome')} onPress={() => navigation.navigate('Home')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 30, gap: 14 },
  rowReverse: { flexDirection: 'row-reverse' },
  headline: { fontWeight: '700', fontSize: 16, color: colors.ink, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
  lineBold: { fontWeight: '700', color: colors.ink },
  lineText: { fontSize: 14, color: colors.ink },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 },
  totalText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  actions: { gap: 10, marginTop: 'auto' },
});
