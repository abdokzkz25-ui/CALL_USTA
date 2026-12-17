// What a provider needs to know before setting out: the vehicle, and any
// safety warning the AI assistant picked up from the driver.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Truck } from './Icon';
import { colors, fonts } from '../theme';
import { getVehiclePlate, JobRow } from '../data/jobsRepository';
import { useI18n } from '../i18n';
import { vehicleLabel } from '../lib/vehicle';

/** claimed: the plate is only readable once this provider has the job. */
export function JobFacts({ job, claimed }: { job: JobRow | null; claimed: boolean }) {
  const { t, isRTL } = useI18n();
  const [plate, setPlate] = useState<string | null>(null);
  const jobId = job?.id;
  useEffect(() => {
    setPlate(null);
    if (!job || !claimed) return;
    let stopped = false;
    getVehiclePlate(job).then((p) => { if (!stopped) setPlate(p); }).catch(() => undefined);
    return () => { stopped = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, claimed]);

  const vehicle = vehicleLabel(job?.vehicle, t);
  const row = [styles.row, isRTL && styles.rowReverse];
  return (
    <>
      {vehicle && (
        <View style={row}>
          <Truck size={20} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.text, { textAlign: isRTL ? 'right' : 'left' }]}>{vehicle}</Text>
            {plate && <Text style={[styles.plate, { textAlign: isRTL ? 'right' : 'left' }]}>{t('vehicle.plate', { plate })}</Text>}
          </View>
        </View>
      )}
      {!!job?.safety_flags?.length && (
        <View style={[row, { flexWrap: 'wrap' }]}>
          {job.safety_flags.map((f) => (
            <Text key={f} style={styles.flagChip}>⚠ {t(`agent.flag.${f}`)}</Text>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  rowReverse: { flexDirection: 'row-reverse' },
  text: { color: colors.ink, fontSize: 13 },
  plate: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  flagChip: { backgroundColor: colors.danger, color: '#fff', fontFamily: fonts.bodySemi, fontSize: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
});
