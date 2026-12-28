import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUPS_DIR = path.join(__dirname, '.crm_backups');
const SCHEDULE_FILE = path.join(BACKUPS_DIR, 'schedule.json');
const LATEST_SNAPSHOT_FILE = path.join(BACKUPS_DIR, 'latest-snapshot.json');

function defaultSchedule() {
  return {
    enabled: false,
    frequency: 'daily', // 'off' | 'hourly' | '6h' | 'daily' | 'weekly'
    time: '23:00',
    target: 'both', // 'data' | 'properties' | 'both'
    driveFolderPath: '',
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: null,
    lastDriveSyncAt: null,
    lastDriveError: null,
  };
}

function computeNextRunAt(cfg) {
  if (!cfg.enabled || cfg.frequency === 'off') return null;
  const now = new Date();
  if (cfg.frequency === 'hourly') {
    return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  }
  if (cfg.frequency === '6h') {
    return new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  }
  const [hh, mm] = String(cfg.time || '23:00').split(':').map((n) => Number(n) || 0);
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + (cfg.frequency === 'weekly' ? 7 : 1));
  }
  return next.toISOString();
}

export function getBackupSchedule() {
  ensureBackupsDir();
  try {
    if (fs.existsSync(SCHEDULE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SCHEDULE_FILE, 'utf8'));
      return { ...defaultSchedule(), ...parsed };
    }
  } catch {
    // ignore corrupt schedule file
  }
  return defaultSchedule();
}

export function updateBackupSchedule(patch = {}) {
  ensureBackupsDir();
  const prev = getBackupSchedule();
  const next = {
    ...prev,
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : prev.enabled,
    frequency: ['off', 'hourly', '6h', 'daily', 'weekly'].includes(patch.frequency)
      ? patch.frequency
      : prev.frequency,
    time: typeof patch.time === 'string' && /^\d{2}:\d{2}$/.test(patch.time) ? patch.time : prev.time,
    target: ['data', 'properties', 'both'].includes(patch.target) ? patch.target : prev.target,
    driveFolderPath:
      typeof patch.driveFolderPath === 'string' ? patch.driveFolderPath.trim() : prev.driveFolderPath,
  };
  if (next.frequency === 'off') next.enabled = false;
  next.nextRunAt = computeNextRunAt(next);
  fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function saveLatestSnapshotCache(snapshot) {
  ensureBackupsDir();
  fs.writeFileSync(LATEST_SNAPSHOT_FILE, JSON.stringify(snapshot), 'utf8');
  return { ok: true, cachedAt: new Date().toISOString() };
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const item of fs.readdirSync(src, { withFileTypes: true })) {
    const srcFull = path.join(src, item.name);
    const destFull = path.join(dest, item.name);
    if (item.isDirectory()) copyDirRecursive(srcFull, destFull);
    else fs.copyFileSync(srcFull, destFull);
  }
}

export function syncBackupToDriveFolder(rawId, overridePath = '') {
  ensureBackupsDir();
  const cfg = getBackupSchedule();
  const driveDir = (overridePath || cfg.driveFolderPath || '').trim();
  if (!driveDir) {
    return { ok: false, error: 'Google Drive sync folder path not configured.' };
  }
  const id = sanitizeId(rawId);
  if (!id) return { ok: false, error: 'Invalid backup id' };

  try {
    fs.mkdirSync(driveDir, { recursive: true });
    const jsonSrc = path.join(BACKUPS_DIR, id.endsWith('.json') ? id : `${id}.json`);
    const folderSrc = path.join(BACKUPS_DIR, id);

    let destPath = '';
    if (fs.existsSync(jsonSrc)) {
      destPath = path.join(driveDir, path.basename(jsonSrc));
      fs.copyFileSync(jsonSrc, destPath);
    } else if (fs.existsSync(folderSrc) && fs.statSync(folderSrc).isDirectory()) {
      destPath = path.join(driveDir, id);
      copyDirRecursive(folderSrc, destPath);
    } else {
      return { ok: false, error: 'Backup not found in .crm_backups/' };
    }

    const updated = {
      ...cfg,
      lastDriveSyncAt: new Date().toISOString(),
      lastDriveError: null,
    };
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(updated, null, 2), 'utf8');
    return { ok: true, destPath, syncedAt: updated.lastDriveSyncAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Drive copy failed';
    const updated = { ...cfg, lastDriveError: msg };
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(updated, null, 2), 'utf8');
    return { ok: false, error: msg };
  }
}

