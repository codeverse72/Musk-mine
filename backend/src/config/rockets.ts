import { Decimal } from 'decimal.js';
import { D } from '../utils/decimal.js';
import { BASE_MINING_RATE, BASE_POWER_KW, ENERGY_CONSUMPTION_FACTOR } from './economy.js';

export interface RocketDefinition {
  id: string;
  displayOrder: number;
  level: number;
  name: string;
  tierLabel: string;
  priceUsd: string; // Decimal string in USDT/USD
  multiplier: string;
  miningSpeedPerMin: string;
  miningSpeedPerHour: string;
  powerKw: string;
  powerWatts: string;
  energyConsumptionPerHourKwh: string;
  requiredLevel: number;
  imagePath?: string;
  svgVariant?: 'starship_explorer' | 'mars_pioneer';
  description: string;
  isActive: boolean;
}

interface RawRocket {
  id: string;
  displayOrder: number;
  level: number;
  name: string;
  tierLabel: string;
  priceUsd: string;
  multiplier: string;
  requiredLevel: number;
  imagePath?: string;
  svgVariant?: 'starship_explorer' | 'mars_pioneer';
  description: string;
}

const RAW_ROCKETS: RawRocket[] = [
  {
    id: 'falcon-starter',
    displayOrder: 1,
    level: 1,
    name: 'Falcon Starter',
    tierLabel: 'Tier 1 · 1× Base Rig',
    priceUsd: '0',
    multiplier: '1',
    requiredLevel: 1,
    imagePath: '/src/assets/images/falcon_starter_full_1797261530269.png',
    description: 'Single-core orbital rig outputting 1 GW (1,000,000 kW) virtual power for 30 MUSK/min.',
  },
  {
    id: 'falcon-x',
    displayOrder: 2,
    level: 2,
    name: 'Falcon X',
    tierLabel: 'Tier 2 · 1.5× Twin-Stage',
    priceUsd: '1.99',
    multiplier: '1.5',
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_falcon_x_1797160184144.png',
    description: 'Titanium grid-fin booster delivering 1.5 GW virtual power and 45 MUSK/min.',
  },
  {
    id: 'falcon-heavy',
    displayOrder: 3,
    level: 3,
    name: 'Falcon Heavy',
    tierLabel: 'Tier 3 · 2× Triple-Core',
    priceUsd: '4.99',
    multiplier: '2',
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_falcon_heavy_1797160184518.png',
    description: 'Three parallel brushed-steel booster cores outputting 2 GW power and 60 MUSK/min.',
  },
  {
    id: 'starship-explorer',
    displayOrder: 4,
    level: 4,
    name: 'Starship Explorer',
    tierLabel: 'Tier 4 · 3× Lunar Transit',
    priceUsd: '9.99',
    multiplier: '3',
    requiredLevel: 1,
    svgVariant: 'starship_explorer',
    description: 'Cryo-alloy lunar transit hull rated at 3 GW virtual power for 90 MUSK/min.',
  },
  {
    id: 'starship-pro',
    displayOrder: 5,
    level: 5,
    name: 'Starship Pro',
    tierLabel: 'Tier 5 · 4× Interplanetary',
    priceUsd: '19.99',
    multiplier: '4',
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_starship_pro_1797160183656.png',
    description: 'Mirror-polished spacecraft delivering 4 GW virtual power and 120 MUSK/min.',
  },
  {
    id: 'mars-pioneer',
    displayOrder: 6,
    level: 6,
    name: 'Mars Pioneer',
    tierLabel: 'Tier 6 · 6× Belt Harvester',
    priceUsd: '39.99',
    multiplier: '6',
    requiredLevel: 1,
    svgVariant: 'mars_pioneer',
    description: 'Twin regolith harvesters engineered for 6 GW virtual power and 180 MUSK/min.',
  },
  {
    id: 'mars-titan',
    displayOrder: 7,
    level: 7,
    name: 'Mars Titan',
    tierLabel: 'Tier 7 · 8× Heavy Cruiser',
    priceUsd: '79.99',
    multiplier: '8',
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_mars_titan_1797160185264.png',
    description: 'Heavy industrial gunmetal cruiser generating 8 GW virtual power and 240 MUSK/min.',
  },
  {
    id: 'galactic-commander',
    displayOrder: 8,
    level: 8,
    name: 'Galactic Commander',
    tierLabel: 'Tier 8 · 12× Flagship',
    priceUsd: '149.99',
    multiplier: '12',
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_galactic_commander_1797160186595.png',
    description: 'Stealth carbon-titanium flagship outputting 12 GW virtual power and 360 MUSK/min.',
  },
];

export function computeRocketDerivedStats(multiplierInput: Decimal.Value) {
  const m = D(multiplierInput);
  const miningSpeedPerMin = D(BASE_MINING_RATE).mul(m);
  const miningSpeedPerHour = miningSpeedPerMin.mul(60);
  const powerKw = D(BASE_POWER_KW).mul(m);
  const powerWatts = powerKw.mul(1000);
  const energyConsumptionPerHourKwh = powerKw.mul(ENERGY_CONSUMPTION_FACTOR);

  return {
    miningSpeedPerMin,
    miningSpeedPerHour,
    powerKw,
    powerWatts,
    energyConsumptionPerHourKwh,
  };
}

export const DEFAULT_ROCKETS: RocketDefinition[] = RAW_ROCKETS.map((r) => {
  const derived = computeRocketDerivedStats(r.multiplier);
  return {
    ...r,
    miningSpeedPerMin: derived.miningSpeedPerMin.toString(),
    miningSpeedPerHour: derived.miningSpeedPerHour.toString(),
    powerKw: derived.powerKw.toString(),
    powerWatts: derived.powerWatts.toString(),
    energyConsumptionPerHourKwh: derived.energyConsumptionPerHourKwh.toString(),
    isActive: true,
  };
});

export function getDefaultRocketById(id: string): RocketDefinition | undefined {
  return DEFAULT_ROCKETS.find((r) => r.id === id);
}
