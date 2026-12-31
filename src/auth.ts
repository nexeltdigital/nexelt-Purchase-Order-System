import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { NobleCryptoPlugin, ScureBase32Plugin, TOTP } from "otplib";
import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function throttleKey(email: string, ip: string): string {
  return createHash("sha256").update(`${email.toLowerCase()}|${ip}`).digest("hex");
}

function getRequestIp(request?: Request): string {
  const forwarded = request?.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request?.headers.get("x-real-ip") ?? "unknown";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: process.env.AUTH_TRUST_HOST === "true",
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        totp: { label: "Two-factor code", type: "text" },
      },
      async authorize(credentials, request) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        const totp = typeof credentials?.totp === "string" ? credentials.totp.trim() : "";
        if (!email || !password) return null;

        const ip = getRequestIp(request);
        const key = throttleKey(email, ip);
        const now = new Date();

        const throttle = await prisma.loginThrottle.findUnique({ where: { throttleKey: key } });
        if (throttle?.lockedUntil && throttle.lockedUntil > now) return null;

        const user = await prisma.user.findUnique({
          where: { email },
          include: { roles: { include: { role: true } } },
        });

        if (!user || !user.isActive) {
          await recordFailedAttempt(key, ip, now, throttle?.attempts ?? 0, user?.id ?? null);
          return null;
        }

        const passwordValid = await bcrypt.compare(password, user.passwordHash);
        if (!passwordValid) {
          await recordFailedAttempt(key, ip, now, throttle?.attempts ?? 0, user.id);
          return null;
        }

        if (user.twoFactorEnabled && user.twoFactorSecret) {
          let valid = false;
          try {
            const verifier = new TOTP({
              secret: user.twoFactorSecret,
              crypto: new NobleCryptoPlugin(),
              base32: new ScureBase32Plugin(),
            });
            const res = await verifier.verify(totp);
            valid = res.valid;
          } catch {
            valid = false;
          }
          if (!valid) {
            await recordFailedAttempt(key, ip, now, throttle?.attempts ?? 0, user.id);
            return null;
          }
        }

        await prisma.loginThrottle.deleteMany({ where: { throttleKey: key } });
        await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now } });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          roles: user.roles.map((r) => r.role.code),
          mustChangePassword: user.mustChangePassword,
        } as unknown as import("next-auth").User;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as { id: string; roles?: string[]; mustChangePassword?: boolean };
        token.uid = u.id;
        token.roles = u.roles ?? [];
        token.mustChangePassword = u.mustChangePassword ?? false;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as unknown as Record<string, unknown>).id = token.uid;
        (session.user as unknown as Record<string, unknown>).roles = token.roles ?? [];
        (session.user as unknown as Record<string, unknown>).mustChangePassword = token.mustChangePassword ?? false;
      }
      return session;
    },
  },
});

async function recordFailedAttempt(
  key: string,
  _ip: string,
  now: Date,
  previousAttempts: number,
  userId: string | null,
) {
  const attempts = previousAttempts + 1;
  const lockedUntil = attempts >= MAX_ATTEMPTS
    ? new Date(now.getTime() + LOCK_MINUTES * 60_000)
    : null;
  await prisma.loginThrottle.upsert({
    where: { throttleKey: key },
    create: { throttleKey: key, attempts, windowStart: now, lockedUntil, userId },
    update: { attempts, lockedUntil, userId },
  });
  if (userId) {
    await prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: attempts, lockedUntil },
    });
  }
}
