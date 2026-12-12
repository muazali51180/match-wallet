const PIN_RATE_KEY = 'mw_pin_rate_limit_v1';
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

interface RateLimitState {
  attempts: number;
  lockedUntil: number;
}

function readRateLimit(): RateLimitState {
  try {
    const raw = window.localStorage.getItem(PIN_RATE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as RateLimitState;
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeRateLimit(state: RateLimitState): void {
  try {
    window.localStorage.setItem(PIN_RATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage error
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic mixing ONLY for legacy WebViews without crypto.subtle
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b);
  }
  return `fb-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

/** Generate salted SHA-256 PIN hash ("salt:hex") so plaintext PIN is never stored */
export async function hashAdminPin(pin: string): Promise<string> {
  const clean = pin.trim();
  const saltBytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i++) {
      saltBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${salt}:mw-pin:${clean}`);
  return `${salt}:${hash}`;
}

export async function verifyLocalPinWithRateLimit(
  enteredPin: string,
  storedHash: string
): Promise<{ ok: boolean; error?: string; lockedMinutesLeft?: number }> {
  const rl = readRateLimit();
  const now = Date.now();
  if (rl.lockedUntil > now) {
    const mins = Math.max(1, Math.ceil((rl.lockedUntil - now) / 60000));
    return {
      ok: false,
      lockedMinutesLeft: mins,
      error: `PIN locked — ${mins} minute baad dobara try karein.`,
    };
  }

  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return { ok: false, error: 'PIN verify nahi ho saka.' };
  }
  const [salt, expectedHex] = parts;
  const computed = await sha256Hex(`${salt}:mw-pin:${enteredPin.trim()}`);

  // Constant-time string compare
  let diff = computed.length ^ expectedHex.length;
  for (let i = 0; i < computed.length && i < expectedHex.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }

  if (diff === 0) {
    writeRateLimit({ attempts: 0, lockedUntil: 0 });
    return { ok: true };
  }

  const nextAttempts = (rl.lockedUntil > 0 && rl.lockedUntil <= now ? 0 : rl.attempts) + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    writeRateLimit({ attempts: nextAttempts, lockedUntil: now + LOCKOUT_MS });
    return {
      ok: false,
      lockedMinutesLeft: 15,
      error: '5 ghalat attempts — 15 minute ke liye PIN lock ho gaya.',
    };
  }

  writeRateLimit({ attempts: nextAttempts, lockedUntil: 0 });
  return {
    ok: false,
    error: `Ghalat PIN (${MAX_PIN_ATTEMPTS - nextAttempts} tries baqi).`,
  };
}