export async function runScheduledBackupIfDue(forceRun = false) {
  const cfg = getBackupSchedule();
  if (!forceRun) {
    if (!cfg.enabled || cfg.frequency === 'off' || !cfg.nextRunAt) return null;
    if (Date.now() < new Date(cfg.nextRunAt).getTime()) return null;
  }
  if (!fs.existsSync(LATEST_SNAPSHOT_FILE)) {
    return { ok: false, error: 'No workspace snapshot pushed yet.' };
  }
  try {
    const snapshot = JSON.parse(fs.readFileSync(LATEST_SNAPSHOT_FILE, 'utf8'));
    const created = [];
    if (cfg.target === 'data' || cfg.target === 'both') {
      const dataBackup = saveDataBackup(snapshot);
      created.push(dataBackup.id);
      if (cfg.driveFolderPath) syncBackupToDriveFolder(dataBackup.id, cfg.driveFolderPath);
    }
    if (cfg.target === 'properties' || cfg.target === 'both') {
      const props = Array.isArray(snapshot.properties) ? snapshot.properties : [];
      if (props.length > 0) {
        const propBackup = await savePropertiesFolderBackup(props);
        created.push(propBackup.id);
        if (cfg.driveFolderPath) syncBackupToDriveFolder(propBackup.id, cfg.driveFolderPath);
      }
    }
    const nextCfg = {
      ...getBackupSchedule(),
      lastRunAt: new Date().toISOString(),
      lastStatus: `OK (${created.join(', ')})`,
    };
    nextCfg.nextRunAt = computeNextRunAt(nextCfg);
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(nextCfg, null, 2), 'utf8');
    return { ok: true, created, schedule: nextCfg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Scheduled backup failed';
    const nextCfg = { ...cfg, lastStatus: `ERROR: ${msg}` };
    nextCfg.nextRunAt = computeNextRunAt(nextCfg);
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(nextCfg, null, 2), 'utf8');
    return { ok: false, error: msg };
  }
}

function ensureBackupsDir() {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

function safeSlug(input) {
  return String(input || 'property')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'property';
}

function timestampSlug() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function countEntities(payload) {
  const state = payload?.state ?? payload ?? {};
  return {
    leads: Array.isArray(state.leads) ? state.leads.length : 0,
    properties: Array.isArray(state.properties) ? state.properties.length : 0,
    visits: Array.isArray(state.visits) ? state.visits.length : 0,
    staff: Array.isArray(state.staff) ? state.staff.length : 0,
    templates: Array.isArray(state.templates) ? state.templates.length : 0,
    notifications: Array.isArray(state.notifications) ? state.notifications.length : 0,
  };
}

function sanitizeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9._-]/g, '');
}

export function saveDataBackup(snapshot) {
  ensureBackupsDir();
  const ts = timestampSlug();
  const id = `data-${ts}`;
  const filename = `${id}.json`;
  const filePath = path.join(BACKUPS_DIR, filename);

  const counts = countEntities(snapshot);
  const bodyJson = JSON.stringify(snapshot);
  const checksum = sha256(bodyJson);

  const envelope = {
    backupType: 'full_data',
    id,
    version: 1,
    createdAt: new Date().toISOString(),
    checksum,
    counts,
    payload: snapshot,
  };

  const raw = JSON.stringify(envelope, null, 2);
  fs.writeFileSync(filePath, raw, 'utf8');
  saveLatestSnapshotCache(snapshot);

  const sched = getBackupSchedule();
  let driveSync = null;
  if (sched.driveFolderPath) {
    driveSync = syncBackupToDriveFolder(id, sched.driveFolderPath);
  }

  return {
    id,
    type: 'full_data',
    filename,
    checksum,
    counts,
    driveSync,
    sizeBytes: Buffer.byteLength(raw, 'utf8'),
    createdAt: envelope.createdAt,
  };
}

