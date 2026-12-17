// Test entry for the phone app in a browser. Three things differ from the phone:
// the native map and the Google account picker are replaced (metro.config.js),
// and native alerts, which react-native-web ignores, answer with their last
// (confirm) button.
import { Alert } from 'react-native';
import { registerRootComponent } from 'expo';
import App from './App';

Alert.alert = (_title, _message, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); };
registerRootComponent(App);
