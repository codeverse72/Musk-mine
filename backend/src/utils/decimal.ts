import { Decimal } from 'decimal.js';

export { Decimal };

Decimal.set({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = Decimal.Value;

export function D(value: DecimalInput): Decimal {
  return new Decimal(value);
}

export function toFixedString(value: DecimalInput, decimals = 8): string {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_DOWN).toFixed(decimals);
}

export function toTrimmedString(value: DecimalInput, decimals = 8): string {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_DOWN).toString();
}

export function toNumericNumber(value: DecimalInput, decimals = 8): number {
  return Number(D(value).toDecimalPlaces(decimals, Decimal.ROUND_DOWN).toString());
}

export function clampDecimal(value: Decimal, min: Decimal, max: Decimal): Decimal {
  if (value.lt(min)) return min;
  if (value.gt(max)) return max;
  return value;
}
