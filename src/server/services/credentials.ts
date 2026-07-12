import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db";
import { logger } from "@/server/logger";

const log = logger("credentials");

export const MIN_PASSWORD_LENGTH = 8;
// bcrypt silently truncates input beyond 72 bytes; reject instead.
export const MAX_PASSWORD_LENGTH = 72;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const RESET_IDENTIFIER_PREFIX = "password-reset:";
// Basic per-email throttle so the reset endpoint can't be used to spam
// tokens. In-memory is fine for a single-instance deployment.
const RESET_RATE_LIMIT = { max: 3, windowMs: 15 * 60 * 1000 };
const resetRequests = new Map<string, number[]>();

export type RegisterError =
  | "InvalidInput"
  | "PasswordTooLong"
  | "EmailInUse"
  | "EmailInUseOAuth";
export type RegisterResult = { ok: true } | { ok: false; error: RegisterError };

function validatePassword(password: string): RegisterError | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "InvalidInput";
  if (password.length > MAX_PASSWORD_LENGTH) return "PasswordTooLong";
  return null;
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Create an email/password account. If the email belongs to an existing
 * OAuth-only user, refuse: silently attaching a password would let anyone
 * who knows the email take over that account. The legitimate owner can add
 * a password through the password-reset flow, which proves email ownership.
 */
export async function registerWithPassword(
  email: string,
  password: string
): Promise<RegisterResult> {
  const normalized = normalizeEmail(email);
  if (!EMAIL_RE.test(normalized)) return { ok: false, error: "InvalidInput" };
  const passwordError = validatePassword(password);
  if (passwordError) return { ok: false, error: passwordError };

  const existing = await prisma.user.findUnique({
    where: { email: normalized },
  });
  if (existing) {
    return {
      ok: false,
      error: existing.passwordHash ? "EmailInUse" : "EmailInUseOAuth",
    };
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.create({ data: { email: normalized, passwordHash } });
  return { ok: true };
}

/** Returns the user when email + password match, otherwise null. */
export async function verifyCredentials(email: string, password: string) {
  const normalized = normalizeEmail(email);
  if (password.length > MAX_PASSWORD_LENGTH) return null;
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user?.passwordHash) return null;
  const valid = await bcrypt.compare(password, user.passwordHash);
  return valid ? user : null;
}

/**
 * Start a password reset. Always resolves without revealing whether the
 * email has an account. When it does, a single-use token (stored hashed,
 * 1-hour expiry) is created and the reset URL is returned for delivery.
 * OAuth-only users are included — completing a reset is how they add a
 * password, and the emailed link proves they own the address.
 */
export async function createPasswordResetToken(
  email: string
): Promise<{ resetUrl: string; email: string } | null> {
  const normalized = normalizeEmail(email);
  if (!EMAIL_RE.test(normalized)) return null;

  const now = Date.now();
  const recent = (resetRequests.get(normalized) ?? []).filter(
    (t) => now - t < RESET_RATE_LIMIT.windowMs
  );
  if (recent.length >= RESET_RATE_LIMIT.max) {
    log.warn(`reset token rate limit hit for ${normalized}`);
    return null;
  }
  resetRequests.set(normalized, [...recent, now]);

  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user) return null;

  const token = randomBytes(32).toString("base64url");
  const identifier = RESET_IDENTIFIER_PREFIX + normalized;
  // One active token per email: a new request invalidates older links.
  await prisma.verificationToken.deleteMany({ where: { identifier } });
  await prisma.verificationToken.create({
    data: {
      identifier,
      token: hashToken(token),
      expires: new Date(now + RESET_TOKEN_TTL_MS),
    },
  });

  const params = new URLSearchParams({ email: normalized, token });
  return { resetUrl: `/reset-password?${params}`, email: normalized };
}

export type ResetError = "InvalidToken" | "InvalidInput" | "PasswordTooLong";
export type ResetResult = { ok: true } | { ok: false; error: ResetError };

/** Complete a password reset: verify the token, set the password, burn the token. */
export async function resetPasswordWithToken(
  email: string,
  token: string,
  password: string
): Promise<ResetResult> {
  const normalized = normalizeEmail(email);
  const passwordError = validatePassword(password);
  if (passwordError === "InvalidInput" || passwordError === "PasswordTooLong")
    return { ok: false, error: passwordError };
  if (!token || !EMAIL_RE.test(normalized))
    return { ok: false, error: "InvalidToken" };

  const identifier = RESET_IDENTIFIER_PREFIX + normalized;
  const record = await prisma.verificationToken.findFirst({
    where: { identifier },
  });
  if (!record) return { ok: false, error: "InvalidToken" };

  const provided = Buffer.from(hashToken(token));
  const stored = Buffer.from(record.token);
  const matches =
    provided.length === stored.length && timingSafeEqual(provided, stored);
  if (!matches) return { ok: false, error: "InvalidToken" };

  // Single use — burn it before doing anything else, expired or not.
  await prisma.verificationToken.deleteMany({ where: { identifier } });
  if (record.expires.getTime() < Date.now())
    return { ok: false, error: "InvalidToken" };

  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user) return { ok: false, error: "InvalidToken" };

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  log.info(`password reset completed for ${normalized}`);
  return { ok: true };
}
