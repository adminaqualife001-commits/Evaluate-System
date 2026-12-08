import "server-only";
import { prisma } from "./db";
import { verifyPassword } from "./password";

/** Simple shape check; the address is saved in lowercase. */
export const isEmail = (s: string) => s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** Wrong passwords in a row before the account locks (from the proposal). */
export const MAX_TRIES = 5;
export const LOCKED_MSG = "This account is locked after 5 wrong passwords. Ask an Admin to unlock it.";
export const UNLOCK = { failedLogins: 0, lockedAt: null };

/**
 * Check an email and password, counting wrong passwords.
 * The 5th wrong password in a row locks the account until an Admin unlocks it or resets the password.
 */
export async function checkLogin(email: string, password: string) {
  const user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  const wrong = "Wrong email or password.";
  if (!user || !user.active) return { error: wrong }; // same message whether the user or the password is wrong
  if (user.lockedAt) return { error: LOCKED_MSG };
  if (!verifyPassword(password, user.passwordHash)) {
    const failed = user.failedLogins + 1;
    if (failed >= MAX_TRIES) {
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: failed, lockedAt: new Date() } });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      return { error: LOCKED_MSG };
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: failed } });
    const left = MAX_TRIES - failed;
    return { error: left <= 2 ? `${wrong} ${left} ${left === 1 ? "try" : "tries"} left before the account locks.` : wrong };
  }
  if (user.failedLogins) await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0 } });
  return { user };
}
