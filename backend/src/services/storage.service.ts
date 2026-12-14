import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import { ValidationError } from '../utils/errors';

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
]);

export interface StoredFileMeta {
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: 'local';
}

export interface StorageAdapter {
  saveFile(input: {
    organizationId: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileMeta>;
  readFile(organizationId: string, storedName: string): Promise<Buffer>;
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly rootDir = env.UPLOAD_DIR) {}

  async saveFile(input: {
    organizationId: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileMeta> {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(input.mimeType)) {
      throw new ValidationError(
        `Unsupported file type '${input.mimeType}'. Allowed: PDF, TXT, CSV, JSON, PNG, JPEG.`,
      );
    }
    if (input.buffer.length === 0) {
      throw new ValidationError('Uploaded file cannot be empty.');
    }
    if (input.buffer.length > env.MAX_UPLOAD_BYTES) {
      throw new ValidationError(
        `File exceeds maximum allowed size (${env.MAX_UPLOAD_BYTES} bytes).`,
      );
    }

    const safeOriginal = path.basename(input.originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storedName = `${randomUUID()}-${safeOriginal}`;
    const orgDir = path.resolve(this.rootDir, path.basename(input.organizationId));
    fs.mkdirSync(orgDir, { recursive: true });
    fs.writeFileSync(path.join(orgDir, storedName), input.buffer);

    return {
      storedName,
      originalName: safeOriginal,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.length,
      storageProvider: 'local',
    };
  }

  async readFile(organizationId: string, storedName: string): Promise<Buffer> {
    const safeOrg = path.basename(organizationId);
    const safeFile = path.basename(storedName);
    const targetPath = path.resolve(this.rootDir, safeOrg, safeFile);
    if (!fs.existsSync(targetPath)) {
      throw new Error('Stored file not found on disk.');
    }
    return fs.readFileSync(targetPath);
  }
}
