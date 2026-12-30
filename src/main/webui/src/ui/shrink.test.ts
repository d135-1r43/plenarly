import { afterEach, expect, test, vi } from 'vitest';
import { fit, shrink } from './shrink';

const file = (type: string, size: number) => new Blob([new Uint8Array(size)], { type });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function browser(result: Blob | null) {
  const decode = vi.fn(async () => ({ width: 6000, height: 4000, close() {} }));
  vi.stubGlobal('createImageBitmap', decode);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {} } as never);
  const write = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(result));
  return { decode, write };
}

test('fits the longer side and never enlarges', () => {
  expect(fit(6000, 4000)).toEqual({ width: 1920, height: 1280 });
  expect(fit(1000, 4000)).toEqual({ width: 480, height: 1920 });
  expect(fit(800, 600)).toEqual({ width: 800, height: 600 });
});

test('photos get smaller, and transparent pictures stay transparent', async () => {
  const small = file('image/jpeg', 10);
  const { write } = browser(small);
  expect(await shrink(file('image/jpeg', 5_000_000))).toBe(small);
  expect(write.mock.lastCall![1]).toBe('image/jpeg');
  await shrink(file('image/png', 5_000_000));
  expect(write.mock.lastCall![1]).toBe('image/webp');
});

test('moving, small and unreadable pictures stay as they are', async () => {
  const { decode } = browser(file('image/jpeg', 10));
  for (const original of [file('image/gif', 5_000_000), file('image/webp', 5_000_000), file('image/jpeg', 1000)]) {
    expect(await shrink(original)).toBe(original);
  }
  expect(decode).not.toHaveBeenCalled();
  decode.mockRejectedValue(new Error('broken'));
  const broken = file('image/jpeg', 5_000_000);
  expect(await shrink(broken)).toBe(broken);
});

test('the original stays if the new one is larger', async () => {
  browser(file('image/webp', 900_000));
  const original = file('image/png', 500_000);
  expect(await shrink(original)).toBe(original);
});
