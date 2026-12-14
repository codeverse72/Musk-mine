-- Seed authoritative 8-tier launch rockets & initial economy settings

INSERT INTO rockets (
  id, display_order, level, name, tier_label, price_usdt, multiplier,
  mining_speed_per_min, power_kw, energy_consumption_per_hour, required_level,
  image_path, svg_variant, description, is_active
) VALUES
  (
    'falcon-starter', 1, 1, 'Falcon Starter', 'Tier 1 · 1× Base Rig',
    0, 1, 30, 1000000, 10000, 1,
    '/src/assets/images/falcon_starter_full_1797261530269.jpg', NULL,
    'Single-core orbital rig outputting 1 GW (1,000,000 kW) virtual power for 30 MUSK/min.', TRUE
  ),
  (
    'falcon-x', 2, 2, 'Falcon X', 'Tier 2 · 1.5× Twin-Stage',
    1.99, 1.5, 45, 1500000, 15000, 1,
    '/src/assets/images/rocket_falcon_x_1797160184144.jpg', NULL,
    'Titanium grid-fin booster delivering 1.5 GW virtual power and 45 MUSK/min.', TRUE
  ),
  (
    'falcon-heavy', 3, 3, 'Falcon Heavy', 'Tier 3 · 2× Triple-Core',
    4.99, 2, 60, 2000000, 20000, 1,
    '/src/assets/images/rocket_falcon_heavy_1797160184518.jpg', NULL,
    'Three parallel brushed-steel booster cores outputting 2 GW power and 60 MUSK/min.', TRUE
  ),
  (
    'starship-explorer', 4, 4, 'Starship Explorer', 'Tier 4 · 3× Lunar Transit',
    9.99, 3, 90, 3000000, 30000, 1,
    NULL, 'starship_explorer',
    'Cryo-alloy lunar transit hull rated at 3 GW virtual power for 90 MUSK/min.', TRUE
  ),
  (
    'starship-pro', 5, 5, 'Starship Pro', 'Tier 5 · 4× Interplanetary',
    19.99, 4, 120, 4000000, 40000, 1,
    '/src/assets/images/rocket_starship_pro_1797160183656.jpg', NULL,
    'Mirror-polished spacecraft delivering 4 GW virtual power and 120 MUSK/min.', TRUE
  ),
  (
    'mars-pioneer', 6, 6, 'Mars Pioneer', 'Tier 6 · 6× Belt Harvester',
    39.99, 6, 180, 6000000, 60000, 1,
    NULL, 'mars_pioneer',
    'Twin regolith harvesters engineered for 6 GW virtual power and 180 MUSK/min.', TRUE
  ),
  (
    'mars-titan', 7, 7, 'Mars Titan', 'Tier 7 · 8× Heavy Cruiser',
    79.99, 8, 240, 8000000, 80000, 1,
    '/src/assets/images/rocket_mars_titan_1797160185264.jpg', NULL,
    'Heavy industrial gunmetal cruiser generating 8 GW virtual power and 240 MUSK/min.', TRUE
  ),
  (
    'galactic-commander', 8, 8, 'Galactic Commander', 'Tier 8 · 12× Flagship',
    149.99, 12, 360, 12000000, 100000, 1,
    '/src/assets/images/rocket_galactic_commander_1797160186595.jpg', NULL,
    'Stealth carbon-titanium flagship outputting 12 GW virtual power and 360 MUSK/min.', TRUE
  )
ON CONFLICT (id) DO UPDATE SET
  display_order = EXCLUDED.display_order,
  level = EXCLUDED.level,
  name = EXCLUDED.name,
  tier_label = EXCLUDED.tier_label,
  price_usdt = EXCLUDED.price_usdt,
  multiplier = EXCLUDED.multiplier,
  mining_speed_per_min = EXCLUDED.mining_speed_per_min,
  power_kw = EXCLUDED.power_kw,
  energy_consumption_per_hour = EXCLUDED.energy_consumption_per_hour,
  required_level = EXCLUDED.required_level,
  image_path = EXCLUDED.image_path,
  svg_variant = EXCLUDED.svg_variant,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

INSERT INTO economy_settings (
  version,
  base_mining_rate,
  base_power_kw,
  musk_per_usd,
  max_energy_kwh,
  energy_regeneration_kwh_per_hour,
  energy_consumption_factor,
  minimum_token_sale_musk,
  minimum_withdrawal_usdt,
  withdrawal_fee_usdt,
  minimum_deposit_usdt,
  verification_deposit_usd,
  required_verified_referrals,
  daily_token_issuance_limit,
  max_outstanding_liability_usd,
  per_user_daily_mining_limit,
  reward_reserve_usd,
  global_mining_paused,
  emergency_withdrawal_paused,
  rocket_purchase_paused,
  change_reason,
  is_current
) VALUES (
  1,
  30,
  1000000,
  10000,
  1000000,
  1000,
  0.01,
  100,
  5,
  0,
  2,
  2,
  20,
  100000000,
  100000,
  10000000,
  10000,
  FALSE,
  FALSE,
  FALSE,
  'Initial launch economy parameters',
  TRUE
)
ON CONFLICT (version) DO NOTHING;
