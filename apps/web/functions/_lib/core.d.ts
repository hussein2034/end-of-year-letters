// Types for the shared pure cores, imported by relative path from Pages
// Functions (lib/server/core.d.ts covers the '@/…' alias used by Next).
declare module '*/push-core.mjs' {
  export function b64urlToBytes(s: string): Uint8Array;
  export function bytesToB64url(bytes: Uint8Array): string;
  export function validateVapidKeys(publicKey?: string, privateKey?: string): string[];
  export function encryptPushPayload(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    plaintext: string,
  ): Promise<Uint8Array>;
  export function sendWebPush(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: Record<string, unknown>,
    vapid: { publicKey: string; privateKey: string; subject: string; ttlSeconds?: number },
    fetchImpl?: typeof fetch,
  ): Promise<{ ok: boolean; status: number; gone: boolean }>;
  export function pushPayloadForNotification(notification: {
    id?: string; kind?: string; payload?: Record<string, unknown>;
  }): { title: string; body: string; url: string; tag: string };
}
declare module '*/env-core.mjs' {
  export const SERVER_ENV: { name: string; required: boolean; secret: boolean; feature?: string }[];
  export function inspectEnv(env?: Record<string, string | undefined>): {
    present: Record<string, boolean>;
    missingRequired: string[];
    problems: string[];
    features: Record<string, boolean>;
  };
  export function isAuthorizedCron(authHeader: string | null, cronSecret?: string): boolean;
  export function pendingPhotoDeletions<T extends { storage_path?: string | null; erased_at?: string | null; storage_deleted_at?: string | null }>(
    rows: T[], limit?: number,
  ): T[];
}
