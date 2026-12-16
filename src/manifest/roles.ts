/**
 * The school's staff roles (plan 92 §6). The owner is the install's admin and
 * needs no role. Every role here reaches minors or money, so each needs a
 * second factor before it can be used (Q24 A, enforced by Adminium).
 *
 * T13 slice 1 declares the roles; their grants come with the tables they
 * reach (slice 7).
 */
export const ROLES: Record<string, unknown>[] = [];
