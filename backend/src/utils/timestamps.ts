import { Decimal } from 'decimal.js';
import { D } from './decimal.js';

export function secondsBetween(start: Date, end: Date): Decimal {
  const diffMs = Math.max(0, end.getTime() - start.getTime());
  return D(diffMs).div(1000);
}

export function hoursBetween(start: Date, end: Date): Decimal {
  return secondsBetween(start, end).div(3600);
}

export function minutesBetween(start: Date, end: Date): Decimal {
  return secondsBetween(start, end).div(60);
}
