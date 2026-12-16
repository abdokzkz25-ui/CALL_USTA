const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.resolveRequest = (context, name, platform) =>
  name === '@maplibre/maplibre-react-native'
    ? { type: 'sourceFile', filePath: path.join(__dirname, 'map-stub.js') }
    : context.resolveRequest(context, name, platform);
module.exports = config;
