export function formatMuskCounter(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0.000000';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 6,
    maximumFractionDigits: 6,
  });
}

export function formatMuskCompact(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0.00';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export function formatTokensPerMinute(ratePerMinute: number): string {
  if (!Number.isFinite(ratePerMinute) || ratePerMinute < 0) return '0';
  if (Number.isInteger(ratePerMinute)) {
    return ratePerMinute.toLocaleString('en-US');
  }
  return ratePerMinute.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

export function formatMultiplier(multiplier: number): string {
  if (!Number.isFinite(multiplier) || multiplier <= 0) return '1×';
  return `${Number.isInteger(multiplier) ? multiplier : Number(multiplier.toFixed(2))}×`;
}

function formatCompactUnitValue(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  const rounded = Number(value.toFixed(2));
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatVirtualPowerFromWatts(watts: number): string {
  if (!Number.isFinite(watts) || watts <= 0) return '0 W';
  if (watts < 1_000) return `${formatCompactUnitValue(watts)} W`;
  if (watts < 1_000_000) return `${formatCompactUnitValue(watts / 1_000)} kW`;
  if (watts < 1_000_000_000) return `${formatCompactUnitValue(watts / 1_000_000)} MW`;
  return `${formatCompactUnitValue(watts / 1_000_000_000)} GW`;
}

export function formatVirtualPowerFromKw(kw: number): string {
  if (!Number.isFinite(kw) || kw <= 0) return '0 W';
  return formatVirtualPowerFromWatts(kw * 1_000);
}

export function formatKilowattsRaw(kw: number): string {
  if (!Number.isFinite(kw) || kw <= 0) return '0 kW';
  return `${Math.round(kw).toLocaleString('en-US')} kW`;
}

export function formatVirtualEnergyWh(wh: number): string {
  if (!Number.isFinite(wh) || wh <= 0) return '0 Wh';
  if (wh < 1_000) return `${formatCompactUnitValue(wh)} Wh`;
  if (wh < 1_000_000) return `${formatCompactUnitValue(wh / 1_000)} kWh`;
  if (wh < 1_000_000_000) return `${formatCompactUnitValue(wh / 1_000_000)} MWh`;
  return `${formatCompactUnitValue(wh / 1_000_000_000)} GWh`;
}

export function formatMiningRate(ratePerHour: number): string {
  if (!Number.isFinite(ratePerHour) || ratePerHour < 0) return '0';
  return ratePerHour.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatUsdValue(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '$0.00';
  if (value > 0 && value < 0.01) {
    return `$${value.toFixed(4)}`;
  }
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatRocketPrice(priceUsd: number): string {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return 'FREE';
  return `$${priceUsd.toFixed(2)}`;
}

export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

export function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function truncateAddress(address: string, head = 8, tail = 6): string {
  if (!address || address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}
