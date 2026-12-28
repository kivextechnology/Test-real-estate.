import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  Server,
  Zap,
} from 'lucide-react';
import {
  type MediaStorageStatus,
  saveR2Settings,
  testR2Settings,
} from '../../services/mediaUpload';
import { useToast } from '../../context/ToastContext';

interface SystemStatusPayload {
  ok: boolean;
  timestamp: string;
  postgres: { configured: boolean };
  redis: { mode: string; configured: boolean; provider: string; keys?: number };
  r2: MediaStorageStatus;
  whatsappQr: { available: boolean; activeSessions: number; savedSessionCount: number };
  waCloud: { enabled: boolean; configuredKeys: number };
  backups: { count: number };
}

const CORS_SNIPPET = `[
  {
    "AllowedOrigins": ["http://localhost:5173", "https://your-domain.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]`;

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
        ok
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
      }`}
    >
      {label}
    </span>
  );
}

export function SystemInfraCard() {
  const { showToast, celebrateDone } = useToast();
  const [status, setStatus] = useState<SystemStatusPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const [accountId, setAccountId] = useState('');
  const [bucketName, setBucketName] = useState('');
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/system/status');
      if (!res.ok) return;
      const data = (await res.json()) as SystemStatusPayload;
      setStatus(data);
      if (data.r2) {
        setAccountId(data.r2.accountId || '');
        setBucketName(data.r2.bucketName || '');
        setPublicBaseUrl(data.r2.publicBaseUrl || '');
        setAccessKeyId(data.r2.accessKeyId || '');
        setSecretAccessKey(data.r2.secretAccessKey || '');
      }
    } catch {
      // backend offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/system/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SystemStatusPayload | null) => {
        if (!active || !data) return;
        setStatus(data);
        if (data.r2) {
          setAccountId(data.r2.accountId || '');
          setBucketName(data.r2.bucketName || '');
          setPublicBaseUrl(data.r2.publicBaseUrl || '');
          setAccessKeyId(data.r2.accessKeyId || '');
          setSecretAccessKey(data.r2.secretAccessKey || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSaveR2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestResult(null);
    try {
      const updated = await saveR2Settings({
        accountId,
        bucketName,
        publicBaseUrl,
        accessKeyId,
        secretAccessKey,
      });
      setStatus((prev) => (prev ? { ...prev, r2: updated } : prev));
      setAccessKeyId(updated.accessKeyId || '');
      setSecretAccessKey(updated.secretAccessKey || '');
      celebrateDone('Cloudflare R2 Saved!', updated.bucketName || 'Bucket configured');
    } catch (err) {
      showToast('Save Failed', 'error', err instanceof Error ? err.message : 'Backend error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestR2 = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testR2Settings();
      setTestResult({
        ok: res.ok,
        msg: res.ok ? `Connected to bucket "${res.bucketName}"` : res.error || 'Failed',
      });
      showToast(res.ok ? 'R2 Connected!' : 'R2 Check Failed', res.ok ? 'success' : 'error', res.error);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* System Architecture Health Matrix */}
      <div className="card-luxury p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold">
                System Infrastructure Status
              </h2>
              <p className="text-xs text-slate-500">
                Live diagnostics for database, Redis cache, Cloudflare R2, WhatsApp &amp; backups
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-royal-600 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-royal-600" /> Neon Postgres
              </span>
              <StatusPill
                ok={Boolean(status?.postgres.configured)}
                label={status?.postgres.configured ? 'Connected' : 'Local Only'}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {status?.postgres.configured ? 'Cloud snapshot sync live' : 'Set DATABASE_URL in .env.local'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-amber-500" /> Redis Cache
              </span>
              <StatusPill
                ok={Boolean(status?.redis.configured)}
                label={status?.redis.configured ? status.redis.mode : 'Memory Fallback'}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {status?.redis.provider || 'Checking...'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5">
                <Cloud className="h-3.5 w-3.5 text-sky-500" /> Cloudflare R2
              </span>
              <StatusPill
                ok={Boolean(status?.r2.configured)}
                label={status?.r2.configured ? 'R2 Live' : 'Fallback Mode'}
              />
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {status?.r2.configured ? status.r2.bucketName : 'Compressed local / URL uploads active'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold">WhatsApp QR</span>
              <StatusPill
                ok={Boolean(status?.whatsappQr.activeSessions)}
                label={`${status?.whatsappQr.activeSessions ?? 0} live`}
              />
            </div>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {status?.whatsappQr.savedSessionCount ?? 0} saved session(s)
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold">Meta Cloud API</span>
              <StatusPill
                ok={Boolean(status?.waCloud.enabled)}
                label={status?.waCloud.enabled ? 'Enabled' : 'Off'}
              />
            </div>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {status?.waCloud.configuredKeys ?? 0} configured key(s)
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5 text-emerald-500" /> Backups
              </span>
              <StatusPill ok={(status?.backups.count ?? 0) > 0} label={`${status?.backups.count ?? 0} saved`} />
            </div>
            <p className="text-[11px] text-slate-500">SHA-256 verified JSON &amp; ZIP</p>
          </div>
        </div>
      </div>

      {/* Cloudflare R2 Object Storage Config */}
      <div className="card-luxury p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 flex items-center justify-center">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold">
              Cloudflare R2 Storage (Property Photos)
            </h2>
            <p className="text-xs text-slate-500">
              Direct presigned PUT uploads keep secrets strictly server-side (<code>.env.local</code> or gitignored <code>.r2_config.json</code>)
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveR2(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-500">R2 Account ID *</label>
              <input
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                placeholder="32-char Cloudflare Account ID"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500">Bucket Name *</label>
              <input
                value={bucketName}
                onChange={(e) => setBucketName(e.target.value)}
                placeholder="e.g. propex-media"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-500">Public Base URL (CDN or r2.dev) *</label>
            <input
              value={publicBaseUrl}
              onChange={(e) => setPublicBaseUrl(e.target.value)}
              placeholder="https://cdn.youragency.com or https://pub-xxxx.r2.dev"
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-500">Access Key ID *</label>
              <input
                type="password"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                placeholder="R2 API Token Access Key"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500">Secret Access Key *</label>
              <input
                type="password"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder="R2 API Token Secret Key"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
          </div>

          {testResult && (
            <p
              className={`font-bold flex items-center gap-1.5 ${
                testResult.ok ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {testResult.msg}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white font-bold"
            >
              {saving ? 'Saving...' : 'Save R2 Config'}
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestR2()}
              className="min-h-[40px] px-4 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1.5"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Test R2 Connection
            </button>
          </div>
        </form>

        {/* Bucket CORS Helper */}
        <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-300">
              One-Time R2 Bucket CORS Rule (paste in Cloudflare Dashboard)
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(CORS_SNIPPET);
                showToast('CORS JSON Copied', 'success');
              }}
              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>
          <pre className="text-[10px] font-mono text-emerald-300 overflow-x-auto leading-relaxed">
            {CORS_SNIPPET}
          </pre>
        </div>
      </div>
    </div>
  );
}
