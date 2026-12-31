import { expect, it } from 'vitest';
import { MINUTE } from '../src/core/engine';
import { clock, hours, timeLeft } from '../src/ui/format';

it('shows a balance as a clock', () => {
  expect([0, 1, 59_001, 14 * MINUTE + 5000, 75 * MINUTE].map(clock)).toEqual([
    '0:00',
    '0:01',
    '1:00',
    '14:05',
    '1:15:00',
  ]);
});

it('shows time earned in hours once there is an hour', () => {
  expect([0, 45, 60, 120, 605].map((min) => hours(min * MINUTE))).toEqual([
    '0m',
    '45m',
    '1h 00m',
    '2h 00m',
    '10h 05m',
  ]);
});

it('switches to seconds for the last minute', () => {
  expect([MINUTE + 1, MINUTE, 42_000].map(timeLeft)).toEqual(['2 min', '1:00', '0:42']);
});
