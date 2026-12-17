import { isLiveSignupProfile } from './signupProfile';

const assert = (condition: boolean, message: string) => {
  if (!condition) throw new Error(message);
};

assert(isLiveSignupProfile({
  role: 'driver',
  inviteToken: false,
  employmentType: 'owner-operator',
  fleetName: '',
  fleetDot: '',
  truckMake: 'Freightliner',
  truckModel: 'Cascadia',
  truckYear: '2022',
  truckPlate: 'ABC123',
}), 'valid driver signup profile should be accepted');

const driver = { role: 'driver', inviteToken: false, employmentType: 'owner-operator', fleetName: '', fleetDot: '', truckMake: 'MAN', truckModel: 'TGX', truckYear: '2022', truckPlate: '34 ABC 123' };
assert(isLiveSignupProfile({ ...driver, truckType: 'tractor' }), 'vehicle type should be accepted');
assert(!isLiveSignupProfile({ ...driver, truckType: 'spaceship' }), 'unknown vehicle type should be rejected');

assert(!isLiveSignupProfile({
  role: 'driver',
  inviteToken: false,
  employmentType: 'owner-operator',
  fleetName: '',
  fleetDot: '',
  truckMake: 'Freightliner',
  truckModel: 'Cascadia',
  truckYear: 'not-a-year',
  truckPlate: 'ABC123',
}), 'malformed optional vehicle year should be rejected');

assert(isLiveSignupProfile({
  role: 'mechanic',
  services: ['engine'],
  radius: 25,
  mobileCapable: true,
  years: '5',
  offersTowing: false,
  shopAddress: 'Main Street',
  shopCoord: { latitude: 40, longitude: -70 },
}), 'valid mechanic signup profile should be accepted');

assert(!isLiveSignupProfile({
  role: 'towing_company',
  radius: -1,
  vehicleTypes: ['flatbed'],
  fleetSize: '2',
  pricingBasis: 'per mile',
}), 'negative service radius should be rejected');

console.log('signupProfile ok');
