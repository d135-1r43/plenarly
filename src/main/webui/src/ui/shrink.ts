/** As wide or high as a large screen shows it. */
const EDGE = 1920;
/** Below this it isn't worth losing quality. */
const SMALL = 400_000;

/** The size that fits into the edge, never larger than before. */
export function fit(width: number, height: number) {
  const by = Math.min(1, EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) };
}

/**
 * Makes photos smaller, because every phone in the audience loads them at the same moment. GIF and WebP stay as they are, they may
 * move. If anything goes wrong, the original is good enough.
 */
export async function shrink(file: Blob): Promise<Blob> {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size <= SMALL) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const size = fit(image.width, image.height);
    const canvas = Object.assign(document.createElement('canvas'), size);
    canvas.getContext('2d')!.drawImage(image, 0, 0, size.width, size.height);
    image.close();
    // WebP keeps transparency. Browsers that can't write it make a PNG instead
    const type = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const small = await new Promise<Blob | null>((done) => { canvas.toBlob(done, type, .85); });
    return small && small.size < file.size ? small : file;
  } catch {
    return file;
  }
}
