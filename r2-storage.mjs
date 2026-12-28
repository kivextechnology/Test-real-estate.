import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const R2_CONFIG_FILE = path.join(__dirname, '.r2_config.json');

const ALLOWED_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
};

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

let s3SdkPromise = null;
async function loadS3Sdk() {
  if (!s3SdkPromise) {
    s3SdkPromise = Promise.all([
      import('@aws-sdk/client-s3'),
      import('@aws-sdk/s3-request-presigner'),
    ]).then(([s3, presigner]) => ({
      S3Client: s3.S3Client,
      PutObjectCommand: s3.PutObjectCommand,
      DeleteObjectCommand: s3.DeleteObjectCommand,
      HeadBucketCommand: s3.HeadBucketCommand,
      getSignedUrl: presigner.getSignedUrl,
    }));
  }
  return s3SdkPromise;
}

function readDiskConfig() {
  try {
    if (fs.existsSync(R2_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(R2_CONFIG_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore corrupt config
  }
  return {};
}

function maskSecret(val) {
  const s = String(val || '');
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `••••••••${s.slice(-4)}`;
}

function resolveRawConfig() {
  const disk = readDiskConfig();
  return {
    accountId: (process.env.R2_ACCOUNT_ID || disk.accountId || '').trim(),
    accessKeyId: (process.env.R2_ACCESS_KEY_ID || disk.accessKeyId || '').trim(),
    secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || disk.secretAccessKey || '').trim(),
    bucketName: (process.env.R2_BUCKET_NAME || disk.bucketName || '').trim(),
    publicBaseUrl: (process.env.R2_PUBLIC_BASE_URL || disk.publicBaseUrl || '')
      .trim()
      .replace(/\/+$/, ''),
    source: process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID ? 'env' : disk.accountId ? 'settings' : 'none',
  };
}

export function isR2Configured() {
  const c = resolveRawConfig();
  return Boolean(c.accountId && c.accessKeyId && c.secretAccessKey && c.bucketName && c.publicBaseUrl);
}

export function getR2Status() {
  const c = resolveRawConfig();
  const configured = isR2Configured();
  return {
    configured,
    mode: configured ? 'r2' : 'local_fallback',
    source: c.source,
    accountId: c.accountId,
    bucketName: c.bucketName,
    publicBaseUrl: c.publicBaseUrl,
    accessKeyId: maskSecret(c.accessKeyId),
    secretAccessKey: maskSecret(c.secretAccessKey),
    hasAccessKey: Boolean(c.accessKeyId),
    hasSecretKey: Boolean(c.secretAccessKey),
    maxUploadBytes: MAX_UPLOAD_BYTES,
  };
}

export function saveR2Config(patch = {}) {
  const existing = readDiskConfig();
  const next = {
    accountId: patch.accountId !== undefined ? String(patch.accountId).trim() : existing.accountId || '',
    bucketName: patch.bucketName !== undefined ? String(patch.bucketName).trim() : existing.bucketName || '',
    publicBaseUrl:
      patch.publicBaseUrl !== undefined
        ? String(patch.publicBaseUrl).trim().replace(/\/+$/, '')
        : existing.publicBaseUrl || '',
    accessKeyId:
      patch.accessKeyId && !String(patch.accessKeyId).includes('•')
        ? String(patch.accessKeyId).trim()
        : existing.accessKeyId || '',
    secretAccessKey:
      patch.secretAccessKey && !String(patch.secretAccessKey).includes('•')
        ? String(patch.secretAccessKey).trim()
        : existing.secretAccessKey || '',
  };
  fs.writeFileSync(R2_CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return getR2Status();
}

export function sanitizeObjectKeySegment(raw, fallback = 'item') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/\.\./g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

const ALLOWED_ROLES = new Set(['cover', 'gallery', 'brochure', 'floorplan']);

export function buildPropertyObjectKey({ propertyId, role = 'gallery', contentType = 'image/webp' }) {
  const ext = ALLOWED_MIME_EXT[String(contentType).toLowerCase()];
  if (!ext) {
    throw new Error(`Unsupported MIME type: ${contentType}`);
  }
  const safePropId = sanitizeObjectKeySegment(propertyId, 'draft');
  const safeRole = ALLOWED_ROLES.has(role) ? role : 'gallery';
  const rand = crypto.randomBytes(5).toString('hex');
  return `properties/${safePropId}/${safeRole}-${Date.now()}-${rand}.${ext}`;
}

export function validateUploadRequest({ contentType, sizeBytes }) {
  const mime = String(contentType || '').toLowerCase();
  if (!(mime in ALLOWED_MIME_EXT)) {
    return { ok: false, error: 'Only PDF, JPEG, PNG, WebP, or AVIF files are allowed.' };
  }
  const size = Number(sizeBytes || 0);
  if (!Number.isFinite(size) || size < 0) {
    return { ok: false, error: 'Invalid file size.' };
  }
  if (size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `File exceeds ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB limit.` };
  }
  return { ok: true };
}

async function createS3Client(cfg) {
  const { S3Client } = await loadS3Sdk();
  return new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

export async function createPresignedUpload({ propertyId, contentType, role = 'gallery', sizeBytes = 0 }) {
  const validation = validateUploadRequest({ contentType, sizeBytes });
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const cfg = resolveRawConfig();
  if (!isR2Configured()) {
    throw new Error('Cloudflare R2 is not configured yet. Add R2 keys in .env.local or Settings.');
  }
  const key = buildPropertyObjectKey({ propertyId, role, contentType });
  const client = await createS3Client(cfg);
  const { PutObjectCommand, getSignedUrl } = await loadS3Sdk();
  const command = new PutObjectCommand({
    Bucket: cfg.bucketName,
    Key: key,
    ContentType: contentType,
    CacheControl: 'public, max-age=31536000, immutable',
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
  return {
    uploadUrl,
    key,
    publicUrl: `${cfg.publicBaseUrl}/${key}`,
    expiresIn: 300,
  };
}

export async function deleteR2Object(keyOrUrl) {
  const cfg = resolveRawConfig();
  if (!isR2Configured()) {
    return { ok: false, error: 'R2 not configured' };
  }
  let key = String(keyOrUrl || '').trim();
  if (cfg.publicBaseUrl && key.startsWith(`${cfg.publicBaseUrl}/`)) {
    key = key.slice(cfg.publicBaseUrl.length + 1);
  }
  if (!key || key.includes('..') || !key.startsWith('properties/')) {
    return { ok: false, error: 'Invalid or non-managed R2 object key' };
  }
  const client = await createS3Client(cfg);
  const { DeleteObjectCommand } = await loadS3Sdk();
  await client.send(
    new DeleteObjectCommand({
      Bucket: cfg.bucketName,
      Key: key,
    })
  );
  return { ok: true, key };
}

export async function testR2Connection() {
  const cfg = resolveRawConfig();
  if (!isR2Configured()) {
    return { ok: false, error: 'Fill Account ID, Bucket, Access Key, Secret Key, and Public URL first.' };
  }
  try {
    const client = await createS3Client(cfg);
    const { HeadBucketCommand } = await loadS3Sdk();
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucketName }));
    return { ok: true, bucketName: cfg.bucketName, publicBaseUrl: cfg.publicBaseUrl };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'R2 connection check failed' };
  }
}
