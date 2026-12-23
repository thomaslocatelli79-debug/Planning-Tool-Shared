/**
 * Hashing password con scrypt (modulo crypto di Node, nessuna dipendenza
 * nativa da compilare su Windows). Le password non vengono mai salvate,
 * registrate nei log o mostrate.
 */
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";

function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const SCRYPT_COST = 16384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELISM = 1;
const PREFIX = "scrypt";

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scrypt(plain.normalize("NFKC"), salt, KEY_LENGTH, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELISM,
  });

  return [
    PREFIX,
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELISM,
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

export async function verifyPassword(
  plain: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== PREFIX) return false;

  const cost = Number.parseInt(parts[1] ?? "", 10);
  const blockSize = Number.parseInt(parts[2] ?? "", 10);
  const parallelism = Number.parseInt(parts[3] ?? "", 10);
  const salt = Buffer.from(parts[4] ?? "", "base64");
  const expected = Buffer.from(parts[5] ?? "", "base64");

  if (!Number.isFinite(cost) || !Number.isFinite(blockSize) || !Number.isFinite(parallelism)) {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;

  try {
    const derived = await scrypt(plain.normalize("NFKC"), salt, expected.length, {
      N: cost,
      r: blockSize,
      p: parallelism,
    });
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export type PasswordPolicy = {
  minLength: number;
  requireUpper: boolean;
  requireLower: boolean;
  requireNumber: boolean;
  requireSpecial: boolean;
};

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 10,
  requireUpper: true,
  requireLower: true,
  requireNumber: true,
  requireSpecial: false,
};

export type PasswordCheck = { ok: true } | { ok: false; message: string };

/**
 * Requisiti password secondo policy (default: 10 + maiuscola/minuscola/numero).
 */
export function checkPasswordStrength(
  password: string,
  policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY,
): PasswordCheck {
  if (password.length < policy.minLength) {
    return {
      ok: false,
      message: `The password must be at least ${policy.minLength} characters.`,
    };
  }
  if (policy.requireUpper && !/[A-Z]/.test(password)) {
    return { ok: false, message: "Add at least one uppercase letter." };
  }
  if (policy.requireLower && !/[a-z]/.test(password)) {
    return { ok: false, message: "Add at least one lowercase letter." };
  }
  if (policy.requireNumber && !/[0-9]/.test(password)) {
    return { ok: false, message: "Add at least one digit." };
  }
  if (policy.requireSpecial && !/[^A-Za-z0-9]/.test(password)) {
    return { ok: false, message: "Add at least one special character." };
  }
  return { ok: true };
}

/** Password temporanea crittograficamente sicura e leggibile. */
export function generateTemporaryPassword(length = 12): string {
  const safeLength = Math.max(10, Math.min(32, Math.floor(length)));
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lowercase = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%";
  const pick = (alphabet: string) =>
    alphabet[randomBytes(1)[0]! % alphabet.length]!;

  // Garantisce almeno un carattere per ogni classe richiesta.
  const required = [pick(letters), pick(lowercase), pick(digits), pick(special)];
  const all = letters + lowercase + digits + special;
  while (required.length < safeLength) {
    required.push(pick(all));
  }

  // Shuffle Fisher-Yates con randomBytes
  for (let i = required.length - 1; i > 0; i -= 1) {
    const j = randomBytes(1)[0]! % (i + 1);
    const tmp = required[i]!;
    required[i] = required[j]!;
    required[j] = tmp;
  }
  return required.join("");
}
