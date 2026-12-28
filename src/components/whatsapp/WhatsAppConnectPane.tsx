import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type {
  WhatsAppProviderSettings,
  WhatsAppSafetyConfig,
  WhatsAppSessionInfo,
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

interface WhatsAppConnectPaneProps {
  sessions: WhatsAppSessionInfo[];
  wwebjsAvailable: boolean;
  healthError?: string | null;
  safetyConfig: WhatsAppSafetyConfig;
  onSaveSafety: (next: WhatsAppSafetyConfig) => Promise<void>;
  onConnect: (staffId: string, staffName: string) => Promise<void>;
  onDisconnect: (staffId: string) => Promise<void>;
  initialConnectMode?: 'qr' | 'api' | null;
  providerSettings?: WhatsAppProviderSettings;
  onProviderSettingsChange?: (next: WhatsAppProviderSettings) => void;
  onOpenBusinessInbox?: () => void;
}

const ANTI_BAN_CHECKLIST = [
  'Never blast identical cold messages to unsaved contacts — reply to inbound inquiries only.',
  'Warm up new phone numbers manually for 1–2 weeks before enabling auto-replies.',
  'Keep human typing delay (2.5–6s) and hourly rate caps enabled at all times.',
  'Keep the linked mobile phone connected to the internet at least once every 14 days (max 4 linked devices).',
  'Avoid frequently switching VPNs or hosting sessions on flagged datacenter IPs.',
  'For zero protocol ban risk on your main business number, migrate to the Official Meta WhatsApp Business Cloud API.',
];

export function WhatsAppConnectPane({
  sessions,
  wwebjsAvailable,
  healthError,
  safetyConfig,
  onSaveSafety,
  onConnect,
  onDisconnect,
  initialConnectMode = null,
  providerSettings = DEFAULT_PROVIDER_SETTINGS,
  onProviderSettingsChange,
  onOpenBusinessInbox,
}: WhatsAppConnectPaneProps) {
  const { currentUser, canViewAllWhatsApp } = useAuth();
  const { staff } = useCRM();
  const { showToast, celebrateDone } = useToast();

  const [connectMode, setConnectMode] = useState<'qr' | 'api'>(
    initialConnectMode ?? (providerSettings.cloudApiEnabled && !providerSettings.personalQrEnabled ? 'api' : 'qr')
  );
  const [draftSafety, setDraftSafety] = useState<WhatsAppSafetyConfig>(safetyConfig);
  const [savingSafety, setSavingSafety] = useState(false);

  // Business API Login form state
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('kivex-wa-verify');
  const [apiBusy, setApiBusy] = useState(false);
  const [apiStatus, setApiStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const credScopeKey =
    providerSettings.cloudKeyMode === 'per_staff' && currentUser?.id
      ? currentUser.id
      : 'shared';

  useEffect(() => {
    if (!currentUser?.id) return;
    let mounted = true;
    void fetchWaCloudConfig(currentUser.id, canViewAllWhatsApp).then((res) => {
      if (!mounted) return;
      const key =
        res.providerSettings.cloudKeyMode === 'per_staff' ? currentUser.id : 'shared';
      const c = res.credentials[key];
      if (c) {
        setPhoneNumberId(c.phoneNumberId || '');
        setWabaId(c.wabaId || '');
        setAccessToken(c.accessToken || '');
        setVerifyToken(c.verifyToken || 'kivex-wa-verify');
        if (c.status === 'connected') {
          setApiStatus({
            ok: true,
            msg: `Connected: ${c.verifiedName || 'Business Account'} (${c.displayPhone || c.phoneNumberId})`,
          });
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, [currentUser?.id, canViewAllWhatsApp]);

  const handleVerifyAndConnectApi = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiBusy(true);
    setApiStatus(null);
    try {
      const nextSettings: WhatsAppProviderSettings = {
        ...providerSettings,
        cloudApiEnabled: true,
      };
      const saved = await saveWaCloudConfig({
        providerSettings: nextSettings,
        credential: {
          staffId: credScopeKey,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          accessToken: accessToken.trim(),
          verifyToken: verifyToken.trim() || 'kivex-wa-verify',
        },
      });
      if (!saved) throw new Error('Could not save Business API credentials to backend.');
      onProviderSettingsChange?.(saved.providerSettings);
      const res = await testWaCloudConnection(credScopeKey, {
        phoneNumberId: phoneNumberId.trim(),
        accessToken: accessToken.trim(),
      });
      if (res.ok) {
        setApiStatus({
          ok: true,
          msg: `Verified: ${res.verifiedName || 'Business Account'} (${res.displayPhone || phoneNumberId})`,
        });
        celebrateDone('Business WhatsApp Connected!', res.displayPhone || res.verifiedName || phoneNumberId);
      } else {
        setApiStatus({ ok: false, msg: res.error || 'Credentials saved, but Meta verification failed.' });
        showToast('Verification Failed', 'warning', res.error);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend unreachable';
      setApiStatus({ ok: false, msg });
      showToast('Connection Error', 'error', msg);
    } finally {
      setApiBusy(false);
    }
  };

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/wa-cloud/webhook` : '';

  const mySession = currentUser
    ? sessions.find((s) => s.staffId === currentUser.id)
    : undefined;
  const myStatus = mySession?.status ?? 'disconnected';

  const handleSaveSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSafety(true);
    try {
      await onSaveSafety(draftSafety);
      showToast('Anti-Ban Guardrails Saved', 'success');
    } finally {
      setSavingSafety(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Login Mode Switcher: Personal QR vs Business API */}
      <div className="card-luxury p-2 inline-flex flex-wrap gap-1.5 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setConnectMode('qr')}
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition ${
            connectMode === 'qr'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <QrCode className="h-4 w-4" />
          Personal QR Login
        </button>
        <button
          type="button"
          onClick={() => setConnectMode('api')}
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition ${
            connectMode === 'api'
              ? 'bg-royal-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Cloud className="h-4 w-4" />
          Business API Login
        </button>
      </div>

      {connectMode === 'api' ? (
        <div className="card-luxury p-6 space-y-5 border-royal-300/70 dark:border-royal-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center shrink-0">
                <Cloud className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold">
                  Official Meta Business API Login
                </h2>
                <p className="text-xs text-slate-500">
                  Scope: <strong>{credScopeKey === 'shared' ? 'Shared Agency Key' : `Personal Key (${currentUser?.name})`}</strong> · Zero protocol ban risk · Unlocks Automations, Flows &amp; AI Agents
                </p>
              </div>
            </div>
            {onOpenBusinessInbox && (
              <button
                type="button"
                onClick={onOpenBusinessInbox}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                Open Business Inbox
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleVerifyAndConnectApi(e)} className="space-y-3.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="font-bold text-slate-500">Phone Number ID *</label>
                <input
                  required
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 105489203847123"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-500">WhatsApp Business Account ID (WABA)</label>
                <input
                  value={wabaId}
                  onChange={(e) => setWabaId(e.target.value)}
                  placeholder="e.g. 2048192837465"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="font-bold text-slate-500">Permanent Access Token *</label>
                <input
                  type="password"
                  required
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="EAAG..."
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-500">Webhook Verify Token</label>
                <input
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="kivex-wa-verify"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-mono"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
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

            {apiStatus && (
              <div
                className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  apiStatus.ok
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{apiStatus.msg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={apiBusy}
                className="magnetic-btn min-h-[42px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-2"
              >
                {apiBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify &amp; Connect Business Account
              </button>
              <a
                href="https://developers.facebook.com/docs/whatsapp/cloud-api/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-royal-600 hover:underline px-2"
              >
                Meta Cloud API Docs
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </form>
        </div>
      ) : (
        <>
          {!wwebjsAvailable && (
        <div className="card-luxury p-5 border-amber-300/70 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs sm:text-sm">
            <p className="font-bold text-amber-900 dark:text-amber-200">
              Live QR Login requires <code>whatsapp-web.js</code> on the Node backend
            </p>
            <p className="text-amber-800/90 dark:text-amber-300/90 text-xs">
              {healthError || 'Run inside Kivexrealestateapp-main and restart server.mjs:'}
            </p>
            <pre className="p-2.5 rounded-xl bg-slate-900 text-emerald-300 text-xs overflow-x-auto font-mono">
              npm install whatsapp-web.js qrcode
            </pre>
          </div>
        </div>
      )}

      {/* Personal WhatsApp QR Connection Card */}
      <div className="card-luxury p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">
                My WhatsApp ({currentUser?.name})
              </h2>
              <p className="text-xs text-slate-500">
                Persistent session via <code>LocalAuth(&#123; clientId: &quot;{currentUser?.id}&quot; &#125;)</code> — auto-restores on server restart
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
            <p>1. Click <strong>Generate QR Code</strong> (if not already connected).</p>
            <p>2. Open WhatsApp on your phone → Linked Devices → Link a Device.</p>
            <p>3. Once linked, your session stays saved and auto-reconnects after brief drops.</p>
          </div>

          {/* Rolling hourly usage */}
          {myStatus === 'ready' && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">
                  Auto-Replies (1h)
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {mySession?.autoRepliesLastHour ?? 0} / {safetyConfig.maxAutoRepliesPerHour}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">
                  Total Sends (1h)
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {mySession?.totalSendsLastHour ?? 0} / {safetyConfig.maxTotalSendsPerHour}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {myStatus !== 'ready' ? (
              <button
                type="button"
                disabled={!currentUser || myStatus === 'initializing'}
                onClick={() =>
                  currentUser && void onConnect(currentUser.id, currentUser.name)
                }
                className="magnetic-btn px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                {myStatus === 'initializing' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <QrCode className="h-4 w-4" />
                )}
                {myStatus === 'initializing' ? 'Connecting / Restoring...' : 'Generate QR Code'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => currentUser && void onDisconnect(currentUser.id)}
                className="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <LogOut className="h-4 w-4" />
                Log Out &amp; Disconnect
              </button>
            )}

            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                myStatus === 'ready'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : myStatus === 'qr'
                    ? 'bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {myStatus === 'ready' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {myStatus === 'ready'
                ? `Connected${mySession?.phoneNumber ? ` (${mySession.phoneNumber})` : ''}`
                : myStatus === 'qr'
                  ? 'Scan QR Code'
                  : myStatus}
            </span>
          </div>

          {mySession?.lastError && (
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
              {mySession.lastError}
            </p>
          )}
        </div>

        {/* QR Box */}
        <div className="md:col-span-5 flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 min-h-[240px]">
          {mySession?.qrDataUrl ? (
            <img
              src={mySession.qrDataUrl}
              alt="WhatsApp Login QR Code"
              className="h-52 w-52 rounded-xl bg-white p-2 shadow-sm"
            />
          ) : myStatus === 'ready' ? (
            <div className="text-center space-y-2">
              <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-500" />
              <p className="font-display font-bold text-sm">WhatsApp Linked &amp; Persistent</p>
              <p className="text-xs text-slate-500">
                {mySession?.pushName || currentUser?.name}
              </p>
            </div>
          ) : (
            <div className="text-center space-y-2 text-slate-400">
              <QrCode className="h-12 w-12 mx-auto opacity-60" />
              <p className="text-xs font-medium">
                Click &ldquo;Generate QR Code&rdquo; to link WhatsApp
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Anti-Ban Safety Guardrails & Guidelines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSaveSafety} className="lg:col-span-6 card-luxury p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base">Anti-Ban Guardrails</h3>
              <p className="text-[11px] text-slate-500">
                Humanized delays &amp; rolling hourly limits protect linked numbers
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold text-slate-500">Min Typing Delay (ms)</label>
              <input
                type="number"
                min={500}
                step={500}
                value={draftSafety.minDelayMs}
                onChange={(e) =>
                  setDraftSafety((p) => ({ ...p, minDelayMs: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-500">Max Typing Delay (ms)</label>
              <input
                type="number"
                min={1000}
                step={500}
                value={draftSafety.maxDelayMs}
                onChange={(e) =>
                  setDraftSafety((p) => ({ ...p, maxDelayMs: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-500">Max Auto-Replies / hr</label>
              <input
                type="number"
                min={1}
                max={120}
                value={draftSafety.maxAutoRepliesPerHour}
                onChange={(e) =>
                  setDraftSafety((p) => ({
                    ...p,
                    maxAutoRepliesPerHour: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-500">Max Total Sends / hr</label>
              <input
                type="number"
                min={1}
                max={200}
                value={draftSafety.maxTotalSendsPerHour}
                onChange={(e) =>
                  setDraftSafety((p) => ({
                    ...p,
                    maxTotalSendsPerHour: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={draftSafety.replyOnlyMode}
              onChange={(e) =>
                setDraftSafety((p) => ({ ...p, replyOnlyMode: e.target.checked }))
              }
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Reply-Only Safe Mode (skip group auto-replies &amp; cold broadcasts)
          </label>

          <button
            type="submit"
            disabled={savingSafety}
            className="magnetic-btn px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold"
          >
            {savingSafety ? 'Saving...' : 'Save Safety Limits'}
          </button>
        </form>

        {/* Anti-Ban Guidelines + Official Cloud API Migration */}
        <div className="lg:col-span-6 space-y-4">
          <div className="card-luxury p-5 space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              WhatsApp Anti-Ban Guidelines
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {ANTI_BAN_CHECKLIST.map((tip) => (
                <li key={tip} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card-luxury p-5 border-royal-200/80 dark:border-royal-800/70 bg-royal-50/40 dark:bg-royal-900/15 space-y-2.5">
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-royal-600" />
              <h3 className="font-display font-bold text-sm">
                Zero-Ban Production Path: Official Meta Cloud API
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Unofficial QR wrappers (<code>whatsapp-web.js</code>) always carry Meta ToS ban risk. For your main agency number, Meta&apos;s official Cloud API provides <strong>zero protocol ban risk</strong>, <strong>1,000 free service conversations/month</strong>, official webhooks, and mobile WhatsApp Business app co-existence.
            </p>
            <a
              href="https://developers.facebook.com/docs/whatsapp/cloud-api/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-royal-600 hover:underline"
            >
              Open Meta Cloud API Docs
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Owner / Permitted Team Session Status Table */}
      {canViewAllWhatsApp && (
        <div className="card-luxury p-5 space-y-3">
          <div>
            <h3 className="font-display font-bold text-base">
              Team WhatsApp Sessions (RBAC View)
            </h3>
            <p className="text-xs text-slate-500">
              Each employee logs in separately via QR. Owner &amp; granted staff can inspect all sessions and messages.
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {staff.map((member) => {
              const s = sessions.find((sess) => sess.staffId === member.id);
              const status = s?.status ?? 'disconnected';
              return (
                <div
                  key={member.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: member.avatarColor || '#1E56C9' }}
                    >
                      {member.name
                        .split(/\s+/)
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{member.name}</p>
                      <p className="text-slate-500 capitalize">
                        {member.role.replace('_', ' ')} • {s?.phoneNumber || member.phone}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold capitalize ${
                        status === 'ready'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {status}
                    </span>
                    {status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => void onDisconnect(member.id)}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-semibold"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
