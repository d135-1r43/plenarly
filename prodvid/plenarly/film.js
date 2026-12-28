// What the recorder (record-ui.mjs) and the film (scene.html) have to agree on: when people answer, and what.
globalThis.FILM = (() => {
  const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  /** One entry per person: seat, choice and the second of the clip at which the answer arrives. */
  function crowd(seed, counts, from, to) {
    const r = rng(seed);
    const people = counts.flatMap((c, o) => Array(c).fill(o)).map((o) => ({ o, k: r() })).sort((a, b) => a.k - b.k);
    const n = people.length;
    const seats = people.map((_, i) => i).map((i) => ({ i, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.i);
    // Slow start, a rush, a few latecomers
    return people.map((p, i) => { const u = (i + .5) / n; return { o: p.o, seat: seats[i], at: from + (to - from) * (0.5 - Math.sin(Math.asin(1 - 2 * u) / 3)) }; });
  }
  return {
    LEAD: .2, // every clip starts this long before its beat
    crowd,
    lobby: crowd(3, [150], .5, 3.6),
    poll: crowd(5, [58, 21, 41, 30], 1.0, 3.2),
    retro: crowd(8, [9], .4, 1.7),
    lecture: crowd(11, [150], .35, 2.9),
    club: crowd(17, [64], .2, 1.5),
    CLUB_REVEAL: 1.75,
    RETRO_RANK: 2.25,
  };
})();