export function readDataBackupById(rawId) {
  ensureBackupsDir();
  const id = sanitizeId(rawId);
  if (!id) throw new Error('Invalid backup id');
  const filePath = path.join(BACKUPS_DIR, id.endsWith('.json') ? id : `${id}.json`);
  if (!fs.existsSync(filePath)) throw new Error('Backup not found');
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function verifyBackupById(rawId) {
  ensureBackupsDir();
  const id = sanitizeId(rawId);
  if (!id) return { valid: false, error: 'Invalid backup id' };

  // Data JSON backup
  const jsonPath = path.join(BACKUPS_DIR, id.endsWith('.json') ? id : `${id}.json`);
  if (fs.existsSync(jsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const recomputed = sha256(JSON.stringify(parsed.payload));
      const actualCounts = countEntities(parsed.payload);
      const checksumMatch = recomputed === parsed.checksum;
      const countsMatch =
        JSON.stringify(actualCounts) === JSON.stringify(parsed.counts);
      return {
        valid: checksumMatch && countsMatch,
        type: 'full_data',
        id: parsed.id || id,
        checksumMatch,
        countsMatch,
        checksum: recomputed,
        expectedChecksum: parsed.checksum,
        counts: actualCounts,
        createdAt: parsed.createdAt,
      };
    } catch (err) {
      return { valid: false, type: 'full_data', id, error: err instanceof Error ? err.message : 'Corrupt JSON' };
    }
  }

  // Properties folder backup
  const folderPath = path.join(BACKUPS_DIR, id);
  if (fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
    const manifestPath = path.join(folderPath, 'manifest.json');
    const indexPath = path.join(folderPath, 'index.json');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(indexPath)) {
      return { valid: false, type: 'properties_folder', id, error: 'Missing manifest.json or index.json' };
    }
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      let missingDetails = 0;
      let verifiedImages = 0;
      let missingImages = 0;

      for (const entry of manifest.entries || []) {
        const detailsFull = path.join(folderPath, entry.folder, 'details.json');
        if (!fs.existsSync(detailsFull)) missingDetails += 1;
        for (const img of entry.images || []) {
          if (img.saved && img.relativePath) {
            if (fs.existsSync(path.join(folderPath, img.relativePath))) verifiedImages += 1;
            else missingImages += 1;
          }
        }
      }

      const valid = missingDetails === 0 && missingImages === 0 && Array.isArray(index);
      return {
        valid,
        type: 'properties_folder',
        id,
        totalProperties: Array.isArray(index) ? index.length : 0,
        verifiedImages,
        missingImages,
        failedDownloads: manifest.failedImages || 0,
        missingDetails,
        createdAt: manifest.createdAt,
      };
    } catch (err) {
      return { valid: false, type: 'properties_folder', id, error: err instanceof Error ? err.message : 'Corrupt folder backup' };
    }
  }

  return { valid: false, error: 'Backup not found' };
}

function guessExtFromContentType(contentType, fallbackUrl = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('pdf')) return 'pdf';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const urlExt = fallbackUrl.split('?')[0].split('.').pop()?.toLowerCase();
  if (urlExt && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'].includes(urlExt)) {
    return urlExt === 'jpeg' ? 'jpg' : urlExt;
  }
  return 'jpg';
}

async function fetchImageBuffer(url) {
  if (!url) return { ok: false, error: 'Empty URL' };
  if (url.startsWith('data:')) {
    const match = /^data:([^;,]+)?(?:;base64)?,(.+)$/s.exec(url);
    if (!match) return { ok: false, error: 'Invalid data URL' };
    return {
      ok: true,
      buffer: Buffer.from(match[2], 'base64'),
      ext: guessExtFromContentType(match[1]),
    };
  }
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Unsupported URL scheme' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const arr = await res.arrayBuffer();
    return {
      ok: true,
      buffer: Buffer.from(arr),
      ext: guessExtFromContentType(res.headers.get('content-type'), url),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
  } finally {
    clearTimeout(timer);
  }
}

