import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const disabledInTest = () => env.NODE_ENV === 'test';

export const generalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabledInTest,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again shortly.' },
    message: 'Too many requests. Please try again shortly.',
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabledInTest,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts.' },
    message: 'Too many authentication attempts.',
  },
});

export const financialRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabledInTest,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many financial requests. Slow down.' },
    message: 'Too many financial requests. Slow down.',
  },
});
