// Password hashing utilities. Uses bcrypt — the well-understood industry default.
//
// Why bcrypt and not SHA-256?
//   bcrypt is *deliberately slow* (~250ms/hash at cost 12). That makes brute-force
//   guessing impractical even if an attacker steals the hashes. SHA-256 is fast,
//   which is great for many things but a disaster for passwords.
//
// Why cost=12?
//   Cost is a power-of-2 work factor. 12 means 2^12 = 4096 internal iterations.
//   Roughly: takes ~250ms on a modern CPU. Slow enough that an attacker testing
//   passwords pays a real time cost; fast enough that real logins feel instant.
//   Re-evaluate every couple years — increase as hardware gets faster.
import bcrypt from 'bcrypt';

const COST = 12;

export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, COST);
}

/**
 * Constant-time-ish password comparison. bcrypt.compare itself uses constant
 * time internally — important to avoid timing attacks that leak hash details.
 */
export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}
