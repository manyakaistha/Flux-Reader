import { resolve } from 'node:path';

export interface Config {
  port: number;
  dataDir: string;
  /** Built web app (web/dist). Missing dir = API only. */
  webDir: string;
  maxUploadBytes: number;
  userQuotaBytes: number;
  allowSignup: boolean;
  /** Trust X-Forwarded-For for client IPs (only set behind a reverse proxy you control). */
  trustProxy: boolean;
  sessionDays: number;
  /** Failed-login budget per window (per IP and per email). */
  loginMaxFailures: number;
  loginWindowMs: number;
  signupMaxPerHour: number;
  /** scrypt cost (N). Lower only in tests. */
  scryptN: number;
}

const MB = 1024 * 1024;

function num(v: string | undefined, d: number) {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) && n > 0 ? n : d;
}
function bool(v: string | undefined, d: boolean) {
  if (v === undefined || v === '') return d;
  return !/^(0|false|no|off)$/i.test(v);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Config> = {}): Config {
  return {
    port: num(env.PORT, 8080),
    dataDir: resolve(env.DATA_DIR || './data'),
    webDir: resolve(env.WEB_DIR || '../web/dist'),
    maxUploadBytes: Math.floor(num(env.MAX_UPLOAD_MB, 200) * MB),
    userQuotaBytes: Math.floor(num(env.USER_QUOTA_MB, 2048) * MB),
    allowSignup: bool(env.ALLOW_SIGNUP, true),
    trustProxy: bool(env.TRUST_PROXY, false),
    sessionDays: num(env.SESSION_DAYS, 30),
    loginMaxFailures: num(env.LOGIN_MAX_FAILURES, 10),
    loginWindowMs: num(env.LOGIN_WINDOW_MINUTES, 15) * 60_000,
    signupMaxPerHour: num(env.SIGNUP_MAX_PER_HOUR, 20),
    scryptN: 16384,
    ...overrides,
  };
}
