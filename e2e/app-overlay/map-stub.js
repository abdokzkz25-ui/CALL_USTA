// MapLibre's React Native package has no web version.
const React = require('react');
const { View } = require('react-native');

const camera = { easeTo() {}, flyTo() {}, fitBounds() {} };
const Camera = React.forwardRef((_props, ref) => { React.useImperativeHandle(ref, () => camera); return null; });
const Map = ({ style, children }) => React.createElement(View, { style }, children);
const Nothing = () => null;
module.exports = { Map, Camera, ViewAnnotation: Nothing, Marker: Nothing, GeoJSONSource: Nothing, Layer: Nothing };
