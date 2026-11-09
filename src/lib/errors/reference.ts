/** Crockford base32: no I, L, O or U, so a reference read aloud or retyped isn't misread. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * A short reference for an unexpected failure, e.g. `7KQ2M-X9D4T`: shown to the user and written
 * to the server log with the details, so support can find one from the other. 50 random bits;
 * 256 is a multiple of 32, so taking each byte modulo 32 has no bias.
 */
export function newReference(): string {
  const chars = Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (byte) => ALPHABET[byte % ALPHABET.length],
  ).join("");
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}
