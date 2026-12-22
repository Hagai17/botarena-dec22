// Deterministic randomness: one seed always makes the same 30 delivery orders.
// No wall clock and no Math.random anywhere in BotArena, so a duel log can be
// replayed byte for byte from its seed on any machine.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const MIN_ORDER_SIZE = 1;
export const MAX_ORDER_SIZE = 5;
export const MIN_CEILING = 8;
export const MAX_CEILING = 28;

/** mulberry32: tiny fast seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit hash of a string, used for log hashes and per-bot seeds. */
export function hashString(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
}

/** Short readable hash of a duel log, e.g. "a3f9c1e7". */
export function shortHash(text) {
  return Math.floor(hashString(text) % 0xffffffff).toString(16).padStart(8, '0');
}

/** Any integer the user types becomes a uint32 seed; text seeds hash down. */
export function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return Math.trunc(seed) >>> 0;
  const parsed = Number.parseInt(String(seed).trim(), 10);
  if (Number.isFinite(parsed) && String(parsed) === String(seed).trim()) return parsed >>> 0;
  return Math.floor(hashString(String(seed)) % 0xffffffff) >>> 0;
}

/**
 * The 30 delivery orders of a duel: size 1-5 capacity units, price ceiling
 * 8-28 points. A large order with a low ceiling may leave no bid above cost;
 * such an order goes to nobody, exactly as the rules say.
 */
export function generateOrderSequence(seed) {
  const rng = mulberry32(normalizeSeed(seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = MIN_ORDER_SIZE + Math.floor(rng() * (MAX_ORDER_SIZE - MIN_ORDER_SIZE + 1));
    const ceiling = MIN_CEILING + Math.floor(rng() * (MAX_CEILING - MIN_CEILING + 1));
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

/** A private deterministic stream for one bot on one order (Zufall-fix). */
export function botRandomFor(seed, botId, orderIndex, seat) {
  const mixed = normalizeSeed(seed) ^ Math.floor(hashString(`${botId}|${orderIndex}|${seat}`) % 0xffffffff);
  return mulberry32(mixed >>> 0)();
}
