import { expect, test } from 'vitest';
import { blankSlide, chartOf, complete } from './api';

test('a slide is complete when it can be presented', () => {
  const poll = { ...blankSlide('CHOICE'), title: 'Where?' };
  expect(complete({ ...poll, options: ['Here', ' '] })).toBe(false);
  expect(complete({ ...poll, options: ['Here', 'There'] })).toBe(true);
  const election = { ...blankSlide('ELECTION'), title: 'Who?' };
  expect(complete(election)).toBe(false);
  expect(complete({ ...election, lists: [{ name: '', candidates: ['Ada'] }] })).toBe(true);
  expect(complete({ ...election, lists: [{ name: 'Red', candidates: ['Ada'] }, { name: '', candidates: ['Bo'] }] })).toBe(false);
});

test('charts that show parts of a whole need one answer per person', () => {
  const poll = { ...blankSlide('CHOICE'), chart: 'FAN' as const };
  expect(chartOf(poll)).toBe('FAN');
  expect(chartOf({ ...poll, multiple: true })).toBe('BARS');
  const rating = { ...blankSlide('SCALE'), chart: 'WEB' as const };
  expect(chartOf({ ...rating, options: ['a', 'b'] })).toBe('BARS');
  expect(chartOf({ ...rating, options: ['a', 'b', 'c'] })).toBe('WEB');
});
