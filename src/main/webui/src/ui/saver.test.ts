import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiError } from '../api';
import { Saver, type Status } from './saver';

/** Like DeckResource: refuses old versions, unless they bring what is there already. */
class Server {
  version = 0;
  content = 'a';
  requests = 0;
  trouble: 'lost request' | 'lost answer' | number | null = null;
  put = async (content: string, version: number) => {
    this.requests++;
    const trouble = this.trouble;
    this.trouble = null;
    if (trouble === 'lost request') throw new TypeError('Failed to fetch');
    if (typeof trouble === 'number') throw new ApiError(trouble);
    if (version !== this.version && content !== this.content) throw new ApiError(409);
    if (version === this.version) {
      this.version++;
      this.content = content;
    }
    if (trouble === 'lost answer') throw new TypeError('Failed to fetch');
    return this.version;
  };
}

let server: Server;
let saver: Saver<string>;
let status: Status;
beforeEach(() => {
  vi.useFakeTimers();
  server = new Server();
  saver = new Saver<string>('a', 0, server.put, (s) => { status = s; });
});
afterEach(() => { vi.useRealTimers(); });

test('a lost answer is no conflict, even if somebody has typed on', async () => {
  server.trouble = 'lost answer';
  saver.change('ab');
  await vi.advanceTimersByTimeAsync(1000);
  expect(status).toBe('unsaved');
  saver.change('abc');
  await vi.advanceTimersByTimeAsync(1000);
  expect(status).toBe('saved');
  expect(server.content).toBe('abc');
  expect(saver.dirty).toBe(false);
});

test('a lost request is repeated by itself', async () => {
  server.trouble = 'lost request';
  saver.change('ab');
  await vi.advanceTimersByTimeAsync(1000);
  expect(saver.dirty).toBe(true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.content).toBe('ab');
});

test('changes from another window are a conflict', async () => {
  server.version = 1;
  server.content = 'other';
  saver.change('ab');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(status).toBe('conflict');
  expect(server.content).toBe('other');
  expect(server.requests).toBe(1);
});

test('what the server refuses is not sent again and again', async () => {
  server.trouble = 400;
  saver.change('ab');
  await vi.advanceTimersByTimeAsync(20_000);
  expect(server.requests).toBe(1);
  saver.change('abc');
  expect(await saver.flush()).toBe(true);
});
