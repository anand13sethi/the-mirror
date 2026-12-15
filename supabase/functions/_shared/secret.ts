/**
 * Compares a secret sent with a request against the expected one, in time that does not depend on
 * where they differ. A missing expected secret never matches, so an unset function refuses every call.
 * Shared by every Edge Function that is public on the internet and guarded by a shared secret.
 */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!expected || given === null) return false
  let difference = given.length ^ expected.length
  const length = Math.max(given.length, expected.length)
  for (let i = 0; i < length; i += 1) {
    difference |= (given.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0)
  }
  return difference === 0
}
