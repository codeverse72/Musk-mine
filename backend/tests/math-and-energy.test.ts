import { describe, expect, it } from 'vitest';
import { createDefaultEconomySettings, formatEnergyDisplay, formatVirtualPowerDisplay } from '../src/config/economy.js';
import { DEFAULT_ROCKETS, getDefaultRocketById } from '../src/config/rockets.js';
import { MemoryRepository } from '../src/database/memoryRepository.js';
import { computeEnergyInterval } from '../src/services/energy.service.js';
import { settleMiningInTx } from '../src/services/mining.service.js';
import { findOrCreateTelegramUserInTx } from '../src/services/telegram.service.js';
import { D } from '../src/utils/decimal.js';

describe('Mining, Power, Energy & Token Conversion Math', () => {
  it('computes exact mining speeds for all 8 launch rockets', () => {
    const expected: Record<string, string> = {
      'falcon-starter': '30',
      'falcon-x': '45',
      'falcon-heavy': '60',
      'starship-explorer': '90',
      'starship-pro': '120',
      'mars-pioneer': '180',
      'mars-titan': '240',
      'galactic-commander': '360',
    };

    for (const [id, rate] of Object.entries(expected)) {
      const rocket = getDefaultRocketById(id);
      expect(rocket).toBeDefined();
      expect(rocket!.miningSpeedPerMin).toBe(rate);
    }

    const galactic = getDefaultRocketById('galactic-commander')!;
    expect(galactic.miningSpeedPerHour).toBe('21600');
    expect(D(galactic.miningSpeedPerHour).mul(24).toString()).toBe('518400');
  });

  it('computes virtual power in kW and display units (GW/MW/kW/W)', () => {
    const starter = formatVirtualPowerDisplay(getDefaultRocketById('falcon-starter')!.powerKw);
    const starshipPro = formatVirtualPowerDisplay(getDefaultRocketById('starship-pro')!.powerKw);
    const galactic = formatVirtualPowerDisplay(getDefaultRocketById('galactic-commander')!.powerKw);

    expect(starter.kw).toBe('1000000');
    expect(starter.display).toBe('1 GW');
    expect(starshipPro.kw).toBe('4000000');
    expect(starshipPro.display).toBe('4 GW');
    expect(galactic.kw).toBe('12000000');
    expect(galactic.display).toBe('12 GW');
    expect(formatEnergyDisplay('1000000').display).toBe('1 GWh');
  });

  it('converts MUSK to USD with exact decimal arithmetic', () => {
    const economy = createDefaultEconomySettings();
    const cases: Array<[string, string]> = [
      ['100', '0.01'],
      ['10000', '1'],
      ['100000', '10'],
      ['1000000', '100'],
    ];

    for (const [musk, expectedUsd] of cases) {
      expect(D(musk).div(economy.muskPerUsd).toString()).toBe(expectedUsd);
    }
  });

  it('calculates energy regeneration, consumption, depletion stop, and no negative/overflow bounds', () => {
    const economy = createDefaultEconomySettings();
    const start = new Date('2026-01-01T00:00:00.000Z');

    // Falcon Starter: 1,000,000 kWh capacity, 10,000 kWh/hr consumption, 1,000 kWh/hr regen => net drain 9,000 kWh/hr
    // Over 10 hours: consumed 100,000 kWh, regen 10,000 kWh => 910,000 kWh remaining
    const tenHoursLater = new Date(start.getTime() + 10 * 3600 * 1000);
    const step1 = computeEnergyInterval({
      energy: {
        userId: 'u1',
        energyAvailableKwh: '1000000',
        energyCapacityKwh: '1000000',
        regenerationPerHourKwh: '1000',
        consumptionPerHourKwh: '10000',
        lastSettledAt: start,
        updatedAt: start,
      },
      miningStatus: 'ACTIVE',
      economy,
      from: start,
      to: tenHoursLater,
    });
    expect(step1.activeSeconds.toString()).toBe('36000');
    expect(step1.energyAvailableAfterKwh.toString()).toBe('910000');
    expect(step1.nextMiningStatus).toBe('ACTIVE');

    // Over 150 hours (exceeds depletion at 1,000,000 / 9,000 = 111.111... hours):
    // Mining stops at depletion; remaining 38.888... hours only regenerate energy, zero negative energy, zero extra mining!
    const after150Hours = new Date(start.getTime() + 150 * 3600 * 1000);
    const step2 = computeEnergyInterval({
      energy: {
        userId: 'u1',
        energyAvailableKwh: '1000000',
        energyCapacityKwh: '1000000',
        regenerationPerHourKwh: '1000',
        consumptionPerHourKwh: '10000',
        lastSettledAt: start,
        updatedAt: start,
      },
      miningStatus: 'ACTIVE',
      economy,
      from: start,
      to: after150Hours,
    });
    const expectedActiveSec = D('1000000').div(D('9000').div(3600));
    expect(step2.activeSeconds.toDecimalPlaces(4).toString()).toBe(expectedActiveSec.toDecimalPlaces(4).toString());
    expect(step2.energyAvailableAfterKwh.gte(0)).toBe(true);
    expect(step2.energyAvailableAfterKwh.lte('1000000')).toBe(true);
    expect(step2.depletedDuringInterval).toBe(true);
    expect(step2.nextMiningStatus).toBe('LOW_ENERGY');

    // Paused mining never exceeds capacity during regeneration
    const pausedStep = computeEnergyInterval({
      energy: {
        userId: 'u1',
        energyAvailableKwh: '999500',
        energyCapacityKwh: '1000000',
        regenerationPerHourKwh: '1000',
        consumptionPerHourKwh: '10000',
        lastSettledAt: start,
        updatedAt: start,
      },
      miningStatus: 'PAUSED',
      economy,
      from: start,
      to: tenHoursLater,
    });
    expect(pausedStep.activeSeconds.toString()).toBe('0');
    expect(pausedStep.energyAvailableAfterKwh.toString()).toBe('1000000');
  });

  it('settles mining accurately across simulated Render server downtime and stops after depletion', async () => {
    let clock = new Date('2026-06-01T00:00:00.000Z');
    const repo = new MemoryRepository({ now: () => clock });

    const { user } = await repo.withTransaction((tx) =>
      findOrCreateTelegramUserInTx(tx, { id: 101, first_name: 'Alice', username: 'alice' }),
    );

    // Verify all 8 rockets exist in seeded repo
    const rockets = await repo.read((tx) => tx.listRockets());
    expect(rockets.length).toBe(DEFAULT_ROCKETS.length);

    // Advance 60 minutes -> Falcon Starter (30/min) yields 1,800 MUSK
    clock = new Date(clock.getTime() + 60 * 60 * 1000);
    const settled1 = await repo.withTransaction((tx) => settleMiningInTx(tx, user.id, 'test_1h'));
    expect(D(settled1.tokens.availableMusk).toString()).toBe('1800');
    expect(settled1.session.miningStatus).toBe('ACTIVE');

    // Advance 200 hours -> energy depletes at 111.111...h total; mining pauses at exhaustion
    clock = new Date(clock.getTime() + 200 * 60 * 60 * 1000);
    const settled2 = await repo.withTransaction((tx) => settleMiningInTx(tx, user.id, 'test_deplete'));
    expect(settled2.session.miningStatus).toBe('LOW_ENERGY');

    // Total active hours from 1,000,000 kWh with 9,000 kWh/hr net drain = 1,000,000 / 9,000 = 111.111111...h -> * 1800 MUSK/hr = 200,000 MUSK
    expect(D(settled2.tokens.totalMinedMusk).toDecimalPlaces(2).toString()).toBe('200000');

    // Advance another 10 hours while LOW_ENERGY -> zero additional tokens credited, energy regenerates
    const minedBeforeIdle = settled2.tokens.totalMinedMusk;
    clock = new Date(clock.getTime() + 10 * 60 * 60 * 1000);
    const settled3 = await repo.withTransaction((tx) => settleMiningInTx(tx, user.id, 'test_idle'));
    expect(settled3.tokens.totalMinedMusk).toBe(minedBeforeIdle);
    expect(D(settled3.energy.energyAvailableKwh).gt(settled2.energy.energyAvailableKwh)).toBe(true);
  });
});
