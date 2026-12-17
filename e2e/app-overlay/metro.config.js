const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const STUBS = {
  '@maplibre/maplibre-react-native': 'map-stub.js',
  '@react-native-google-signin/google-signin': 'google-stub.js',
};
const config = getDefaultConfig(__dirname);
config.resolver.resolveRequest = (context, name, platform) =>
  STUBS[name]
    ? { type: 'sourceFile', filePath: path.join(__dirname, STUBS[name]) }
    : context.resolveRequest(context, name, platform);
module.exports = config;
