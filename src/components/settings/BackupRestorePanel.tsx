import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  DatabaseBackup,
  Download,
  FolderArchive,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';

interface ServerBackupEntry {
  id: string;
  type: 'full_data' | 'properties_folder';
  filename?: string;
  checksum?: string;
  counts?: Record<string, number>;
  sizeBytes?: number;
  totalProperties?: number;
  savedImages?: number;
  failedImages?: number;
  createdAt: string;
}

interface VerificationReport {
  id: string;
  valid: boolean;
  type?: string;
  checksumMatch?: boolean;
  countsMatch?: boolean;
  counts?: Record<string, number>;
  totalProperties?: number;
  verifiedImages?: number;
  missingImages?: number;
  failedDownloads?: number;
  error?: string;
}

interface BackupScheduleConfig {
  enabled: boolean;
  frequency: 'off' | 'hourly' | '6h' | 'daily' | 'weekly';
  time: string;
  target: 'data' | 'properties' | 'both';
  driveFolderPath: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastStatus: string | null;
  lastDriveSyncAt: string | null;
  lastDriveError: string | null;
}

function formatBytes(bytes = 0): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestorePanel() {
  const { agency, properties, leads, visits, staff, templates, exportFullStateSnapshot, importFullStateSnapshot } =
    useCRM();
  const { showToast, celebrateDone } = useToast();

  const [backups, setBackups] = useState<ServerBackupEntry[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [pushingData, setPushingData] = useState(false);
  const [creatingPropBackup, setCreatingPropBackup] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyReport, setVerifyReport] = useState<VerificationReport | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    source: string;
    counts: Record<string, number>;
    snapshot: Record<string, unknown>;
  } | null>(null);

  const [schedule, setSchedule] = useState<BackupScheduleConfig>({
    enabled: false,
    frequency: 'daily',
    time: '23:00',
    target: 'both',
    driveFolderPath: '',
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: null,
    lastDriveSyncAt: null,
    lastDriveError: null,
  });
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [runningNow, setRunningNow] = useState(false);
  const [pushingDriveId, setPushingDriveId] = useState<string | null>(null);

  const loadSchedule = async () => {
    try {
      const res = await fetch('/api/backup/schedule');
      if (!res.ok) return;
      const data = (await res.json()) as { schedule?: BackupScheduleConfig };
      if (data.schedule) setSchedule(data.schedule);
    } catch {
      // backend optional
    }
  };

  const loadBackupList = async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/backup/list');
      if (!res.ok) return;
      const data = (await res.json()) as { backups?: ServerBackupEntry[] };
      setBackups(data.backups ?? []);
    } catch {
      // backend optional
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadBackupList();
    void loadSchedule();
  }, []);

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      const res = await fetch('/api/backup/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedule }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { schedule?: BackupScheduleConfig };
      if (data.schedule) setSchedule(data.schedule);
      celebrateDone(
        'Backup Schedule Saved!',
        data.schedule?.enabled ? `Next run: ${data.schedule.frequency} @ ${data.schedule.time}` : 'Auto-backup paused'
      );
    } catch (err) {
      showToast('Schedule Save Failed', 'error', err instanceof Error ? err.message : 'Server unreachable');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleRunScheduledNow = async () => {
    setRunningNow(true);
    try {
      const res = await fetch('/api/backup/run-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: exportFullStateSnapshot() }),
      });
      const data = (await res.json()) as { ok?: boolean; created?: string[]; schedule?: BackupScheduleConfig; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Run failed');
      if (data.schedule) setSchedule(data.schedule);
      celebrateDone('Scheduled Backup Complete!', (data.created || []).join(', '));
      await loadBackupList();
    } catch (err) {
      showToast('Backup Failed', 'error', err instanceof Error ? err.message : 'Try again');
    } finally {
      setRunningNow(false);
    }
  };

  const handlePushToDrive = async (id: string) => {
    if (!schedule.driveFolderPath.trim()) {
      showToast('Drive Path Missing', 'warning', 'Set your Google Drive sync folder path above first.');
      return;
    }
    setPushingDriveId(id);
    try {
      const res = await fetch('/api/backup/drive/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, driveFolderPath: schedule.driveFolderPath.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; destPath?: string; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Drive push failed');
      celebrateDone('Pushed to Google Drive!', data.destPath || schedule.driveFolderPath);
      await loadSchedule();
    } catch (err) {
      showToast('Drive Push Failed', 'error', err instanceof Error ? err.message : 'Try again');
    } finally {
      setPushingDriveId(null);
    }
  };

  const handleDownloadFullJson = () => {
    const snapshot = exportFullStateSnapshot();
    const raw = JSON.stringify(
      {
        backupType: 'full_data',
        version: 1,
        createdAt: new Date().toISOString(),
        counts: {
          leads: leads.length,
          properties: properties.length,
          visits: visits.length,
          staff: staff.length,
          templates: templates.length,
        },
        payload: snapshot,
      },
      null,
      2
    );
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(agency?.name || 'crm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full Data Backup Downloaded', 'success');
  };

  const handlePushDataBackup = async () => {
    setPushingData(true);
    try {
      const snapshot = exportFullStateSnapshot();
      const res = await fetch('/api/backup/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { backup?: ServerBackupEntry };
      celebrateDone('Data Pushed & Backed Up!', data.backup?.filename || 'Saved to server disk');
      await loadBackupList();
      if (data.backup?.id) {
        await handleVerify(data.backup.id);
      }
    } catch (err) {
      showToast('Push Backup Failed', 'error', err instanceof Error ? err.message : 'Server unreachable');
    } finally {
      setPushingData(false);
    }
  };

  const handleCreatePropertiesBackup = async () => {
    if (properties.length === 0) {
      showToast('No Properties', 'warning', 'Add properties before creating a properties backup.');
      return;
    }
    setCreatingPropBackup(true);
    try {
      const res = await fetch('/api/backup/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { backup?: ServerBackupEntry };
      if (data.backup) {
        celebrateDone(
          'Properties Folder Backup Created!',
          `${data.backup.totalProperties} properties · ${data.backup.savedImages} images saved`
        );
        await loadBackupList();
        await handleVerify(data.backup.id);
      }
    } catch (err) {
      showToast(
        'Properties Backup Failed',
        'error',
        err instanceof Error ? err.message : 'Server unreachable'
      );
    } finally {
      setCreatingPropBackup(false);
    }
  };

  const handleVerify = async (id: string) => {
    setVerifyingId(id);
    try {
      const res = await fetch('/api/backup/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const report = (await res.json()) as VerificationReport;
      setVerifyReport(report);
      showToast(
        report.valid ? 'Backup Verified OK' : 'Verification Issue',
        report.valid ? 'success' : 'warning',
        report.valid ? `${id} passed integrity check` : report.error || 'Check report below'
      );
    } catch (err) {
      showToast('Verify Failed', 'error', err instanceof Error ? err.message : 'Try again');
    } finally {
      setVerifyingId(null);
    }
  };

  const handlePrepareRestoreFromServer = async (id: string) => {
    try {
      const res = await fetch(`/api/backup/data/${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Record<string, unknown>;
      const inner = (data.payload ?? data) as Record<string, unknown>;
      setPendingRestore({
        source: `Server backup: ${id}`,
        counts: {
          leads: Array.isArray(inner.leads) ? inner.leads.length : 0,
          properties: Array.isArray(inner.properties) ? inner.properties.length : 0,
          visits: Array.isArray(inner.visits) ? inner.visits.length : 0,
          staff: Array.isArray(inner.staff) ? inner.staff.length : 0,
          templates: Array.isArray(inner.templates) ? inner.templates.length : 0,
        },
        snapshot: data,
      });
    } catch (err) {
      showToast('Load Backup Failed', 'error', err instanceof Error ? err.message : 'Try again');
    }
  };

  const handleUploadJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Record<string, unknown>;
        const inner = (parsed.payload ?? parsed) as Record<string, unknown>;
        setPendingRestore({
          source: `File: ${file.name}`,
          counts: {
            leads: Array.isArray(inner.leads) ? inner.leads.length : 0,
            properties: Array.isArray(inner.properties) ? inner.properties.length : 0,
            visits: Array.isArray(inner.visits) ? inner.visits.length : 0,
            staff: Array.isArray(inner.staff) ? inner.staff.length : 0,
            templates: Array.isArray(inner.templates) ? inner.templates.length : 0,
          },
          snapshot: parsed,
        });
      } catch {
        showToast('Invalid JSON File', 'error', 'Upload a valid CRM backup JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    const res = importFullStateSnapshot(pendingRestore.snapshot);
    if (!res.ok) {
      showToast('Restore Failed', 'error', res.error);
      return;
    }
    setPendingRestore(null);
  };

  return (
    <div className="space-y-5">
      {/* Two Distinct Backup Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Full Data Backup & Push */}
        <div className="card-luxury p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center shrink-0">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Full CRM Data Backup &amp; Push
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Includes leads, properties, visits, staff, templates, brand theme &amp; WhatsApp automations with SHA-256 verification.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl tabular-nums">
            <div>
              <p className="font-extrabold text-base text-slate-900 dark:text-white">{leads.length}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase">Leads</p>
            </div>
            <div>
              <p className="font-extrabold text-base text-slate-900 dark:text-white">{properties.length}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase">Props</p>
            </div>
            <div>
              <p className="font-extrabold text-base text-slate-900 dark:text-white">{staff.length}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase">Staff</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pushingData}
              onClick={() => void handlePushDataBackup()}
              className="magnetic-btn min-h-[40px] px-4 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-royal-glow disabled:opacity-60"
            >
              {pushingData ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              Push &amp; Verify on Server
            </button>
            <button
              type="button"
              onClick={handleDownloadFullJson}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:border-royal-500"
            >
              <Download className="h-3.5 w-3.5 text-royal-600" />
              Download JSON
            </button>
            <label className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-emerald-500">
              <Upload className="h-3.5 w-3.5 text-emerald-600" />
              Import / Restore
              <input type="file" accept=".json,application/json" onChange={handleUploadJsonFile} className="hidden" />
            </label>
          </div>
        </div>

        {/* 2. Separate Properties Folder Backup (Images + Details) */}
        <div className="card-luxury p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
              <FolderArchive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Properties Folder Backup (Images)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Saves every property in its own folder on server disk (<code>.crm_backups/</code>) and downloadable ZIP with images, floor plans, <code>details.json</code> &amp; <code>summary.csv</code>.
              </p>
            </div>
          </div>

          <pre className="p-3 rounded-xl bg-slate-900 text-slate-200 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`properties-YYYY-MM-DD/
├── index.json · summary.csv · manifest.json
└── <property-slug>/
    ├── details.json · README.txt · floor-plan.jpg
    └── images/photo-1.jpg`}
          </pre>

          <button
            type="button"
            disabled={creatingPropBackup}
            onClick={() => void handleCreatePropertiesBackup()}
            className="magnetic-btn w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {creatingPropBackup ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FolderArchive className="h-4 w-4" />
            )}
            {creatingPropBackup
              ? 'Downloading Images & Building Folders...'
              : `Create Properties Folder Backup (${properties.length})`}
          </button>
        </div>
      </div>

      {/* Automated Backup Scheduler & Direct Google Drive Sync */}
      <form onSubmit={(e) => void handleSaveSchedule(e)} className="card-luxury p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center shrink-0">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Auto-Backup Schedule &amp; Google Drive Sync
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose when backups run automatically and mirror them directly to your Google Drive folder.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
            <input
              type="checkbox"
              checked={schedule.enabled}
              onChange={(e) => setSchedule((s) => ({ ...s, enabled: e.target.checked }))}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            {schedule.enabled ? 'Scheduler ON' : 'Scheduler OFF'}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="font-bold text-slate-500">Frequency</label>
            <select
              value={schedule.frequency}
              onChange={(e) =>
                setSchedule((s) => ({
                  ...s,
                  frequency: e.target.value as BackupScheduleConfig['frequency'],
                }))
              }
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            >
              <option value="hourly">Every Hour</option>
              <option value="6h">Every 6 Hours</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>

          <div>
            <label className="font-bold text-slate-500">Preferred Time (Daily/Weekly)</label>
            <input
              type="time"
              value={schedule.time}
              onChange={(e) => setSchedule((s) => ({ ...s, time: e.target.value }))}
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold tabular-nums"
            />
          </div>

          <div>
            <label className="font-bold text-slate-500">What to Backup</label>
            <select
              value={schedule.target}
              onChange={(e) =>
                setSchedule((s) => ({
                  ...s,
                  target: e.target.value as BackupScheduleConfig['target'],
                }))
              }
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            >
              <option value="both">Both (Data + Properties Folder)</option>
              <option value="data">Full Data JSON Only</option>
              <option value="properties">Properties Folder Only</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <CloudUpload className="h-4 w-4 text-emerald-600" />
            Google Drive Sync Folder Path (Direct Upload via Drive for Desktop)
          </label>
          <input
            type="text"
            value={schedule.driveFolderPath}
            onChange={(e) => setSchedule((s) => ({ ...s, driveFolderPath: e.target.value }))}
            placeholder="e.g. G:\My Drive\KivexCRM-Backups (or C:\Users\parth\OneDrive\CRM-Backups)"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-xs font-mono outline-none focus:border-emerald-600"
          />
          <p className="text-[11px] text-slate-500">
            Install <strong>Google Drive for Desktop</strong> so backups copied to <code>G:\My Drive\...</code> upload straight to your Google Drive automatically (zero OAuth setup).
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-[11px] text-slate-500 tabular-nums space-y-0.5">
            {schedule.nextRunAt && (
              <p>
                Next Auto-Backup: <strong>{new Date(schedule.nextRunAt).toLocaleString('en-IN')}</strong>
              </p>
            )}
            {schedule.lastRunAt && (
              <p>
                Last Run: {new Date(schedule.lastRunAt).toLocaleString('en-IN')} ·{' '}
                <strong>{schedule.lastStatus}</strong>
              </p>
            )}
            {schedule.lastDriveSyncAt && (
              <p className="text-emerald-600 font-semibold">
                Last Drive Sync: {new Date(schedule.lastDriveSyncAt).toLocaleString('en-IN')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningNow}
              onClick={() => void handleRunScheduledNow()}
              className="min-h-[40px] px-4 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              {runningNow ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Run Backup Now
            </button>
            <button
              type="submit"
              disabled={savingSchedule}
              className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
            >
              {savingSchedule ? 'Saving...' : 'Save Schedule & Drive Path'}
            </button>
          </div>
        </div>
      </form>

      {/* Restore Confirmation Preview */}
      {pendingRestore && (
        <div className="card-luxury p-5 border-amber-400 bg-amber-50/70 dark:bg-amber-950/30 space-y-3">
          <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
            Confirm Restore from {pendingRestore.source}
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300 tabular-nums">
            Found: <strong>{pendingRestore.counts.leads}</strong> leads ·{' '}
            <strong>{pendingRestore.counts.properties}</strong> properties ·{' '}
            <strong>{pendingRestore.counts.visits}</strong> visits ·{' '}
            <strong>{pendingRestore.counts.staff}</strong> staff ·{' '}
            <strong>{pendingRestore.counts.templates}</strong> templates.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmRestore}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Confirm &amp; Restore Live Data
            </button>
            <button
              type="button"
              onClick={() => setPendingRestore(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Verification Report */}
      {verifyReport && (
        <div
          className={`card-luxury p-4 flex items-start gap-3 text-xs ${
            verifyReport.valid
              ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/25'
              : 'border-rose-300 bg-rose-50/70 dark:bg-rose-950/25'
          }`}
        >
          {verifyReport.valid ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <p className="font-extrabold text-sm">
              Verification {verifyReport.valid ? 'PASSED' : 'FAILED'} — {verifyReport.id}
            </p>
            {verifyReport.type === 'full_data' ? (
              <p className="tabular-nums">
                Checksum: <strong>{verifyReport.checksumMatch ? 'MATCH' : 'MISMATCH'}</strong> ·
                Counts: <strong>{verifyReport.countsMatch ? 'MATCH' : 'MISMATCH'}</strong> ·
                Leads: {verifyReport.counts?.leads ?? 0}, Props: {verifyReport.counts?.properties ?? 0}
              </p>
            ) : (
              <p className="tabular-nums">
                Properties: <strong>{verifyReport.totalProperties ?? 0}</strong> · Verified Images:{' '}
                <strong>{verifyReport.verifiedImages ?? 0}</strong> · Missing:{' '}
                <strong>{verifyReport.missingImages ?? 0}</strong> · Failed Downloads:{' '}
                <strong>{verifyReport.failedDownloads ?? 0}</strong>
              </p>
            )}
            {verifyReport.error && <p className="text-rose-600">{verifyReport.error}</p>}
          </div>
        </div>
      )}

      {/* Saved Server Backups List */}
      <div className="card-luxury p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm sm:text-base">
            Saved Server Backups (.crm_backups/)
          </h3>
          <button
            type="button"
            onClick={() => void loadBackupList()}
            disabled={loadingList}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {backups.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No server backups yet. Click Push &amp; Verify or Create Properties Folder Backup above.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {backups.map((b) => (
              <div
                key={b.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        b.type === 'properties_folder'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                      }`}
                    >
                      {b.type === 'properties_folder' ? 'Properties Folder' : 'Full Data'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">{b.id}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {new Date(b.createdAt).toLocaleString('en-IN')} ·{' '}
                    {b.type === 'properties_folder'
                      ? `${b.totalProperties ?? 0} props · ${b.savedImages ?? 0} imgs (${b.failedImages ?? 0} skipped)`
                      : `${formatBytes(b.sizeBytes)} · ${b.counts?.leads ?? 0} leads · ${b.counts?.properties ?? 0} props`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={pushingDriveId === b.id}
                    onClick={() => void handlePushToDrive(b.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:border-royal-500 inline-flex items-center gap-1"
                    title="Copy directly to configured Google Drive sync folder"
                  >
                    {pushingDriveId === b.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <CloudUpload className="h-3 w-3 text-royal-600" />
                    )}
                    Push to Drive
                  </button>

                  <button
                    type="button"
                    disabled={verifyingId === b.id}
                    onClick={() => void handleVerify(b.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:border-emerald-500 inline-flex items-center gap-1"
                  >
                    {verifyingId === b.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3 w-3 text-emerald-600" />
                    )}
                    Verify
                  </button>

                  {b.type === 'properties_folder' ? (
                    <a
                      href={`/api/backup/properties/zip/${encodeURIComponent(b.id)}`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Download className="h-3 w-3" />
                      Download ZIP
                    </a>
                  ) : (
                    <>
                      <a
                        href={`/api/backup/data/${encodeURIComponent(b.id)}`}
                        download={`${b.id}.json`}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                      >
                        <Download className="h-3 w-3 text-royal-600" />
                        JSON
                      </a>
                      <button
                        type="button"
                        onClick={() => void handlePrepareRestoreFromServer(b.id)}
                        className="px-3 py-1.5 rounded-lg bg-royal-600 hover:bg-royal-700 text-white font-bold"
                      >
                        Restore
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
