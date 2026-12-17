import type { EmploymentType } from '../data/fixtures';
import { vehicleTypes, type VehicleType } from './vehicle';

export type TowVehicleType = 'flatbed' | 'wheelLift' | 'heavyDuty';

export type LiveSignupProfile =
  | {
      role: 'driver';
      inviteToken: boolean;
      employmentType: EmploymentType;
      fleetName: string;
      fleetDot: string;
      /** Missing on sign-ups that were waiting for their email link when this was added. */
      truckType?: VehicleType | null;
      truckMake: string;
      truckModel: string;
      truckYear: string;
      truckPlate: string;
    }
  | {
      role: 'mechanic';
      services: string[];
      radius: number;
      mobileCapable: boolean;
      years: string;
      offersTowing: boolean;
      shopAddress: string;
      shopCoord: { latitude: number; longitude: number } | null;
    }
  | {
      role: 'towing_company';
      radius: number;
      vehicleTypes: TowVehicleType[];
      fleetSize: string;
      pricingBasis: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isOptionalInteger(value: string): boolean {
  return value === '' || /^\d+$/.test(value);
}

export function isLiveSignupProfile(value: unknown): value is LiveSignupProfile {
  if (!isRecord(value)) return false;
  if (value.role === 'driver') {
    return typeof value.inviteToken === 'boolean'
      && (value.employmentType === 'owner-operator' || value.employmentType === 'company-driver')
      && typeof value.fleetName === 'string'
      && typeof value.fleetDot === 'string'
      && (value.truckType == null || vehicleTypes.some((x) => x === value.truckType))
      && typeof value.truckMake === 'string'
      && typeof value.truckModel === 'string'
      && typeof value.truckYear === 'string'
      && isOptionalInteger(value.truckYear)
      && typeof value.truckPlate === 'string';
  }
  if (value.role === 'mechanic') {
    const shopCoord = value.shopCoord;
    return isStringArray(value.services)
      && typeof value.radius === 'number' && Number.isFinite(value.radius) && value.radius >= 0
      && typeof value.mobileCapable === 'boolean'
      && typeof value.years === 'string' && isOptionalInteger(value.years)
      && typeof value.offersTowing === 'boolean'
      && typeof value.shopAddress === 'string'
      && (shopCoord === null || (
        isRecord(shopCoord)
        && typeof shopCoord.latitude === 'number' && Number.isFinite(shopCoord.latitude)
        && typeof shopCoord.longitude === 'number' && Number.isFinite(shopCoord.longitude)
      ));
  }
  if (value.role === 'towing_company') {
    return typeof value.radius === 'number' && Number.isFinite(value.radius) && value.radius >= 0
      && Array.isArray(value.vehicleTypes)
      && value.vehicleTypes.every((item) => item === 'flatbed' || item === 'wheelLift' || item === 'heavyDuty')
      && typeof value.fleetSize === 'string' && isOptionalInteger(value.fleetSize)
      && typeof value.pricingBasis === 'string';
  }
  return false;
}