function escapeCsvCell(val) {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export async function savePropertiesFolderBackup(properties = []) {
  ensureBackupsDir();
  const ts = timestampSlug();
  const id = `properties-${ts}`;
  const rootDir = path.join(BACKUPS_DIR, id);
  fs.mkdirSync(rootDir, { recursive: true });

  const createdAt = new Date().toISOString();
  const entries = [];
  let savedImages = 0;
  let failedImages = 0;

  const csvRows = [
    ['ID', 'Title', 'Project', 'Category', 'Transaction', 'Price (INR)', 'Config', 'Locality', 'Super Built-up', 'Carpet', 'Status', 'Folder'].join(','),
  ];

  for (const prop of properties) {
    const folderName = `${safeSlug(prop.title)}-${sanitizeId(prop.id || 'p')}`;
    const propDir = path.join(rootDir, folderName);
    const imagesDir = path.join(propDir, 'images');
    fs.mkdirSync(imagesDir, { recursive: true });

    fs.writeFileSync(path.join(propDir, 'details.json'), JSON.stringify(prop, null, 2), 'utf8');

    const readme = [
      `${prop.title}`,
      `Project: ${prop.projectName || ''}`,
      `Category: ${prop.category || ''} | Transaction: ${prop.transactionType || ''}`,
      `Price (INR): ${prop.price ?? ''}`,
      `Configuration: ${prop.configuration || ''}`,
      `Locality: ${prop.locality || ''}`,
      `Super Built-up Area: ${prop.superBuiltUpArea || 0} sq.ft`,
      `Carpet Area: ${prop.carpetArea || 0} sq.ft`,
      `Status: ${prop.status || ''}`,
      `Amenities: ${(prop.amenities || []).join(', ')}`,
      '',
      `Description:`,
      `${prop.description || ''}`,
    ].join('\n');
    fs.writeFileSync(path.join(propDir, 'README.txt'), readme, 'utf8');

    const imageReports = [];
    const urls = Array.isArray(prop.photoUrls) ? prop.photoUrls : [];
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const fetched = await fetchImageBuffer(url);
      if (fetched.ok) {
        const imgName = `photo-${i + 1}.${fetched.ext}`;
        const absImg = path.join(imagesDir, imgName);
        fs.writeFileSync(absImg, fetched.buffer);
        savedImages += 1;
        imageReports.push({
          url,
          saved: true,
          relativePath: `${folderName}/images/${imgName}`,
          sizeBytes: fetched.buffer.length,
        });
      } else {
        failedImages += 1;
        imageReports.push({
          url,
          saved: false,
          error: fetched.error,
        });
      }
    }

    if (prop.floorPlanUrl) {
      const fp = await fetchImageBuffer(prop.floorPlanUrl);
      if (fp.ok) {
        const fpName = `floor-plan.${fp.ext}`;
        fs.writeFileSync(path.join(propDir, fpName), fp.buffer);
        savedImages += 1;
        imageReports.push({
          url: prop.floorPlanUrl,
          saved: true,
          relativePath: `${folderName}/${fpName}`,
          sizeBytes: fp.buffer.length,
          kind: 'floor_plan',
        });
      } else {
        failedImages += 1;
        imageReports.push({
          url: prop.floorPlanUrl,
          saved: false,
          error: fp.error,
          kind: 'floor_plan',
        });
      }
    }

    entries.push({
      propertyId: prop.id,
      title: prop.title,
      folder: folderName,
      images: imageReports,
    });

    csvRows.push(
      [
        prop.id,
        prop.title,
        prop.projectName,
        prop.category,
        prop.transactionType,
        prop.price,
        prop.configuration,
        prop.locality,
        prop.superBuiltUpArea,
        prop.carpetArea,
        prop.status,
        folderName,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  fs.writeFileSync(path.join(rootDir, 'index.json'), JSON.stringify(properties, null, 2), 'utf8');
  fs.writeFileSync(path.join(rootDir, 'summary.csv'), csvRows.join('\n'), 'utf8');

  const manifest = {
    backupType: 'properties_folder',
    id,
    createdAt,
    totalProperties: properties.length,
    savedImages,
    failedImages,
    entries,
  };
  fs.writeFileSync(path.join(rootDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const sched = getBackupSchedule();
  let driveSync = null;
  if (sched.driveFolderPath) {
    driveSync = syncBackupToDriveFolder(id, sched.driveFolderPath);
  }

  return {
    id,
    type: 'properties_folder',
    folderPath: rootDir,
    totalProperties: properties.length,
    savedImages,
    failedImages,
    driveSync,
    createdAt,
  };
}

function addDirToZip(zip, dirPath, prefix = '') {
  const items = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const item of items) {
    const full = path.join(dirPath, item.name);
    const zipPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      addDirToZip(zip, full, zipPath);
    } else {
      zip.file(zipPath, fs.readFileSync(full));
    }
  }
}

export async function buildPropertiesZipBuffer(rawId) {
  ensureBackupsDir();
  const id = sanitizeId(rawId);
  const folderPath = path.join(BACKUPS_DIR, id);
  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
    throw new Error('Properties backup folder not found');
  }
  const zip = new JSZip();
  addDirToZip(zip, folderPath, id);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export function listBackups() {
  ensureBackupsDir();
  const items = fs.readdirSync(BACKUPS_DIR, { withFileTypes: true });
  const results = [];

  for (const item of items) {
    const full = path.join(BACKUPS_DIR, item.name);
    if (item.isFile() && item.name.endsWith('.json') && item.name.startsWith('data-')) {
      try {
        const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
        const stat = fs.statSync(full);
        results.push({
          id: parsed.id || item.name.replace(/\.json$/, ''),
          type: 'full_data',
          filename: item.name,
          checksum: parsed.checksum,
          counts: parsed.counts,
          sizeBytes: stat.size,
          createdAt: parsed.createdAt || stat.mtime.toISOString(),
        });
      } catch {
        // ignore bad file
      }
    } else if (item.isDirectory() && item.name.startsWith('properties-')) {
      try {
        const manifestPath = path.join(full, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          results.push({
            id: manifest.id || item.name,
            type: 'properties_folder',
            totalProperties: manifest.totalProperties || 0,
            savedImages: manifest.savedImages || 0,
            failedImages: manifest.failedImages || 0,
            createdAt: manifest.createdAt,
          });
        }
      } catch {
        // ignore bad folder
      }
    }
  }

  return results.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
