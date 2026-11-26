import { Router, Response } from 'express';
import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { ConflictError, UnauthorizedError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { recordAuditLog } from '../services/audit.service';
import { hashPassword, hashToken, issueTokenPair, verifyPassword } from '../services/auth.service';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  jobTitle: z.string().trim().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

authRouter.post('/register', validate({ body: registerSchema }), async (req, res) => {
  const { name, email, password, jobTitle } = req.body as z.infer<typeof registerSchema>;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: Role.ENGINEER,
      jobTitle: jobTitle ?? 'Reliability Engineer',
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      jobTitle: true,
      createdAt: true,
    },
  });

  const tokens = await issueTokenPair(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      user,
      ...tokens,
    },
  });
});

authRouter.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const tokens = await issueTokenPair(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        jobTitle: user.jobTitle,
      },
      ...tokens,
    },
  });
});

authRouter.post('/refresh', validate({ body: refreshSchema }), async (req, res) => {
  const rawToken =
    (req.body as z.infer<typeof refreshSchema>).refreshToken ?? (req.cookies?.refresh_token as string | undefined);

  if (!rawToken) {
    throw new UnauthorizedError('Refresh token required');
  }

  let payload: { sub: string; type: string };
  try {
    payload = jwt.verify(rawToken, env.JWT_REFRESH_SECRET) as { sub: string; type: string };
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  if (payload.type !== 'refresh') {
    throw new UnauthorizedError('Invalid token type');
  }

  const tokenHash = hashToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
    throw new UnauthorizedError('Refresh token has been revoked or expired');
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueTokenPair(stored.user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.json({
    success: true,
    data: {
      user: {
        id: stored.user.id,
        name: stored.user.name,
        email: stored.user.email,
        role: stored.user.role,
        jobTitle: stored.user.jobTitle,
      },
      ...tokens,
    },
  });
});

authRouter.post('/logout', async (req, res) => {
  const rawToken =
    (req.body as { refreshToken?: string } | undefined)?.refreshToken ??
    (req.cookies?.refresh_token as string | undefined);

  if (rawToken) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Logged out successfully' });
});

authRouter.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      jobTitle: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  res.json({ success: true, data: { user } });
});
