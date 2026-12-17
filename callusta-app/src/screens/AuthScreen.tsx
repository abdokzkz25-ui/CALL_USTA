import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, Muted } from '../components/ui';
import { IdCard, Check } from '../components/Icon';
import { colors, radii } from '../theme';
import { serviceCategories, driverAccount, EmploymentType, serviceRadiusOptions, mechanicAccount } from '../data/fixtures';
import { useI18n } from '../i18n';
import { signIn, signUp, getProfile, requireUserId } from '../lib/demoAuth';
import { db, newId } from '../data/demoDb';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { chooseInitialRole, loadLiveRole, signInWithGoogle } from '../lib/googleAuth';
import { isAppRole, roleHome } from '../lib/roleRoute';
import { isLiveSignupProfile, type LiveSignupProfile, type TowVehicleType } from '../lib/signupProfile';
import { getCurrentCoord } from '../lib/location';
import { setPendingInviteToken, redeemPendingInviteIfAny } from '../lib/fleetInvite';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;
type Mode = 'login' | 'signup';
const towVehicleTypeOptions: TowVehicleType[] = ['flatbed', 'wheelLift', 'heavyDuty'];

function DocUpload({ label, uri, uploadedText, tapToReplace, tapToUpload, onPick }: {
  label: string; uri: string | null; uploadedText: string; tapToReplace: string; tapToUpload: string; onPick: () => void;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.uploadBox} onPress={onPick}>
        {uri ? (
          <>
            <Image source={{ uri }} style={styles.uploadThumb} />
            <View style={{ flex: 1 }}>
              <View style={styles.uploadedRow}>
                <Check size={14} color={colors.accentDark} strokeWidth={3} />
                <Text style={styles.uploadedText}>{uploadedText}</Text>
              </View>
              <Text style={styles.mutedTiny}>{tapToReplace}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.uploadIcon}>
              <IdCard size={20} color={colors.muted} />
            </View>
            <Text style={styles.mutedTiny}>{tapToUpload}</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

export default function AuthScreen({ navigation, route }: Props) {
  const { role, inviteToken } = route.params;
  const { t, isRTL } = useI18n();
  const [mode, setMode] = useState<Mode>(inviteToken ? 'signup' : 'login');

  // Defensive — App.tsx's deep-link handler already persists the token
  // before navigating here, but this covers any other path that lands on
  // this screen with an inviteToken param (e.g. manual testing).
  useEffect(() => {
    if (inviteToken) setPendingInviteToken(inviteToken);
  }, [inviteToken]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [docUri, setDocUri] = useState<string | null>(null);
  const [years, setYears] = useState('');
  const [services, setServices] = useState<string[]>([]);
  const [radius, setRadius] = useState(mechanicAccount.serviceRadiusKm);
  const [mobileCapable, setMobileCapable] = useState(mechanicAccount.mobileCapable);
  const [offersTowing, setOffersTowing] = useState(route.params.offersTowing ?? false);
  // §1/§7 towing-company signup fields — deliberately small (free-text
  // pricing basis, a fixed short vehicle-type list) since there's no real
  // towing-company partner onboarded yet to design a fuller form against.
  const [towVehicleTypes, setTowVehicleTypes] = useState<TowVehicleType[]>([]);
  const [fleetSize, setFleetSize] = useState('');
  const [pricingBasis, setPricingBasis] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('owner-operator');
  const [fleetName, setFleetName] = useState('');
  const [fleetDot, setFleetDot] = useState('');
  // ADR-12/§1 (Sep 8) — `vehicles` has existed since the original schema
  // (0002) with exactly these columns; nothing ever wrote to it before now.
  const [truckMake, setTruckMake] = useState('');
  const [truckModel, setTruckModel] = useState('');
  const [truckYear, setTruckYear] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  // ADR-12/§1/§7.3/§7.6 — the tow drop-off for a towing-capable or
  // shop-based mechanic. Free-text for display (a towing company/driver
  // needs to actually read and act on it); shopLat/shopLng come from the
  // device's own GPS at signup time (no geocoding service wired — typing
  // an address can't produce real coordinates), so this only works if the
  // mechanic is physically at their shop when they tap "Use my location."
  const [shopAddress, setShopAddress] = useState('');
  const [shopCoord, setShopCoord] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locatingShop, setLocatingShop] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const roleLabel =
    role === 'driver' ? t('welcome.driverTitle') : role === 'mechanic' ? t('welcome.mechanicTitle') : t('welcome.towingTitle');
  const dashboardRoute = role === 'driver' ? 'Home' : role === 'mechanic' ? 'MechanicDashboard' : 'TowingCompanyDashboard';

  const pickDoc = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) setDocUri(result.assets[0].uri);
  };

  const toggleService = (s: string) => {
    setServices((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const toggleVehicleType = (v: TowVehicleType) => {
    setTowVehicleTypes((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  };

  const useCurrentLocationAsShop = async () => {
    setLocatingShop(true);
    try {
      const coord = await getCurrentCoord();
      if (coord) setShopCoord(coord);
    } finally {
      setLocatingShop(false);
    }
  };

  const submitGoogle = async () => {
    setError(null);
    setLoading(true);
    const r = await signInWithGoogle();
    setLoading(false);
    if (r.status === 'cancelled') return;
    if (r.status === 'error') return setError(t('auth.genericError'));
    if (r.status === 'ok') await redeemPendingInviteIfAny(t); // else RolePicker does it, after the role is set
    navigation.reset({ index: 0, routes: [{ name: r.status === 'ok' ? roleHome(r.role) : 'RolePicker' }] });
  };

  const goToDashboard = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: dashboardRoute }],
    });
  };

  // Fills in the local fixture-backed account objects other screens
  // (MechanicDashboard, Settings, etc.) still read from directly, alongside
  // the demo profile rows in src/data/demoDb.ts.
  const syncLocalAccountFixtures = () => {
    if (role === 'driver') {
      driverAccount.employmentType = employmentType;
      driverAccount.fleetName = employmentType === 'company-driver' ? fleetName : '';
      driverAccount.fleetDot = employmentType === 'company-driver' ? fleetDot : '';
    } else if (role === 'mechanic') {
      mechanicAccount.serviceRadiusKm = radius;
      mechanicAccount.mobileCapable = mobileCapable;
    }
    // towing_company has no equivalent local fixture yet — nothing in
    // callusta-app reads a "towingCompanyAccount" the way MechanicDashboard
    // reads mechanicAccount, so there's nothing to sync.
  };

  const liveSignupProfile = (): LiveSignupProfile => {
    if (role === 'driver') {
      return {
        role,
        inviteToken: Boolean(inviteToken),
        employmentType,
        fleetName: fleetName.trim(),
        fleetDot: fleetDot.trim(),
        truckMake: truckMake.trim(),
        truckModel: truckModel.trim(),
        truckYear: truckYear.trim(),
        truckPlate: truckPlate.trim(),
      };
    }
    if (role === 'mechanic') {
      return {
        role,
        services: [...services],
        radius,
        mobileCapable,
        years: years.trim(),
        offersTowing,
        shopAddress: shopAddress.trim(),
        shopCoord,
      };
    }
    return {
      role,
      radius,
      vehicleTypes: [...towVehicleTypes],
      fleetSize: fleetSize.trim(),
      pricingBasis: pricingBasis.trim(),
    };
  };

  const finishLiveSignupProfile = async (): Promise<boolean> => {
    if (!supabase) return false;
    const { error } = await supabase.auth.updateUser({
      data: { signup_profile: null, signup_profile_completed: true },
    });
    return !error;
  };

  // Demo mode — accounts live in memory (src/lib/demoAuth.ts). An unknown
  // email logs straight in as a new account for this role.
  const submitLogin = async () => {
    if (isSupabaseConfigured && supabase) {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        setError(t('auth.genericError'));
        return;
      }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setError(t('auth.genericError'));
        return;
      }
      let result = await loadLiveRole();
      if (result.status === 'error' || result.status === 'cancelled') {
        setError(t('auth.genericError'));
        return;
      }
      const metadata = userData.user.user_metadata;
      if (metadata.signup_profile !== undefined && metadata.signup_profile_completed !== true) {
        if (!isLiveSignupProfile(metadata.signup_profile) || !isAppRole(metadata.role) || metadata.role !== metadata.signup_profile.role) {
          setError(t('auth.genericError'));
          return;
        }
        const signupProfile = metadata.signup_profile;
        if (result.status === 'needsRole') {
          if (!(await chooseInitialRole(signupProfile.role))) {
            setError(t('auth.genericError'));
            return;
          }
          result = { status: 'ok', role: signupProfile.role };
        } else if (result.role !== signupProfile.role) {
          setError(t('auth.genericError'));
          return;
        }
        if (!(await completeLiveProfile(userData.user.id, signupProfile)) || !(await finishLiveSignupProfile())) {
          setError(t('auth.genericError'));
          return;
        }
      }
      if (result.status === 'ok') await redeemPendingInviteIfAny(t);
      navigation.reset({
        index: 0,
        routes: [{ name: result.status === 'ok' ? roleHome(result.role) : 'RolePicker' }],
      });
      return;
    }
    const { error: signInError } = signIn(email.trim(), password, role);
    if (signInError) {
      setError(t(signInError === 'roleMismatch' ? 'auth.roleMismatch' : 'auth.genericError'));
      return;
    }
    await redeemPendingInviteIfAny(t);
    goToDashboard();
  };

  const submitSignup = async () => {
    if (isSupabaseConfigured && supabase) {
      const profile = liveSignupProfile();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { role, full_name: name.trim(), signup_profile: profile, signup_profile_completed: false } },
      });
      if (signUpError) {
        setError(t('auth.genericError'));
        return;
      }
      if (!data.user) {
        setError(t('auth.genericError'));
        return;
      }
      if (!data.session) {
        setNotice(t('auth.checkEmailBody'));
        return;
      }
      if (!(await chooseInitialRole(role))) {
        setError(t('auth.genericError'));
        return;
      }
      if (!(await completeLiveProfile(data.user.id, profile)) || !(await finishLiveSignupProfile())) {
        setError(t('auth.genericError'));
        return;
      }
      await redeemPendingInviteIfAny(t);
      navigation.reset({ index: 0, routes: [{ name: roleHome(role) }] });
      return;
    }
    const { error: signUpError } = signUp(email.trim(), password, role, name.trim());
    if (signUpError) {
      setError(t('auth.genericError'));
      return;
    }
    completeProfile(requireUserId());
    syncLocalAccountFixtures();
    // No-ops if inviteToken was never set (the common case).
    await redeemPendingInviteIfAny(t);
    goToDashboard();
  };

  const completeLiveProfile = async (userId: string, profile: LiveSignupProfile): Promise<boolean> => {
    if (!supabase) return false;
    if (profile.role === 'driver') {
      const { error: profileError } = await supabase.from('profiles').update({
        employment_type: profile.inviteToken ? 'company-driver' : profile.employmentType,
        declared_fleet_name: !profile.inviteToken && profile.employmentType === 'company-driver' ? profile.fleetName : null,
        declared_fleet_mc_dot: !profile.inviteToken && profile.employmentType === 'company-driver' ? profile.fleetDot : null,
      }).eq('id', userId);
      if (profileError) return false;
      if (profile.truckMake) {
        let vehicleQuery = supabase.from('vehicles').select('id').eq('driver_id', userId).eq('make', profile.truckMake);
        vehicleQuery = profile.truckModel ? vehicleQuery.eq('model', profile.truckModel) : vehicleQuery.is('model', null);
        const year = profile.truckYear ? Number(profile.truckYear) : null;
        vehicleQuery = year === null ? vehicleQuery.is('year', null) : vehicleQuery.eq('year', year);
        vehicleQuery = profile.truckPlate ? vehicleQuery.eq('plate', profile.truckPlate) : vehicleQuery.is('plate', null);
        const { data: existingVehicle, error: vehicleLookupError } = await vehicleQuery.limit(1).maybeSingle();
        if (vehicleLookupError) return false;
        if (existingVehicle) return true;
        const { error } = await supabase.from('vehicles').insert({
          driver_id: userId,
          make: profile.truckMake,
          model: profile.truckModel || null,
          year,
          plate: profile.truckPlate || null,
        });
        if (error) return false;
      }
    } else if (profile.role === 'mechanic') {
      const { error } = await supabase.from('mechanic_profiles').update({
        services: profile.services.map((s) => s.toLowerCase()),
        service_radius_mi: Math.round(profile.radius * 0.621371),
        mobile_capable: profile.mobileCapable,
        years_experience: profile.years ? Number(profile.years) : null,
        offers_towing: profile.offersTowing,
        shop_address: profile.shopAddress || null,
        shop_lat: profile.shopCoord?.latitude ?? null,
        shop_lng: profile.shopCoord?.longitude ?? null,
      }).eq('id', userId);
      if (error) return false;
    } else {
      const vehicleType: Record<TowVehicleType, string> = { flatbed: 'flatbed', wheelLift: 'wheel-lift', heavyDuty: 'heavy-duty' };
      const { error } = await supabase.from('towing_company_profiles').update({
        service_area_mi: Math.round(profile.radius * 0.621371),
        vehicle_types: profile.vehicleTypes.map((v) => vehicleType[v]),
        fleet_size: profile.fleetSize ? Number(profile.fleetSize) : null,
        pricing_basis: profile.pricingBasis || null,
      }).eq('id', userId);
      if (error) return false;
    }
    return true;
  };

  const completeProfile = (userId: string) => {
    if (role === 'driver') {
      // A real fleet link (from redeemPendingInviteIfAny, called after
      // this) supersedes a self-declared one.
      const profile = getProfile(userId);
      if (profile) {
        profile.employment_type = inviteToken ? 'company-driver' : employmentType;
        profile.declared_fleet_name = !inviteToken && employmentType === 'company-driver' ? fleetName.trim() : null;
        profile.declared_fleet_mc_dot = !inviteToken && employmentType === 'company-driver' ? fleetDot.trim() : null;
      }
      if (truckMake.trim()) {
        db.vehicles.push({
          id: newId('vehicle'),
          driver_id: userId,
          make: truckMake.trim(),
          model: truckModel.trim() || null,
          year: truckYear ? Number(truckYear) : null,
          plate: truckPlate.trim() || null,
        });
      }
    } else if (role === 'mechanic') {
      const mp = db.mechanic_profiles.find((m) => m.id === userId);
      if (mp) {
        Object.assign(mp, {
          services: services.map((s) => s.toLowerCase()),
          service_radius_km: radius,
          mobile_capable: mobileCapable,
          years_experience: years ? Number(years) : null,
          offers_towing: offersTowing,
          shop_address: shopAddress.trim() || null,
          shop_lat: shopCoord?.latitude ?? null,
          shop_lng: shopCoord?.longitude ?? null,
        });
      }
    } else {
      const tp = db.towing_company_profiles.find((tc) => tc.id === userId);
      if (tp) {
        Object.assign(tp, {
          service_area_km: radius,
          vehicle_types: towVehicleTypes.map((v) => v.toLowerCase()),
          fleet_size: fleetSize ? Number(fleetSize) : null,
          pricing_basis: pricingBasis.trim() || null,
        });
      }
    }
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await submitLogin();
      } else {
        await submitSignup();
      }
    } finally {
      setLoading(false);
    }
  };

  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  return (
    <Screen navigation={navigation}>
      <TopBar title={`${mode === 'login' ? t('auth.titleLogin') : t('auth.titleSignup')} · ${roleLabel}`} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={[styles.tabs, isRTL && styles.rowReverse]}>
            <Pressable style={[styles.tab, mode === 'login' && styles.tabActive]} onPress={() => setMode('login')}>
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>{t('auth.loginTab')}</Text>
            </Pressable>
            <Pressable style={[styles.tab, mode === 'signup' && styles.tabActive]} onPress={() => setMode('signup')}>
              <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>{t('auth.signupTab')}</Text>
            </Pressable>
          </View>

          {mode === 'signup' && (
            <View style={styles.fieldWrap}>
              <Text style={[styles.label, { textAlign }]}>{t('auth.fullName')}</Text>
              <TextInput style={[styles.input, { textAlign }]} value={name} onChangeText={setName} placeholder={t('auth.fullNamePlaceholder')} placeholderTextColor={colors.line} />
            </View>
          )}

          <View style={styles.fieldWrap}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.email')}</Text>
            <TextInput
              style={[styles.input, { textAlign }]}
              value={email}
              onChangeText={setEmail}
              placeholder={t('auth.emailPlaceholder')}
              placeholderTextColor={colors.line}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.password')}</Text>
            <TextInput
              style={[styles.input, { textAlign }]}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.line}
              secureTextEntry
            />
            {mode === 'login' && (
              <Pressable onPress={() => navigation.navigate('ForgotPassword', { role })}>
                <Text style={[styles.forgotLink, { textAlign: isRTL ? 'left' : 'right' }]}>
                  {t('auth.forgotPasswordLink')}
                </Text>
              </Pressable>
            )}
          </View>

          {isSupabaseConfigured && (
            <PrimaryButton label={t('auth.continueWithGoogle')} onPress={submitGoogle} disabled={loading} />
          )}

          {mode === 'login' && !isSupabaseConfigured && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.demoModeTitle')}</Text>
              <Muted>{t('auth.demoModeBody')}</Muted>
            </View>
          )}

          {inviteToken && mode === 'signup' && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.joinFleetBannerTitle')}</Text>
              <Muted>{t('auth.joinFleetBannerBody')}</Muted>
            </View>
          )}

          {error && <Text style={styles.error}>{error}</Text>}
          {notice && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.checkEmailTitle')}</Text>
              <Muted>{notice}</Muted>
            </View>
          )}

          {mode === 'signup' && role === 'driver' && (
            <>
              <DocUpload
                label={t('auth.driverLicense')}
                uri={docUri}
                uploadedText={t('auth.uploadedText')}
                tapToReplace={t('auth.tapToReplace')}
                tapToUpload={t('auth.tapToUpload')}
                onPick={pickDoc}
              />

              {!inviteToken && (
                <>
                  <View style={styles.fieldWrap}>
                    <Text style={[styles.label, { textAlign }]}>{t('auth.employmentType')}</Text>
                    <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                      {(['owner-operator', 'company-driver'] as EmploymentType[]).map((et) => (
                        <Pressable
                          key={et}
                          style={[styles.chip, employmentType === et && styles.chipSelected]}
                          onPress={() => setEmploymentType(et)}
                        >
                          <Text style={[styles.chipText, employmentType === et && styles.chipTextSelected]}>
                            {et === 'owner-operator' ? t('auth.ownerOperator') : t('auth.companyDriver')}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={[styles.mutedTiny, { textAlign }]}>
                      {employmentType === 'owner-operator' ? t('auth.ownerOperatorNote') : t('auth.companyDriverNote')}
                    </Text>
                  </View>

                  {employmentType === 'company-driver' && (
                    <>
                      <View style={styles.fieldWrap}>
                        <Text style={[styles.label, { textAlign }]}>{t('auth.fleetName')}</Text>
                        <TextInput
                          style={[styles.input, { textAlign }]}
                          value={fleetName}
                          onChangeText={setFleetName}
                          placeholder={t('auth.fleetNamePlaceholder')}
                          placeholderTextColor={colors.line}
                        />
                      </View>
                      <View style={styles.fieldWrap}>
                        <Text style={[styles.label, { textAlign }]}>{t('auth.fleetDot')}</Text>
                        <TextInput
                          style={[styles.input, { textAlign }]}
                          value={fleetDot}
                          onChangeText={setFleetDot}
                          placeholder={t('auth.fleetDotPlaceholder')}
                          placeholderTextColor={colors.line}
                          autoCapitalize="characters"
                        />
                      </View>
                    </>
                  )}
                </>
              )}

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.truckTitle')}</Text>
                <Text style={[styles.mutedTiny, { textAlign }]}>
                  {t('auth.truckNote')}
                </Text>
                <View style={[styles.fieldsRow, isRTL && styles.rowReverseWrap]}>
                  <TextInput style={[styles.input, styles.inputHalf, { textAlign }]} value={truckMake} onChangeText={setTruckMake} placeholder={t('auth.truckMakePlaceholder')} placeholderTextColor={colors.line} />
                  <TextInput style={[styles.input, styles.inputHalf, { textAlign }]} value={truckModel} onChangeText={setTruckModel} placeholder={t('auth.truckModelPlaceholder')} placeholderTextColor={colors.line} />
                </View>
                <View style={[styles.fieldsRow, isRTL && styles.rowReverseWrap]}>
                  <TextInput style={[styles.input, styles.inputHalf, { textAlign }]} value={truckYear} onChangeText={setTruckYear} placeholder={t('auth.truckYearPlaceholder')} placeholderTextColor={colors.line} keyboardType="number-pad" />
                  <TextInput style={[styles.input, styles.inputHalf, { textAlign }]} value={truckPlate} onChangeText={setTruckPlate} placeholder={t('auth.truckPlatePlaceholder')} placeholderTextColor={colors.line} autoCapitalize="characters" />
                </View>
              </View>
            </>
          )}

          {mode === 'signup' && role === 'mechanic' && (
            <>
              <DocUpload
                label={t('auth.certification')}
                uri={docUri}
                uploadedText={t('auth.uploadedText')}
                tapToReplace={t('auth.tapToReplace')}
                tapToUpload={t('auth.tapToUpload')}
                onPick={pickDoc}
              />

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.yearsExperience')}</Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={years}
                  onChangeText={setYears}
                  placeholder="8"
                  placeholderTextColor={colors.line}
                  keyboardType="number-pad"
                />
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.servicesOffered')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {serviceCategories.map((s) => (
                    <Pressable key={s} style={[styles.chip, services.includes(s) && styles.chipSelected]} onPress={() => toggleService(s)}>
                      <Text style={[styles.chipText, services.includes(s) && styles.chipTextSelected]}>{t(`category.${s.toLowerCase()}`)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.serviceRadius')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {serviceRadiusOptions.map((r) => (
                    <Pressable key={r} style={[styles.chip, radius === r && styles.chipSelected]} onPress={() => setRadius(r)}>
                      <Text style={[styles.chipText, radius === r && styles.chipTextSelected]}>{r} km</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.mobileCapable')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {[true, false].map((v) => (
                    <Pressable key={String(v)} style={[styles.chip, mobileCapable === v && styles.chipSelected]} onPress={() => setMobileCapable(v)}>
                      <Text style={[styles.chipText, mobileCapable === v && styles.chipTextSelected]}>
                        {v ? t('auth.mobileCapableYes') : t('auth.mobileCapableNo')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.offersTowing')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {[true, false].map((v) => (
                    <Pressable key={String(v)} style={[styles.chip, offersTowing === v && styles.chipSelected]} onPress={() => setOffersTowing(v)}>
                      <Text style={[styles.chipText, offersTowing === v && styles.chipTextSelected]}>
                        {v ? t('auth.offersTowingYes') : t('auth.offersTowingNo')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.shopAddress')}</Text>
                <Text style={[styles.mutedTiny, { textAlign }]}>
                  {t('auth.shopAddressNote')}
                </Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={shopAddress}
                  onChangeText={setShopAddress}
                  placeholder={t('auth.shopAddressPlaceholder')}
                  placeholderTextColor={colors.line}
                />
                <Pressable style={styles.locateBtn} onPress={useCurrentLocationAsShop} disabled={locatingShop}>
                  <Check size={14} color={shopCoord ? colors.accentDark : colors.muted} strokeWidth={3} />
                  <Text style={styles.locateBtnText}>
                    {locatingShop ? t('auth.shopLocating') : shopCoord ? t('auth.shopLocationSet') : t('auth.shopUseLocation')}
                  </Text>
                </Pressable>
              </View>
            </>
          )}

          {mode === 'signup' && role === 'towing_company' && (
            <>
              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.towServiceArea')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {serviceRadiusOptions.map((r) => (
                    <Pressable key={r} style={[styles.chip, radius === r && styles.chipSelected]} onPress={() => setRadius(r)}>
                      <Text style={[styles.chipText, radius === r && styles.chipTextSelected]}>{r} km</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.towVehicleTypes')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverseWrap]}>
                  {towVehicleTypeOptions.map((v) => (
                    <Pressable key={v} style={[styles.chip, towVehicleTypes.includes(v) && styles.chipSelected]} onPress={() => toggleVehicleType(v)}>
                      <Text style={[styles.chipText, towVehicleTypes.includes(v) && styles.chipTextSelected]}>{t(`auth.towVehicleType.${v}`)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.towFleetSize')}</Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={fleetSize}
                  onChangeText={setFleetSize}
                  placeholder="3"
                  placeholderTextColor={colors.line}
                  keyboardType="number-pad"
                />
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { textAlign }]}>{t('auth.towPricingBasis')}</Text>
                <TextInput
                  style={[styles.input, { textAlign }]}
                  value={pricingBasis}
                  onChangeText={setPricingBasis}
                  placeholder={t('auth.towPricingBasisPlaceholder')}
                  placeholderTextColor={colors.line}
                />
              </View>
            </>
          )}

          <View style={{ flex: 1, minHeight: 20 }} />
          <PrimaryButton
            label={loading ? '…' : mode === 'login' ? t('auth.logInBtn') : t('auth.createAccountBtn')}
            onPress={submit}
            disabled={loading || email.trim().length === 0 || password.length === 0}
          />

          {mode === 'signup' && (
            <View style={[styles.verifyNote, isRTL && styles.rowReverse]}>
              <IdCard size={16} color={colors.muted} />
              <Text style={[styles.muted, { textAlign }]}>
                {role === 'driver' ? t('auth.verifyNoteDriver') : role === 'mechanic' ? t('auth.verifyNoteMechanic') : t('auth.verifyNoteTowing')}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16, flexGrow: 1 },
  tabs: { flexDirection: 'row', borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, overflow: 'hidden' },
  rowReverse: { flexDirection: 'row-reverse' },
  rowReverseWrap: { flexDirection: 'row-reverse', flexWrap: 'wrap' },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  tabActive: { backgroundColor: colors.ink },
  tabText: { fontWeight: '700', color: colors.ink },
  tabTextActive: { color: '#fff' },
  fieldWrap: { gap: 6 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  input: { height: 50, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 12, flex: 1 },
  mutedTiny: { color: colors.muted, fontSize: 11 },
  verifyNote: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  forgotLink: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 6 },
  error: { color: '#c0392b', fontSize: 13 },
  confirmBanner: { gap: 4, padding: 12, borderRadius: radii.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine },
  confirmTitle: { fontWeight: '700', color: colors.ink, fontSize: 13 },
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
  inputHalf: { flex: 1 },
  locateBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  locateBtnText: { color: colors.accentDark, fontWeight: '700', fontSize: 12 },
});
