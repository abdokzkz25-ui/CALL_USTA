// The questions a new person answers after name and password. Shared by the
// sign-up form (AuthScreen) and the step after a first Google sign-in
// (ProfileSetupScreen), so both kinds of account end up with the same details.
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Check, IdCard } from './Icon';
import { colors, radii } from '../theme';
import { driverAccount, EmploymentType, mechanicAccount, serviceCategories, serviceRadiusOptions } from '../data/fixtures';
import { useI18n } from '../i18n';
import { getCurrentCoord } from '../lib/location';
import type { LiveSignupProfile, TowVehicleType } from '../lib/signupProfile';
import { cleanVehicle, emptyVehicle, vehicleProblem, vehicleTypes, type VehicleForm } from '../lib/vehicle';
import type { Role } from '../navigation/types';

const towVehicleTypeOptions: TowVehicleType[] = ['flatbed', 'wheelLift', 'heavyDuty'];

export function useSignupDetails(role: Role, opts: { invited?: boolean; offersTowing?: boolean } = {}) {
  const invited = !!opts.invited;
  const [docUri, setDocUri] = useState<string | null>(null);
  const [years, setYears] = useState('');
  const [services, setServices] = useState<string[]>([]);
  const [radius, setRadius] = useState(mechanicAccount.serviceRadiusKm);
  const [mobileCapable, setMobileCapable] = useState(mechanicAccount.mobileCapable);
  const [offersTowing, setOffersTowing] = useState(opts.offersTowing ?? false);
  // §1/§7 towing-company signup fields — deliberately small (free-text
  // pricing basis, a fixed short vehicle-type list) since there's no real
  // towing-company partner onboarded yet to design a fuller form against.
  const [towVehicleTypes, setTowVehicleTypes] = useState<TowVehicleType[]>([]);
  const [fleetSize, setFleetSize] = useState('');
  const [pricingBasis, setPricingBasis] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('owner-operator');
  const [fleetName, setFleetName] = useState('');
  const [fleetDot, setFleetDot] = useState('');
  const [vehicle, setVehicle] = useState<VehicleForm>(emptyVehicle);
  // ADR-12/§1/§7.3/§7.6 — the tow drop-off for a towing-capable or
  // shop-based mechanic. Free-text for display (a towing company/driver
  // needs to actually read and act on it); shopLat/shopLng come from the
  // device's own GPS at signup time (no geocoding service wired — typing
  // an address can't produce real coordinates), so this only works if the
  // mechanic is physically at their shop when they tap "Use my location."
  const [shopAddress, setShopAddress] = useState('');
  const [shopCoord, setShopCoord] = useState<{ latitude: number; longitude: number } | null>(null);

  /** i18n key of what still has to be filled in, or null. */
  const problem = () => (role === 'driver' ? vehicleProblem(vehicle) : null);

  const profile = (): LiveSignupProfile => {
    if (role === 'driver') {
      const v = cleanVehicle(vehicle);
      return {
        role, inviteToken: invited, employmentType, fleetName: fleetName.trim(), fleetDot: fleetDot.trim(),
        truckType: v.type, truckMake: v.make, truckModel: v.model, truckYear: v.year, truckPlate: v.plate,
      };
    }
    if (role === 'mechanic') {
      return { role, services: [...services], radius, mobileCapable, years: years.trim(), offersTowing, shopAddress: shopAddress.trim(), shopCoord };
    }
    return { role, radius, vehicleTypes: [...towVehicleTypes], fleetSize: fleetSize.trim(), pricingBasis: pricingBasis.trim() };
  };

  /** Fills in the local fixture-backed account objects other screens still read from in demo mode. */
  const syncDemoFixtures = () => {
    if (role === 'driver') {
      const company = employmentType === 'company-driver';
      driverAccount.employmentType = employmentType;
      driverAccount.fleetName = company ? fleetName : '';
      driverAccount.fleetDot = company ? fleetDot : '';
    } else if (role === 'mechanic') {
      mechanicAccount.serviceRadiusKm = radius;
      mechanicAccount.mobileCapable = mobileCapable;
    }
  };

  return {
    role, invited, problem, profile, syncDemoFixtures,
    docUri, setDocUri, years, setYears, services, setServices, radius, setRadius, mobileCapable, setMobileCapable,
    offersTowing, setOffersTowing, towVehicleTypes, setTowVehicleTypes, fleetSize, setFleetSize, pricingBasis, setPricingBasis,
    employmentType, setEmploymentType, fleetName, setFleetName, fleetDot, setFleetDot, vehicle, setVehicle,
    shopAddress, setShopAddress, shopCoord, setShopCoord,
  };
}
export type SignupDetailsForm = ReturnType<typeof useSignupDetails>;

const toggled = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

