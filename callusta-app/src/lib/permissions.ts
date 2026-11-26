import { Alert, Linking } from 'react-native';

/** iOS/Android never re-show the system dialog once the user said no, so
 * the only way back is the app's page in Settings. */
export function promptOpenSettings(t: (k: string) => string) {
  Alert.alert(t('common.permTitle'), t('common.permBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.openSettings'), onPress: () => Linking.openSettings() },
  ]);
}
