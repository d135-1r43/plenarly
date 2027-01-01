import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { blankSlide, type AudienceView } from '../api';
import { en } from '../i18n/en';
import Attend from './Attend';

/** The server's end of the connection. */
class Line {
  static all: Line[] = [];
  static OPEN = 1;
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (e: { data: string }) => void;
  constructor() { Line.all.push(this); }
  send(m: string) { this.sent.push(JSON.parse(m)); }
  close() {}
  open() { this.readyState = 1; act(() => this.onopen?.()); }
  drop() { this.readyState = 3; act(() => this.onclose?.()); }
  says(m: object) { act(() => this.onmessage?.({ data: JSON.stringify(m) })); }
  get answers() { return this.sent.filter((m) => m.t === 'answer'); }
}
const line = () => Line.all.at(-1)!;

const slide = { ...blankSlide('CHOICE'), id: 'pick', title: 'Where?', options: ['Lake', 'Roof'] };
const view = (more: Partial<AudienceView> = {}): AudienceView => ({
  t: 'audience', title: 'All-hands', index: 0, total: 1, slide, step: 0, ideas: null, asked: 7, closed: false,
  mine: { picks: [], ratings: [], texts: [], ballot: null }, turnout: null, qaOpen: true, questions: [], ...more,
});
const picked = (...picks: number[]) => view({ mine: { picks, ratings: [], texts: [], ballot: null } });
const option = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Line);
  vi.stubGlobal('scrollTo', () => {});
  Line.all = [];
  render(<MemoryRouter initialEntries={['/s/123456']}><Routes><Route path="/s/:code" element={<Attend />} /></Routes></MemoryRouter>);
  line().open();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const reconnect = () => {
  act(() => { vi.advanceTimersByTime(10_000); });
  line().open();
};

test('a vote tapped without a connection is sent once there is one', () => {
  line().says(picked(0));
  line().drop();
  fireEvent.click(option('Roof'));
  expect(option('Roof').checked).toBe(true);
  reconnect();
  expect(line().sent[0].t).toBe('join');
  expect(line().answers).toEqual([{ t: 'answer', slide: 'pick', asked: 7, picks: [1] }]);
  line().says(picked(0));
  expect(option('Roof').checked).toBe(true);
  line().says(picked(1));
  expect(line().answers).toHaveLength(1);
});

test('a vote that got lost on a dead connection is sent again', () => {
  line().says(view());
  fireEvent.click(option('Lake'));
  expect(line().answers).toHaveLength(1);
  line().drop();
  reconnect();
  expect(line().answers).toHaveLength(1);
});

test('nothing is sent again when the vote had arrived', () => {
  line().says(picked(0));
  line().drop();
  reconnect();
  expect(line().answers).toHaveLength(0);
});

test('a refused vote does not look as if it counted', () => {
  line().says(picked(0));
  fireEvent.click(option('Roof'));
  line().says({ t: 'problem', reason: 'too-fast' });
  expect(option('Lake').checked).toBe(true);
});

test('looking at the questions keeps what somebody has written', () => {
  line().says(view({ slide: { ...slide, kind: 'OPEN' } }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Half an answer' } });
  const [toSlide, toQuestions] = screen.getAllByRole('button').filter((b) => b.closest('nav'));
  fireEvent.click(toQuestions);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Half a question' } });
  fireEvent.click(toSlide);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Half an answer');
  fireEvent.click(toQuestions);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Half a question');
});

test('a new slide is announced, and the focus goes to its heading', () => {
  line().says(view());
  const status = screen.getAllByRole('status')[0];
  expect(document.title).toBe('All-hands · Plenarly');
  option('Lake').focus();
  line().says(view({ index: 1, asked: 8, slide: { ...slide, id: 'next', title: 'When?' } }));
  expect(screen.getAllByRole('status')[0]).toBe(status);
  expect(status.textContent).toContain('2: When?');
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'When?' }));
});

test('a new slide does not take the focus from the questions', () => {
  line().says(view());
  fireEvent.click(screen.getAllByRole('button').filter((b) => b.closest('nav'))[1]);
  const box = screen.getByRole('textbox');
  box.focus();
  line().says(view({ index: 1, asked: 8, slide: { ...slide, id: 'next', title: 'When?' } }));
  expect(document.activeElement).toBe(box);
});

test('an unfinished question waits, and is no changed one once it is finished', () => {
  line().says(view({ slide: { ...slide, options: [] } }));
  expect(screen.getByRole('heading', { name: 'Where?' })).toBeTruthy();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText(en.slide.preparing)).toBeTruthy();
  line().says(view({ asked: 8 }));
  expect(option('Lake').checked).toBe(false);
  expect(screen.queryByText(en.slide.preparing)).toBeNull();
  expect(screen.queryByText(en.attend.changed)).toBeNull();
  line().says(view({ asked: 9 }));
  expect(screen.getByText(en.attend.changed)).toBeTruthy();
});
