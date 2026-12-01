/**
 * Public half of the developer's unlock key (Ed25519, SPKI DER, base64).
 * Safe to ship: it can only VERIFY unlock ciphers, never create them.
 * Generate a new pair with:  node scripts/unlock-cipher.mjs keygen
 */
export const UNLOCK_PUBLIC_KEY_B64 = 'MCowBQYDK2VwAyEAdKX3oFl0tCBA6/QKpDTGDVYm2LwTxqGvmu4PB15+TwM='
