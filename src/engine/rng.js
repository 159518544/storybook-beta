// Python-compatible Mersenne Twister (random.Random) for exact
// Python/JS parity: same integer seed => same shuffle sequence as
// CPython's random.Random(seed).shuffle().  Implements init_by_array
// seeding, getrandbits, _randbelow and Fisher-Yates shuffle exactly
// as CPython does.  This is what makes a browser game seed mean the
// same initial decks as the Python engine for the same seed.
const N = 624, M = 397;
const MATRIX_A = 0x9908b0df, UPPER_MASK = 0x80000000, LOWER_MASK = 0x7fffffff;

export class PythonRandom {
  constructor(seed = 0) { this.seed(seed); }

  seed(seed) {
    let value = typeof seed === 'string' ? hashSeedString(seed) : seed;
    if (!Number.isFinite(value)) throw new Error(`bad seed ${seed}`);
    value = Math.abs(Math.trunc(value));
    const key = [];
    if (value === 0) key.push(0);
    while (value > 0) { key.push(value >>> 0); value = Math.floor(value / 4294967296); }
    this._initByArray(key);
    return this;
  }

  _initGenrand(s) {
    this.mt = new Uint32Array(N);
    this.mt[0] = s >>> 0;
    for (let i = 1; i < N; i++) {
      this.mt[i] = (Math.imul(1812433253, this.mt[i - 1] ^ (this.mt[i - 1] >>> 30)) + i) >>> 0;
    }
    this.index = N;
  }

  _initByArray(key) {
    this._initGenrand(19650218);
    let i = 1, j = 0;
    let k = Math.max(N, key.length);
    for (; k > 0; k--) {
      this.mt[i] = ((this.mt[i] ^ Math.imul(this.mt[i - 1] ^ (this.mt[i - 1] >>> 30), 1664525)) + key[j]) >>> 0;
      i++; j++;
      if (i >= N) { this.mt[0] = this.mt[N - 1]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (k = N - 1; k > 0; k--) {
      this.mt[i] = ((this.mt[i] ^ Math.imul(this.mt[i - 1] ^ (this.mt[i - 1] >>> 30), 1566083941)) - i) >>> 0;
      i++;
      if (i >= N) { this.mt[0] = this.mt[N - 1]; i = 1; }
    }
    this.mt[0] = 0x80000000;
    this.index = N;
  }

  _genrandUint32() {
    if (this.index >= N) {
      const mt = this.mt;
      let y;
      for (let i = 0; i < N - M; i++) {
        y = (mt[i] & UPPER_MASK) | (mt[i + 1] & LOWER_MASK);
        mt[i] = (mt[i + M] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)) >>> 0;
      }
      for (let i = N - M; i < N - 1; i++) {
        y = (mt[i] & UPPER_MASK) | (mt[i + 1] & LOWER_MASK);
        mt[i] = (mt[i + M - N] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)) >>> 0;
      }
      y = (mt[N - 1] & UPPER_MASK) | (mt[0] & LOWER_MASK);
      mt[N - 1] = (mt[M - 1] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)) >>> 0;
      this.index = 0;
    }
    let y = this.mt[this.index++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  getrandbits(k) {
    if (k <= 32) return k === 0 ? 0 : this._genrandUint32() >>> (32 - k);
    let result = 0n, remaining = k;
    while (remaining > 0) {
      const take = Math.min(32, remaining);
      result = (result << BigInt(take)) | BigInt(this.getrandbits(take));
      remaining -= take;
    }
    return result;
  }

  randbelow(n) {
    if (n <= 0) throw new Error('randbelow requires n > 0');
    const k = n.toString(2).length;
    let r = this.getrandbits(k);
    while (r >= n) r = this.getrandbits(k);
    return r;
  }

  random() {
    const a = this._genrandUint32() >>> 5;
    const b = this._genrandUint32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = this.randbelow(i + 1);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  choice(array) { return array[this.randbelow(array.length)]; }

  getState() { return { mt: Array.from(this.mt), index: this.index }; }
  setState(state) {
    this.mt = Uint32Array.from(state.mt);
    this.index = state.index;
    return this;
  }
}

// Deterministic string-seed hashing (FNV-1a) for UI seed inputs.
// Integer seeds keep exact Python parity; string seeds are a
// browser-side convenience and are documented as such.
export function hashSeedString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}
