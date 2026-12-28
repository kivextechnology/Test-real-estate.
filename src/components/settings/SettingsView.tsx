import React, { useState } from 'react';
import {
  MessageSquareText,
  Trash2,
  Download,
  Database,
  UserCog,
  Check,
  Palette,
  LockKeyhole,
  BellRing,
  MessageCircle,
  Compass,
  ExternalLink,
  Copy,
  Globe,
  DatabaseBackup,
  Shield,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { THEME_PRESETS, useTheme } from '../../context/ThemeContext';
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { requestNotificationPermission, sendSystemNotification } from '../../services/notifications';
import type { NavTab } from '../../types/crm';
import { BackupRestorePanel } from './BackupRestorePanel';
import { WhatsAppProviderSettingsCard } from './WhatsAppProviderSettingsCard';
import { PropertyOptionsSettingsCard } from './PropertyOptionsSettingsCard';
import { SystemInfraCard } from './SystemInfraCard';

export interface OpenWhatsAppTarget {
  hubTab?:
    | 'inbox'
    | 'broadcast'
    | 'triggers'
    | 'automations'
    | 'flows'
    | 'ai_agents'
    | 'templates'
    | 'connect';
  connectMode?: 'qr' | 'api';
  inboxFilter?: 'all' | 'unread' | 'direct' | 'groups' | 'api' | 'auto_replied';
}

interface SettingsViewProps {
  onTriggerInstall: () => void;
  isStandalone: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenWhatsApp?: (target?: OpenWhatsAppTarget) => void;
}

type SettingsTab = 'general' | 'brand' | 'language' | 'backup' | 'security' | 'admin';

export function SettingsView({
  onTriggerInstall,
  isStandalone,
  onNavigate,
  onOpenWhatsApp,
}: SettingsViewProps) {
  const {
    currentUser,
    canManageStaff,
    changeSecurityPin,
    resetPinWithRecovery,
    getPinRecoveryDetails,
    updateConnectedWhatsApp,
  } = useAuth();
  const {
    agency,
    updateStaffMember,
    loadSampleData,
    clearWorkspaceData,
    isOnline,
    offlineQueue,
    lastSyncedAt,
  } = useCRM();
  const {
    theme,
    setPrimaryColor,
    setAccentColor,
    applyPreset,
  } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { showToast, celebrateDone } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');

  // PIN & WhatsApp state
  const [pinMode, setPinMode] = useState<'change' | 'forgot'>('change');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [waNumber, setWaNumber] = useState(currentUser?.phone ?? '');

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: t('settings.tab.general'), icon: <Compass className="h-4 w-4" /> },
    { id: 'brand', label: t('settings.tab.brand'), icon: <Palette className="h-4 w-4" /> },
    { id: 'language', label: t('settings.tab.language'), icon: <Globe className="h-4 w-4" /> },
    { id: 'backup', label: t('settings.tab.backup'), icon: <DatabaseBackup className="h-4 w-4" /> },
    { id: 'security', label: t('settings.tab.security'), icon: <Shield className="h-4 w-4" /> },
    { id: 'admin', label: t('settings.tab.admin'), icon: <Database className="h-4 w-4" /> },
  ];

  const handlePinUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      showToast('Enter exactly 4 digits', 'error');
      return;
    }
    if (confirmPin && newPin !== confirmPin) {
      showToast('PIN Mismatch', 'error', 'New PIN and confirmation must match.');
      return;
    }
    const res =
      pinMode === 'forgot'
        ? resetPinWithRecovery(recoveryIdentifier, newPin)
        : changeSecurityPin(currentPinInput, newPin);
    if (!res.ok) {
      showToast('PIN Update Failed', 'error', res.error);
      return;
    }
    setCurrentPinInput('');
    setNewPin('');
    setConfirmPin('');
    setRecoveryIdentifier('');
    setPinMode('change');
    celebrateDone(
      pinMode === 'forgot' ? 'PIN Reset!' : 'PIN Updated!',
      'Your new 4-digit access PIN is active.'
    );
  };

  const handleDownloadRecoveryPin = () => {
    const info = getPinRecoveryDetails();
    if (!info) {
      showToast('No PIN Session', 'warning', 'Set a 4-digit PIN first.');
      return;
    }
    const text = [
      `${agency?.name || info.agencyName} — CRM PIN Recovery Card`,
      `Generated: ${new Date().toLocaleString('en-IN')}`,
      '',
      `Account Name: ${info.name}`,
      `Email: ${info.email}`,
      `Current 4-Digit PIN: ${info.pin}`,
      `Emergency Recovery Code: ${info.recoveryCode}`,
      '',
      'IMPORTANT: Keep this file offline and private. Anyone with this file can unlock or reset your PIN on this device.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(agency?.name || 'crm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-pin-recovery.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Recovery PIN File Downloaded', 'success', 'Store this .txt file safely offline.');
  };

  return (
    <div className="space-y-5 max-w-6xl animate-fade-up">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t('settings.title')}
        </h1>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">
          {t('settings.subtitle')}
        </p>
      </div>

      {/* Responsive 2-Column Settings Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Category Navigation */}
        <aside className="lg:col-span-3 card-luxury p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar sticky top-20 z-10">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 whitespace-nowrap transition shrink-0 text-left ${
                  active
                    ? 'bg-royal-600 text-white shadow-royal-glow'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className={active ? 'text-gold-300' : 'text-slate-400'}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Active Tab Content */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {activeTab === 'general' && (
            <>
              {/* Property Showcase Card (Top Priority) */}
              <div className="card-luxury p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-royal-200/80 dark:border-royal-800/70">
                <div className="flex items-start gap-3.5">
                  <div className="h-11 w-11 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center shrink-0">
                    <Compass className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold">
                      Property Showcase Page
                    </h2>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Mobile-first client catalog synced with{' '}
                      <strong>{agency?.name || 'your agency'}</strong> name, logo, and colors. Owner phone &amp; margins stay hidden.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog')}
                    className="magnetic-btn min-h-[40px] px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-royal-glow"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Open Showcase
                  </button>
                  <a
                    href="?page=catalog"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:border-royal-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-royal-600" />
                    New Tab
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}${window.location.pathname}?page=catalog`;
                      try {
                        await navigator.clipboard.writeText(url);
                        showToast('Showcase Link Copied', 'success', url);
                      } catch {
                        showToast('Showcase URL', 'info', url);
                      }
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:border-royal-500"
                  >
                    <Copy className="h-3.5 w-3.5 text-royal-600" />
                    Copy Link
                  </button>
                </div>
              </div>

              {/* Workspace Snapshot Summary */}
              <div className="card-luxury p-6 space-y-3">
                <h3 className="font-display text-base font-extrabold">Workspace Summary</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Agency</span>
                    <p className="font-extrabold text-sm mt-0.5 truncate">
                      {agency?.name || 'Propex'}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">
                      Active User
                    </span>
                    <p className="font-extrabold text-sm mt-0.5 truncate">
                      {currentUser?.name || 'Advisor'}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">
                      Sync Status
                    </span>
                    <p className="font-extrabold text-sm mt-0.5 text-emerald-600 dark:text-emerald-400">
                      {isOnline ? 'Online · Synced' : `Offline (${offlineQueue.length})`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Dynamic Property Categories, Transaction Types & Configurations */}
              <PropertyOptionsSettingsCard />
            </>
          )}

          {activeTab === 'brand' && (
            <div className="card-luxury p-6 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center">
                  <Palette className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    Appearance &amp; Brand Theme
                  </h2>
                  <p className="text-xs text-slate-500">
                    Updates CRM &amp; Property Showcase colors live
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {THEME_PRESETS.map((preset) => {
                  const active = theme.primary.toLowerCase() === preset.primary.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        applyPreset(preset);
                        showToast('Theme Applied', 'success', preset.name);
                      }}
                      className={`p-3 rounded-xl border text-left flex items-center gap-3 transition ${
                        active
                          ? 'border-royal-600 bg-royal-50/70 dark:bg-royal-900/20 ring-1 ring-royal-600/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex -space-x-1.5 shrink-0">
                        <span
                          className="h-6 w-6 rounded-full border-2 border-white shadow-sm"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <span
                          className="h-6 w-6 rounded-full border-2 border-white shadow-sm"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </div>
                      <span className="text-xs font-bold truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">
                    Custom Primary Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Primary color picker"
                      value={theme.primary}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-12 rounded-lg border border-slate-200 cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={theme.primary}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-mono font-bold uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">
                    Accent / Badge Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Accent color picker"
                      value={theme.accent}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-10 w-12 rounded-lg border border-slate-200 cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={theme.accent}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-mono font-bold uppercase"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'language' && (
            <div className="card-luxury p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    CRM Interface Language
                  </h2>
                  <p className="text-xs text-slate-500">
                    Changes navigation, headers, and controls inside the CRM only. The public Property Showcase (<code>?page=catalog</code>) stays unchanged.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setLanguage(opt.id);
                        showToast('Language Updated', 'success', opt.nativeLabel);
                      }}
                      className={`p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition ${
                        active
                          ? 'bg-royal-50/80 dark:bg-royal-900/25 border-royal-600 ring-2 ring-royal-600/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {opt.nativeLabel}
                        </p>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                          {opt.description}
                        </p>
                      </div>
                      {active && (
                        <span className="h-7 w-7 rounded-full bg-royal-600 text-white flex items-center justify-center shrink-0">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'backup' && <BackupRestorePanel />}

          {activeTab === 'security' && (
            <div className="space-y-5">
              {/* Dual Provider Modes (Personal QR + Official API Key) & Quick Replies */}
              <WhatsAppProviderSettingsCard onOpenWhatsApp={onOpenWhatsApp} />

              {/* Connected WhatsApp Number */}
              <div className="card-luxury p-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold">
                      Connected WhatsApp Number
                    </h2>
                    <p className="text-xs text-slate-500">
                      Used as &#123;Agent_WhatsApp&#125; across templates
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (waNumber.replace(/\D/g, '').length < 8) {
                      showToast('Enter a valid WhatsApp number', 'error');
                      return;
                    }
                    updateConnectedWhatsApp(waNumber, updateStaffMember);
                    celebrateDone('WhatsApp Updated!', waNumber.trim());
                  }}
                  className="flex flex-col sm:flex-row gap-2.5 pt-1"
                >
                  <input
                    type="tel"
                    value={waNumber}
                    onChange={(e) => setWaNumber(e.target.value)}
                    placeholder="+91 98250 11223"
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm font-semibold tabular-nums outline-none focus:border-royal-600"
                  />
                  <button
                    type="submit"
                    className="magnetic-btn min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    Save WhatsApp
                  </button>
                </form>
              </div>

              {/* 4-Digit PIN: Change, Forgot & Download Recovery Card */}
              <div className="card-luxury p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-10 w-10 rounded-xl bg-gold-50 text-gold-600 flex items-center justify-center shrink-0">
                      <LockKeyhole className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-extrabold">
                        Security — 4-Digit Access PIN
                      </h2>
                      <p className="text-xs text-slate-500">
                        Change PIN, reset via Forgot PIN, or download your emergency recovery card
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadRecoveryPin}
                    className="min-h-[38px] px-3.5 rounded-xl border border-gold-300 bg-gold-50 text-gold-800 dark:bg-gold-950/30 dark:text-gold-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-gold-100/80 transition shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PIN / Recovery File
                  </button>
                </div>

                {/* Mode Switcher */}
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setPinMode('change')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      pinMode === 'change'
                        ? 'bg-white dark:bg-slate-900 text-royal-600 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Change PIN
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinMode('forgot')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      pinMode === 'forgot'
                        ? 'bg-white dark:bg-slate-900 text-royal-600 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Forgot PIN?
                  </button>
                </div>

                <form onSubmit={handlePinUpdate} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {pinMode === 'change' ? (
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={currentPinInput}
                        onChange={(e) =>
                          setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="Current PIN (if set)"
                        className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-sm font-bold tracking-widest tabular-nums outline-none focus:border-royal-600"
                      />
                    ) : (
                      <input
                        type="text"
                        required
                        value={recoveryIdentifier}
                        onChange={(e) => setRecoveryIdentifier(e.target.value)}
                        placeholder="Registered email or KVX-XXXX-XXXX"
                        className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-xs font-semibold outline-none focus:border-royal-600"
                      />
                    )}
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="New 4-digit PIN"
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-sm font-bold tracking-widest tabular-nums outline-none focus:border-royal-600"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Confirm new PIN"
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-sm font-bold tracking-widest tabular-nums outline-none focus:border-royal-600"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      For security, PINs are stored only locally — never hardcoded in source code. Keep your downloaded recovery file private.
                    </p>
                    <button
                      type="submit"
                      className="magnetic-btn min-h-[42px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold"
                    >
                      {pinMode === 'forgot' ? 'Reset 4-Digit PIN' : 'Save New PIN'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Notifications */}
              <div className="card-luxury p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
                    <BellRing className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-extrabold">
                      Background Message &amp; Visit Popups
                    </h2>
                    <p className="text-xs text-slate-500">
                      OS / mobile alerts for new leads &amp; site visits
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const perm = await requestNotificationPermission();
                    if (perm === 'granted') {
                      await sendSystemNotification(
                        `${agency?.name || 'CRM'} Test Alert`,
                        'Background popup notifications are active!',
                        'dashboard'
                      );
                      showToast('Test Popup Sent', 'success');
                    } else {
                      showToast('Permission Denied', 'warning', 'Enable notifications in browser settings.');
                    }
                  }}
                  className="magnetic-btn min-h-[40px] px-4 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shrink-0"
                >
                  Enable &amp; Test Popup
                </button>
              </div>

              {/* Unified Templates Link Card (single source of truth in WhatsApp -> Templates) */}
              <div className="card-luxury p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
                    <MessageSquareText className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-extrabold">
                      WhatsApp Templates (Personal &amp; Shared)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Create, edit, and delete all Personal and Shared Agency templates right where you send them.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenWhatsApp
                      ? onOpenWhatsApp({ hubTab: 'templates' })
                      : onNavigate('templates')
                  }
                  className="magnetic-btn min-h-[40px] px-4 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  Manage Templates in WhatsApp
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'admin' && (
            <div className="space-y-5">
              <SystemInfraCard />

              <div className="card-luxury p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold">
                    Installable PWA &amp; Offline Cache
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Status: <strong>{isOnline ? 'Online' : 'Offline'}</strong> · Pending Queue:{' '}
                    <strong>{offlineQueue.length}</strong> · Last Synced:{' '}
                    {new Date(lastSyncedAt).toLocaleTimeString()}
                  </p>
                </div>
                {!isStandalone ? (
                  <button
                    onClick={onTriggerInstall}
                    className="magnetic-btn min-h-[42px] px-4 rounded-xl bg-royal-600 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0"
                  >
                    <Download className="h-4 w-4 text-gold-300" />
                    Install {agency?.name || 'CRM'} App
                  </button>
                ) : (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">
                    Running as Installed PWA
                  </span>
                )}
              </div>

              <div className="card-luxury p-6 space-y-4">
                <h2 className="font-display text-lg font-extrabold">
                  Workspace Data &amp; Administration
                </h2>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={loadSampleData}
                    className="min-h-[42px] px-4 rounded-xl bg-gold-500 hover:bg-gold-400 text-slate-950 text-xs font-bold inline-flex items-center gap-2"
                  >
                    <Database className="h-4 w-4" />
                    Load Sample Real Estate Data
                  </button>
                  <button
                    onClick={clearWorkspaceData}
                    className="min-h-[42px] px-4 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear Workspace
                  </button>
                  {canManageStaff && (
                    <button
                      onClick={() => onNavigate('staff')}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-2"
                    >
                      <UserCog className="h-4 w-4 text-royal-600" />
                      Open Team &amp; Staff Module
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
