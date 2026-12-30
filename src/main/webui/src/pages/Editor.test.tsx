import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { blankSlide } from '../api';
import { en } from '../i18n/en';
import Editor from './Editor';

let online: boolean;
let status: number;
let saves: { title: string }[];

/** One presentation with one slide, and no running session. */
async function server(url: string, init?: RequestInit) {
  if (!online) throw new TypeError('Failed to fetch');
  if (url.endsWith('/sessions')) return Response.json([]);
  if (url.endsWith('/allowance') || url.endsWith('/invitations')) return Response.json({ available: true, left: 9 });
  if (status !== 200) return new Response(null, { status });
  const deck = { id: 1, title: 'Talk', slides: [{ ...blankSlide('CONTENT'), title: 'Hello' }], version: saves.length, updatedAt: '' };
  if (init?.method !== 'PUT') return Response.json(deck);
  saves.push(JSON.parse(init.body as string));
  return Response.json({ ...deck, version: saves.length });
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const type = (title: string) => fireEvent.change(screen.getByLabelText(en.editor.title), { target: { value: title } });
let router: ReturnType<typeof createMemoryRouter>;

async function open() {
  router = createMemoryRouter([{ path: '/decks/:id', element: <Editor /> }, { path: '/', element: <p>Home</p> }], { initialEntries: ['/decks/1'] });
  render(<RouterProvider router={router} />);
  await wait(10);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', server);
  online = true;
  status = 200;
  saves = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('leaving saves first and asks nothing', async () => {
  await open();
  type('Better talk');
  await act(() => router.navigate('/'));
  await wait(10);
  expect(saves.map((s) => s.title)).toEqual(['Better talk']);
  expect(screen.getByText('Home')).toBeTruthy();
});

test('leaving without a connection asks before the changes are lost', async () => {
  await open();
  online = false;
  type('Better talk');
  await act(() => router.navigate('/'));
  await wait(10);
  expect(screen.getByText(en.editor.leave)).toBeTruthy();
  expect(router.state.location.pathname).toBe('/decks/1');
  fireEvent.click(screen.getByText(en.editor.leaveAnyway));
  await wait(10);
  expect(screen.getByText('Home')).toBeTruthy();
});

test('presenting without a connection says why nothing happens', async () => {
  await open();
  online = false;
  type('Better talk');
  fireEvent.click(screen.getByText(en.decks.present));
  await wait(10);
  expect(screen.getByRole('alert').textContent).toContain(en.decks.failed.open);
});

test('only a missing presentation is reported as missing', async () => {
  status = 503;
  await open();
  expect(screen.getByRole('alert').textContent).toContain(en.loadFailed);
  status = 200;
  fireEvent.click(screen.getByText(en.again));
  await wait(10);
  expect(screen.getByLabelText<HTMLInputElement>(en.editor.title).value).toBe('Talk');
  cleanup();
  status = 404;
  await open();
  expect(screen.getByText(en.editor.gone)).toBeTruthy();
});