function Field({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  const { isRTL } = useI18n();
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { textAlign }]}>{label}</Text>
      {note && <Text style={[styles.mutedTiny, { textAlign }]}>{note}</Text>}
      {children}
    </View>
  );
}

function Input({ style, ...props }: React.ComponentProps<typeof TextInput>) {
  const { isRTL } = useI18n();
  return <TextInput accessibilityLabel={props.placeholder} placeholderTextColor={colors.line} {...props} style={[styles.input, { textAlign: isRTL ? 'right' : 'left' }, style]} />;
}

function Choices<T extends string | number | boolean>({ options, isOn, onPick, label }: {
  options: readonly T[]; isOn: (o: T) => boolean; onPick: (o: T) => void; label: (o: T) => string;
}) {
  const { isRTL } = useI18n();
  return (
    <View style={[styles.chips, isRTL && styles.rowReverse]}>
      {options.map((o) => (
        <Pressable key={String(o)} accessibilityRole="button" accessibilityState={{ selected: isOn(o) }} style={[styles.chip, isOn(o) && styles.chipSelected]} onPress={() => onPick(o)}>
          <Text style={[styles.chipText, isOn(o) && styles.chipTextSelected]}>{label(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function DocUpload({ label, form }: { label: string; form: SignupDetailsForm }) {
  const { t } = useI18n();
  const uri = form.docUri;
  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) form.setDocUri(result.assets[0].uri);
  };
  return (
    <Field label={label}>
      <Pressable style={styles.uploadBox} onPress={pick}>
        {uri ? (
          <>
            <Image source={{ uri }} style={styles.uploadThumb} />
            <View style={{ flex: 1 }}>
              <View style={styles.uploadedRow}>
                <Check size={14} color={colors.accentDark} strokeWidth={3} />
                <Text style={styles.uploadedText}>{t('auth.uploadedText')}</Text>
              </View>
              <Text style={styles.mutedTiny}>{t('auth.tapToReplace')}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.uploadIcon}>
              <IdCard size={20} color={colors.muted} />
            </View>
            <Text style={styles.mutedTiny}>{t('auth.tapToUpload')}</Text>
          </>
        )}
      </Pressable>
    </Field>
  );
}

export function VehicleFields({ value, onChange }: { value: VehicleForm; onChange: (v: VehicleForm) => void }) {
  const { t, isRTL } = useI18n();
  const set = (patch: Partial<VehicleForm>) => onChange({ ...value, ...patch });
  return (
    <Field label={t('vehicle.title')} note={t('vehicle.note')}>
      <Choices options={vehicleTypes} isOn={(x) => value.type === x} onPick={(type) => set({ type })} label={(x) => t(`vehicle.types.${x}`)} />
      <View style={[styles.fieldsRow, isRTL && styles.rowReverse]}>
        <Input style={styles.inputHalf} value={value.make} onChangeText={(make) => set({ make })} placeholder={t('vehicle.makePlaceholder')} maxLength={40} />
        <Input style={styles.inputHalf} value={value.model} onChangeText={(model) => set({ model })} placeholder={t('vehicle.modelPlaceholder')} maxLength={40} />
      </View>
      <View style={[styles.fieldsRow, isRTL && styles.rowReverse]}>
        <Input style={styles.inputHalf} value={value.year} onChangeText={(year) => set({ year })} placeholder={t('vehicle.yearPlaceholder')} keyboardType="number-pad" maxLength={4} />
        <Input style={styles.inputHalf} value={value.plate} onChangeText={(plate) => set({ plate })} placeholder={t('vehicle.platePlaceholder')} autoCapitalize="characters" autoCorrect={false} maxLength={15} />
      </View>
    </Field>
  );
}

function DriverDetails({ form }: { form: SignupDetailsForm }) {
  const { t } = useI18n();
  const { employmentType } = form;
  return (
    <>
      <DocUpload label={t('auth.driverLicense')} form={form} />
      {!form.invited && (
        <>
          <Field label={t('auth.employmentType')}>
            <Choices
              options={['owner-operator', 'company-driver'] as EmploymentType[]}
              isOn={(et) => employmentType === et} onPick={form.setEmploymentType}
              label={(et) => t(et === 'owner-operator' ? 'auth.ownerOperator' : 'auth.companyDriver')}
            />
            <Text style={styles.mutedTiny}>{t(employmentType === 'owner-operator' ? 'auth.ownerOperatorNote' : 'auth.companyDriverNote')}</Text>
          </Field>
          {employmentType === 'company-driver' && (
            <>
              <Field label={t('auth.fleetName')}>
                <Input value={form.fleetName} onChangeText={form.setFleetName} placeholder={t('auth.fleetNamePlaceholder')} />
              </Field>
              <Field label={t('auth.fleetDot')}>
                <Input value={form.fleetDot} onChangeText={form.setFleetDot} placeholder={t('auth.fleetDotPlaceholder')} autoCapitalize="characters" />
              </Field>
            </>
          )}
        </>
      )}
      <VehicleFields value={form.vehicle} onChange={form.setVehicle} />
    </>
  );
}

function MechanicDetails({ form }: { form: SignupDetailsForm }) {
  const { t } = useI18n();
  const [locating, setLocating] = useState(false);
  const useCurrentLocationAsShop = async () => {
    setLocating(true);
    try {
      const coord = await getCurrentCoord();
      if (coord) form.setShopCoord(coord);
    } finally {
      setLocating(false);
    }
  };
  return (
    <>
      <DocUpload label={t('auth.certification')} form={form} />
      <Field label={t('auth.yearsExperience')}>
        <Input value={form.years} onChangeText={form.setYears} placeholder="8" keyboardType="number-pad" />
      </Field>
      <Field label={t('auth.servicesOffered')}>
        <Choices options={serviceCategories} isOn={(s) => form.services.includes(s)} onPick={(s) => form.setServices((p) => toggled(p, s))} label={(s) => t(`category.${s.toLowerCase()}`)} />
      </Field>
      <Field label={t('auth.serviceRadius')}>
        <Choices options={serviceRadiusOptions} isOn={(r) => form.radius === r} onPick={form.setRadius} label={(r) => `${r} km`} />
      </Field>
      <Field label={t('auth.mobileCapable')}>
        <Choices options={[true, false]} isOn={(v) => form.mobileCapable === v} onPick={form.setMobileCapable} label={(v) => t(v ? 'auth.mobileCapableYes' : 'auth.mobileCapableNo')} />
      </Field>
      <Field label={t('auth.offersTowing')}>
        <Choices options={[true, false]} isOn={(v) => form.offersTowing === v} onPick={form.setOffersTowing} label={(v) => t(v ? 'auth.offersTowingYes' : 'auth.offersTowingNo')} />
      </Field>
      <Field label={t('auth.shopAddress')} note={t('auth.shopAddressNote')}>
        <Input value={form.shopAddress} onChangeText={form.setShopAddress} placeholder={t('auth.shopAddressPlaceholder')} />
        <Pressable style={styles.locateBtn} onPress={useCurrentLocationAsShop} disabled={locating}>
          <Check size={14} color={form.shopCoord ? colors.accentDark : colors.muted} strokeWidth={3} />
          <Text style={styles.locateBtnText}>{t(locating ? 'auth.shopLocating' : form.shopCoord ? 'auth.shopLocationSet' : 'auth.shopUseLocation')}</Text>
        </Pressable>
      </Field>
    </>
  );
}

function TowingDetails({ form }: { form: SignupDetailsForm }) {
  const { t } = useI18n();
  return (
    <>
      <Field label={t('auth.towServiceArea')}>
        <Choices options={serviceRadiusOptions} isOn={(r) => form.radius === r} onPick={form.setRadius} label={(r) => `${r} km`} />
      </Field>
      <Field label={t('auth.towVehicleTypes')}>
        <Choices options={towVehicleTypeOptions} isOn={(v) => form.towVehicleTypes.includes(v)} onPick={(v) => form.setTowVehicleTypes((p) => toggled(p, v))} label={(v) => t(`auth.towVehicleType.${v}`)} />
      </Field>
      <Field label={t('auth.towFleetSize')}>
        <Input value={form.fleetSize} onChangeText={form.setFleetSize} placeholder="3" keyboardType="number-pad" />
      </Field>
      <Field label={t('auth.towPricingBasis')}>
        <Input value={form.pricingBasis} onChangeText={form.setPricingBasis} placeholder={t('auth.towPricingBasisPlaceholder')} />
      </Field>
    </>
  );
}

export function SignupDetails({ form }: { form: SignupDetailsForm }) {
  if (form.role === 'driver') return <DriverDetails form={form} />;
  return form.role === 'mechanic' ? <MechanicDetails form={form} /> : <TowingDetails form={form} />;
}

const styles = StyleSheet.create({
  rowReverse: { flexDirection: 'row-reverse' },
  fieldWrap: { gap: 6 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  input: { height: 50, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 14 },
  inputHalf: { flex: 1, minWidth: 0 },
  mutedTiny: { color: colors.muted, fontSize: 11 },
  uploadBox: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', borderRadius: radii.md, backgroundColor: '#fff', padding: 12 },
  uploadIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  uploadThumb: { width: 44, height: 44, borderRadius: 10 },
  uploadedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  uploadedText: { color: colors.accentDark, fontWeight: '700', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, paddingVertical: 7, paddingHorizontal: 12 },
  chipSelected: { backgroundColor: colors.ink },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  chipTextSelected: { color: '#fff' },
  fieldsRow: { flexDirection: 'row', gap: 8 },
  locateBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  locateBtnText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
});
