import { expect, test } from 'vitest';
import { addressesIn } from './addresses';

test('finds addresses in whatever people paste', () => {
  const { emails, doubles, unclear } = addressesIn('Ben Müller <Ben@example.com>; anna@example.com, ben@example.com\n\ncy@example.org\t');
  expect(emails).toEqual(['ben@example.com', 'anna@example.com', 'cy@example.org']);
  expect(doubles).toBe(1);
  expect(unclear).toEqual([]);
});

test('reports what is doubtful instead of repairing it', () => {
  expect(addressesIn('Ada\nbo@example\ncy..di@example.org')).toEqual({ emails: [], doubles: 0, unclear: ['Ada', 'bo@example', 'cy..di@example.org'] });
});
