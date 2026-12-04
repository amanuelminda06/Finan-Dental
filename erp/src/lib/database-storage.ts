import { prisma } from '@/lib/prisma';
import { getTenantId } from '@/lib/tenant-context';
import type { StorageProvider } from './storage.ts';

function detectMime(data: Buffer): string {
  if (data.length >= 8 && data.slice(0, 8).toString('hex') === '89504e470d0a1a0a')
    return 'image/png';
  if (data.length >= 3 && data.slice(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (
    data.length >= 12 &&
    data.slice(0, 4).toString() === 'RIFF' &&
    data.slice(8, 12).toString() === 'WEBP'
  )
    return 'image/webp';
  return 'application/octet-stream';
}

/**
 * Stores uploaded images as Postgres BYTEA blobs. Persistent across Vercel
 * deployments (unlike local disk), so staff photos and patient ID photos
 * survive a cold start.
 */
export class DatabaseStorage implements StorageProvider {
  async put(key: string, data: Buffer): Promise<string> {
    const tenantId = await getTenantId();
    const mimeType = detectMime(data);
    const payload = data as never;
    await prisma.storedFile.upsert({
      where: { tenantId_key: { tenantId, key } },
      update: { mimeType, data: payload },
      create: { tenantId, key, mimeType, data: payload },
    });
    return key;
  }

  async get(key: string): Promise<Buffer | null> {
    const tenantId = await getTenantId();
    const row = await prisma.storedFile.findUnique({
      where: { tenantId_key: { tenantId, key } },
    });
    if (!row) return null;
    return Buffer.from(row.data as never) as Buffer;
  }

  async remove(key: string): Promise<void> {
    const tenantId = await getTenantId();
    await prisma.storedFile.deleteMany({ where: { tenantId, key } });
  }
}
