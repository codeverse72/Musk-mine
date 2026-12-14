import { BASE_MINING_SPEED_PER_MINUTE, BASE_VIRTUAL_POWER_KW } from './constants';
import { RocketConfig } from '../types';

export function calculateMiningSpeedPerMinute(
  multiplier: number,
  basePerMinute = BASE_MINING_SPEED_PER_MINUTE,
): number {
  return Number((basePerMinute * multiplier).toFixed(4));
}

export function calculateMiningSpeedPerHour(
  multiplier: number,
  basePerMinute = BASE_MINING_SPEED_PER_MINUTE,
): number {
  return Number((calculateMiningSpeedPerMinute(multiplier, basePerMinute) * 60).toFixed(4));
}

export function calculateVirtualPowerKw(
  multiplier: number,
  basePowerKw = BASE_VIRTUAL_POWER_KW,
): number {
  return Math.round(basePowerKw * multiplier);
}

interface RawRocketEntry {
  id: string;
  displayOrder: number;
  level: number;
  name: string;
  tierLabel: string;
  priceUsd: number;
  currency: 'USD';
  multiplier: number;
  energyConsumptionPerHour: number;
  requiredLevel: number;
  imagePath?: string;
  svgVariant?: 'starship_explorer' | 'mars_pioneer';
  description: string;
}

const RAW_ROCKETS: RawRocketEntry[] = [
  {
    id: 'falcon-starter',
    displayOrder: 1,
    level: 1,
    name: 'Falcon Starter',
    tierLabel: 'Tier 1 · 1× Base Rig',
    priceUsd: 0,
    currency: 'USD',
    multiplier: 1,
    energyConsumptionPerHour: 15,
    requiredLevel: 1,
    imagePath: '/src/assets/images/falcon_starter_full_1797261530269.jpg',
    description: 'Single-core orbital rig outputting 1 GW (1,000,000 kW) virtual power for 30 MUSK/min.',
  },
  {
    id: 'falcon-x',
    displayOrder: 2,
    level: 2,
    name: 'Falcon X',
    tierLabel: 'Tier 2 · 1.5× Twin-Stage',
    priceUsd: 1.99,
    currency: 'USD',
    multiplier: 1.5,
    energyConsumptionPerHour: 20,
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_falcon_x_1797160184144.jpg',
    description: 'Titanium grid-fin booster delivering 1.5 GW virtual power and 45 MUSK/min.',
  },
  {
    id: 'falcon-heavy',
    displayOrder: 3,
    level: 3,
    name: 'Falcon Heavy',
    tierLabel: 'Tier 3 · 2× Triple-Core',
    priceUsd: 4.99,
    currency: 'USD',
    multiplier: 2,
    energyConsumptionPerHour: 25,
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_falcon_heavy_1797160184518.jpg',
    description: 'Three parallel brushed-steel booster cores outputting 2 GW power and 60 MUSK/min.',
  },
  {
    id: 'starship-explorer',
    displayOrder: 4,
    level: 4,
    name: 'Starship Explorer',
    tierLabel: 'Tier 4 · 3× Lunar Transit',
    priceUsd: 9.99,
    currency: 'USD',
    multiplier: 3,
    energyConsumptionPerHour: 35,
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
    priceUsd: 19.99,
    currency: 'USD',
    multiplier: 4,
    energyConsumptionPerHour: 45,
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_starship_pro_1797160183656.jpg',
    description: 'Mirror-polished spacecraft delivering 4 GW virtual power and 120 MUSK/min.',
  },
  {
    id: 'mars-pioneer',
    displayOrder: 6,
    level: 6,
    name: 'Mars Pioneer',
    tierLabel: 'Tier 6 · 6× Belt Harvester',
    priceUsd: 39.99,
    currency: 'USD',
    multiplier: 6,
    energyConsumptionPerHour: 60,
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
    priceUsd: 79.99,
    currency: 'USD',
    multiplier: 8,
    energyConsumptionPerHour: 80,
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_mars_titan_1797160185264.jpg',
    description: 'Heavy industrial gunmetal cruiser generating 8 GW virtual power and 240 MUSK/min.',
  },
  {
    id: 'galactic-commander',
    displayOrder: 8,
    level: 8,
    name: 'Galactic Commander',
    tierLabel: 'Tier 8 · 12× Flagship',
    priceUsd: 149.99,
    currency: 'USD',
    multiplier: 12,
    energyConsumptionPerHour: 100,
    requiredLevel: 1,
    imagePath: '/src/assets/images/rocket_galactic_commander_1797160186595.jpg',
    description: 'Stealth carbon-titanium flagship outputting 12 GW virtual power and 360 MUSK/min.',
  },
];

export const ROCKETS_CATALOG: RocketConfig[] = RAW_ROCKETS.map((entry) => {
  const powerOutputKw = calculateVirtualPowerKw(entry.multiplier);
  return {
    ...entry,
    powerOutputKw,
    powerOutputWatts: powerOutputKw * 1000,
    miningRatePerMinute: calculateMiningSpeedPerMinute(entry.multiplier),
    miningRatePerHour: calculateMiningSpeedPerHour(entry.multiplier),
  };
}).sort((a, b) => a.displayOrder - b.displayOrder);

export function getRocketById(id: string): RocketConfig {
  return ROCKETS_CATALOG.find((r) => r.id === id) ?? ROCKETS_CATALOG[0];
}
