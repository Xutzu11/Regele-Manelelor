import crypto from 'node:crypto';
import os from 'node:os';
import { extractClientIp, hashClientIp } from '../game/DailyChallengeService.js';

export const ADMIN_COOKIE_NAME = 'rm_admin_session';
export const DAILY_DEVICE_COOKIE_NAME = 'rm_daily_uid';
export const MAX_ACTIVE_ROOMS = 120;
export const ROOM_CREATE_WINDOW_MS = 60_000;
export const MAX_ROOMS_PER_IP_PER_WINDOW = 6;

export const CANONICAL_HOST = (process.env.CANONICAL_HOST || 'regelemanelelor.ro')
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '');

export function getLocalLanIp(): string | null {
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return null;
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function buildAdminCookie(token: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function buildDailyDeviceCookie(deviceId: string, isHttps: boolean): string {
  const parts = [
    `${DAILY_DEVICE_COOKIE_NAME}=${encodeURIComponent(deviceId)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${365 * 24 * 60 * 60}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function isRequestHttps(
  headers: Record<string, string | string[] | undefined>
): boolean {
  const proto = headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return process.env.NODE_ENV === 'production';
}

export function isInternalOrLocalHost(hostWithoutPort: string): boolean {
  if (!hostWithoutPort) return true;
  return (
    hostWithoutPort === 'localhost' ||
    hostWithoutPort === '127.0.0.1' ||
    hostWithoutPort === '::1' ||
    hostWithoutPort.startsWith('10.') ||
    hostWithoutPort.startsWith('192.168.') ||
    hostWithoutPort.startsWith('172.') ||
    hostWithoutPort.startsWith('fdaa:') ||
    hostWithoutPort.endsWith('.internal')
  );
}

export function resolveDailyIdentity(
  req: { headers: Record<string, string | string[] | undefined>; ip?: string },
  reply: { header: (name: string, value: string) => unknown }
): { playerKey: string; clientIpHash: string } {
  const cookieHeader = typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined;
  let deviceId = parseCookie(cookieHeader, DAILY_DEVICE_COOKIE_NAME);
  if (!deviceId || !/^[a-f0-9]{32}$/i.test(deviceId)) {
    deviceId = crypto.randomBytes(16).toString('hex');
    reply.header('Set-Cookie', buildDailyDeviceCookie(deviceId, isRequestHttps(req.headers)));
  }
  const playerKey = hashClientIp(`dev:${deviceId}`);
  const clientIpHash = hashClientIp(extractClientIp(req.headers, req.ip));
  return { playerKey, clientIpHash };
}

export class InMemoryRateLimiters {
  public readonly loginFailures = new Map<string, { count: number; resetAt: number }>();
  public readonly reportHits = new Map<string, number[]>();
  public readonly reportDedup = new Map<string, number>();
  public readonly roomCreateHits = new Map<string, number[]>();
  private readonly sweepTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.sweepTimer = setInterval(() => this.sweep(), 5 * 60_000);
    this.sweepTimer.unref?.();
  }

  private sweep() {
    const now = Date.now();
    for (const [k, entry] of this.loginFailures.entries()) {
      if (entry.resetAt <= now) this.loginFailures.delete(k);
    }
    for (const [k, list] of this.reportHits.entries()) {
      const fresh = list.filter((ts) => now - ts < 10 * 60_000);
      if (fresh.length === 0) this.reportHits.delete(k);
      else this.reportHits.set(k, fresh);
    }
    for (const [k, ts] of this.reportDedup.entries()) {
      if (now - ts >= 120_000) this.reportDedup.delete(k);
    }
    for (const [k, list] of this.roomCreateHits.entries()) {
      const fresh = list.filter((ts) => now - ts < ROOM_CREATE_WINDOW_MS);
      if (fresh.length === 0) this.roomCreateHits.delete(k);
      else this.roomCreateHits.set(k, fresh);
    }
  }

  public stop() {
    clearInterval(this.sweepTimer);
  }
}
