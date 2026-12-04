/**
 * Staff can sign in with a username instead of an email. Supabase Auth
 * needs an email, so a staff member created without one gets an internal
 * address on this domain (never mailed — the account is pre-confirmed).
 */
export const STAFF_EMAIL_DOMAIN = "staff.tronic.ltd";

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function internalStaffEmail(username: string): string {
  return `${username}@${STAFF_EMAIL_DOMAIN}`;
}

export function isInternalStaffEmail(email: string | null | undefined): boolean {
  return (email ?? "").toLowerCase().endsWith(`@${STAFF_EMAIL_DOMAIN}`);
}
