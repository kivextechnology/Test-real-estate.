import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Copy,
  KeyRound,
  Loader2,
  QrCode,
  Users,
} from 'lucide-react';
import type {
  WhatsAppCloudCredential,
  WhatsAppProviderSettings,
} from '../../types/crm';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_PROVIDER_SETTINGS,
  fetchWaCloudConfig,
  saveWaCloudConfig,
  testWaCloudConnection,
} from '../../services/whatsappBridge';

interface WhatsAppProviderSettingsCardProps {
  onOpenWhatsApp?: (opts?: {
    hubTab?: 'inbox' | 'connect' | 'templates' | 'triggers' | 'automations';
    connectMode?: 'qr' | 'api';
    inboxFilter?: 'all' | 'api';
  }) => void;
}

export function WhatsAppProviderSettingsCard({
  onOpenWhatsApp,
}: WhatsAppProviderSettingsCardProps) {
  const { currentUser, canViewAllWhatsApp, isAdmin } = useAuth();
  const { staff } = useCRM();
  const { showToast, celebrateDone } = useToast();

  const [settings, setSettings] = useState<WhatsAppProviderSettings>(DEFAULT_PROVIDER_SETTINGS);
  const [credentials, setCredentials] = useState<Record<string, WhatsAppCloudCredential>>({});
  const [selectedCredKey, setSelectedCredKey] = useState<string>('shared');

  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('kivex-wa-verify');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    let mounted = true;
    void fetchWaCloudConfig(currentUser.id, canViewAllWhatsApp).then((res) => {
      if (!mounted) return;
      setSettings(res.providerSettings);
      setCredentials(res.credentials);
      const key =
        res.providerSettings.cloudKeyMode === 'per_staff'
          ? currentUser.id
          : 'shared';
      setSelectedCredKey(key);
      const c = res.credentials[key];
      if (c) {
        setPhoneNumberId(c.phoneNumberId || '');
        setWabaId(c.wabaId || '');
        setAccessToken(c.accessToken || '');
        setVerifyToken(c.verifyToken || 'kivex-wa-verify');
      }
    });
    return () => {
      mounted = false;
    };
  }, [currentUser?.id, canViewAllWhatsApp]);

  const selectCredentialScope = (key: string) => {
    setSelectedCredKey(key);
    const c = credentials[key];
    setPhoneNumberId(c?.phoneNumberId || '');
    setWabaId(c?.wabaId || '');
    setAccessToken(c?.accessToken || '');
    setVerifyToken(c?.verifyToken || 'kivex-wa-verify');
    setTestStatus(null);
  };

  const handleToggleSettings = async (patch: Partial<WhatsAppProviderSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (patch.cloudKeyMode) {
      const nextKey = patch.cloudKeyMode === 'per_staff' ? currentUser?.id || 'shared' : 'shared';
      selectCredentialScope(nextKey);
    }
    const saved = await saveWaCloudConfig({ providerSettings: next });
    if (saved) {
      setSettings(saved.providerSettings);
      setCredentials(saved.credentials);
      showToast('WhatsApp Mode Updated', 'success');
    }
  };

  const handleSaveCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveWaCloudConfig({
        providerSettings: settings,
        credential: {
          staffId: selectedCredKey,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          accessToken: accessToken.trim(),
          verifyToken: verifyToken.trim() || 'kivex-wa-verify',
        },
      });
      if (!saved) throw new Error('Save failed');
      setCredentials(saved.credentials);
      const updated = saved.credentials[selectedCredKey];
      if (updated) setAccessToken(updated.accessToken || '');
      celebrateDone('API Key Saved!', `Stored safely for ${selectedCredKey === 'shared' ? 'Shared Agency' : selectedCredKey}`);
    } catch (err) {
      showToast('Save Failed', 'error', err instanceof Error ? err.message : 'Backend unreachable');
    } finally {
      setSaving(false);
    }
  };

  const handleTestKey = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const res = await testWaCloudConnection(selectedCredKey, {
        phoneNumberId: phoneNumberId.trim(),
        accessToken: accessToken.trim(),
      });
      if (res.ok) {
        setTestStatus({
          ok: true,
          msg: `Verified: ${res.verifiedName || 'Business Account'} (${res.displayPhone || phoneNumberId})`,
        });
        showToast('Cloud API Verified!', 'success', res.displayPhone || res.verifiedName);
      } else {
        setTestStatus({ ok: false, msg: res.error || 'Verification failed' });
        showToast('Verification Failed', 'error', res.error);
      }
    } finally {
      setTesting(false);
    }
  };

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/wa-cloud/webhook` : '';

  return (
    <div className="space-y-5">
      {/* Dual Provider ON/OFF Toggles */}
      <div className="card-luxury p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold">
              WhatsApp Providers (Personal QR &amp; Official API Key)
            </h2>
            <p className="text-xs text-slate-500">
              Enable Personal QR, Official Meta Cloud API Key, or run both together inside CRM
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Personal QR Toggle */}
          <label className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-3 cursor-pointer hover:border-royal-500 transition">
            <div className="flex items-start gap-2.5">
              <QrCode className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Personal WhatsApp (QR)
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Each employee scans QR using their own phone (`whatsapp-web.js`).
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.personalQrEnabled}
              onChange={(e) => void handleToggleSettings({ personalQrEnabled: e.target.checked })}
              className="h-5 w-5 accent-emerald-600 rounded shrink-0 mt-0.5"
            />
          </label>

          {/* Official Cloud API Toggle */}
          <label className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-3 cursor-pointer hover:border-royal-500 transition">
            <div className="flex items-start gap-2.5">
              <Cloud className="h-5 w-5 text-royal-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Official WhatsApp API Key
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Meta Cloud API v21.0 — zero protocol ban risk, team assignment &amp; webhooks.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.cloudApiEnabled}
              onChange={(e) => void handleToggleSettings({ cloudApiEnabled: e.target.checked })}
              className="h-5 w-5 accent-royal-600 rounded shrink-0 mt-0.5"
            />
          </label>
        </div>

        {/* Cloud API Key Config (shown when ON) */}
        {settings.cloudApiEnabled && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            {/* Shared vs Per-Staff Key Mode */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-royal-600" />
                API Key Scope Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    [
                      'shared',
                      'Shared Agency Key',
                      'One API key for the whole CRM — incoming chats are assigned to staff members.',
                    ],
                    [
                      'per_staff',
                      'Per-Staff API Keys',
                      'Each employee connects their own separate Meta Phone Number ID & token.',
                    ],
                  ] as const
                ).map(([mode, title, desc]) => {
                  const active = settings.cloudKeyMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isAdmin && mode !== settings.cloudKeyMode}
                      onClick={() => void handleToggleSettings({ cloudKeyMode: mode })}
                      className={`p-3 rounded-xl border text-left transition ${
                        active
                          ? 'bg-royal-50/80 dark:bg-royal-900/25 border-royal-600 ring-1 ring-royal-600/25'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">{title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {settings.cloudKeyMode === 'per_staff' && canViewAllWhatsApp && (
              <div>
                <label className="text-xs font-bold text-slate-500">Editing Key For Staff</label>
                <select
                  value={selectedCredKey}
                  onChange={(e) => selectCredentialScope(e.target.value)}
                  className="mt-1 w-full sm:w-72 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold"
                >
                  {staff.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveCredential(e)} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500">Phone Number ID *</label>
                  <input
                    required
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="e.g. 105489203847123"
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500">WhatsApp Business Account ID (WABA)</label>
                  <input
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="e.g. 2048192837465"
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500">Permanent Access Token *</label>
                  <input
                    type="password"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder="EAAG..."
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500">Webhook Verify Token</label>
                  <input
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder="kivex-wa-verify"
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
                  />
                </div>
              </div>

              {/* Webhook Callback URL */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Webhook Callback URL (paste in Meta Developers)
                  </span>
                  <code className="text-xs font-mono text-slate-700 dark:text-slate-200 break-all">
                    {webhookUrl}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(webhookUrl);
                    showToast('Webhook URL Copied', 'success');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <Copy className="h-3 w-3 text-royal-600" />
                  Copy
                </button>
              </div>

              {testStatus && (
                <p
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    testStatus.ok ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {testStatus.msg}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white font-bold"
                >
                  {saving ? 'Saving...' : 'Save API Key'}
                </button>
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTestKey()}
                  className="min-h-[40px] px-4 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1.5"
                >
                  {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Test &amp; Verify Key
                </button>
                {onOpenWhatsApp && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWhatsApp({ hubTab: 'connect', connectMode: 'api' })
                      }
                      className="min-h-[40px] px-4 rounded-xl border border-royal-300 dark:border-royal-700 bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 font-bold inline-flex items-center gap-1.5"
                    >
                      Open Business API Login
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWhatsApp({ hubTab: 'inbox', inboxFilter: 'api' })
                      }
                      className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold inline-flex items-center gap-1.5"
                    >
                      Open Business Inbox
                      <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
