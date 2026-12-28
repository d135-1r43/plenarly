const BETWEEN = /[\s<>()[\]{},;:"|„“”]+/;
const VALID = /^[\p{L}\p{N}.!#$%&'*+/=?^_`~-]{1,64}@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u;

/**
 * Finds the addresses in whatever somebody pastes: a column from a spreadsheet, a line from a mail program, any separators.
 * Anything doubtful is reported, never repaired, because a wrong guess would invite a stranger.
 */
export function addressesIn(text: string) {
  const emails = new Set<string>();
  const unclear: string[] = [];
  let doubles = 0;
  for (const line of text.split(/[\n;]/)) {
    if (!line.trim()) continue;
    const candidates = line.split(BETWEEN).filter((part) => part.includes('@')).map((part) => part.replace(/^['.]+|['.]+$/g, '').toLowerCase());
    if (!candidates.length) unclear.push(line.trim());
    for (const a of candidates) {
      if (a.length > 254 || a.includes('..') || !VALID.test(a)) unclear.push(a);
      else if (emails.has(a)) doubles++;
      else emails.add(a);
    }
  }
  return { emails: [...emails], doubles, unclear };
}
