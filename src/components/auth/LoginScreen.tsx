import React, { useState } from 'react';
import { SignIn, useUser } from '@clerk/react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  LockKeyhole,
  Delete,
  Loader2,
  Phone,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import { WaveCanvas } from './WaveCanvas';
import { PropexLogoMark } from '../brand/PropexLogoMark';

const COUNTRY_CODES = [
  { code: '+91', label: '🇮🇳 +91' },
  { code: '+971', label: '🇦🇪 +971' },
  { code: '+1', label: '🇺🇸 +1' },
  { code: '+44', label: '🇬🇧 +44' },
];

function ClerkSignInBox({ isSyncing }: { isSyncing: boolean }) {
  const { isLoaded, isSignedIn } = useUser();

  if (!isLoaded || isSyncing || isSignedIn) {
    return (
      <div className="my-auto py-12 flex flex-col items-center justify-center text-center space-y-2.5">
        <Loader2 className="h-7 w-7 text-[#2D5FC7] animate-spin" />
        <p className="text-xs font-bold text-slate-800">
          {isSignedIn || isSyncing ? 'Connecting your workspace...' : 'Loading sign-in...'}
        </p>
        <p className="text-[11px] text-slate-400">Checking agency invitations &amp; profile</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center w-full">
      <SignIn
        routing="hash"
        appearance={{
          variables: {
            colorPrimary: '#2D5FC7',
            colorForeground: '#0F172A',
            borderRadius: '0.75rem',
          },
          elements: {
            rootBox: 'w-full flex justify-center',
            cardBox: 'shadow-none border-0 w-full max-w-full',
            card: 'shadow-none border-0 bg-transparent p-0 w-full',
            footer: 'bg-transparent border-0 pt-2',
            footerAction: 'bg-transparent',
            headerTitle: 'font-sans text-lg font-extrabold text-slate-900',
            headerSubtitle: 'text-xs text-slate-500',
            socialButtonsBlockButton:
              'h-9 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold overflow-visible',
            formFieldInput:
              'h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold focus:ring-2 focus:ring-[#2D5FC7]',
            formButtonPrimary:
              'h-9 bg-[#2D5FC7] hover:bg-[#1E3D8A] text-white rounded-xl text-xs font-bold shadow-sm press-scale',
          },
        }}
      />
      <p className="text-[11px] text-slate-400 text-center mt-2">
        Sign in with Google once — next time unlock in 1s with your 4-digit PIN.
      </p>
    </div>
  );
}

export function LoginScreen({
  clerkEnabled = false,
  onSignOut,
}: {
  clerkEnabled?: boolean;
  onSignOut?: () => Promise<void> | void;
}) {
  const {
    clerkIdentity,
    onboardingState,
    isSyncingSession,
    lockedSession,
    invitedContext,
    unlockWithPin,
    resetPinWithRecovery,
    completeInvitedStaffOnboarding,
    completeNewOwnerOnboarding,
    joinTeamByInviteCode,
    switchDemoUser,
  } = useAuth();
  const { staff, createAgencyWorkspace, switchWorkspace, updateStaffMember, addStaffMember } =
    useCRM();
  const { showToast, celebrateDone } = useToast();

  const [useInviteCodeMode, setUseInviteCodeMode] = useState(false);
  const [agencyName, setAgencyName] = useState('');
  const [ownerName, setOwnerName] = useState(clerkIdentity?.fullName ?? '');
  const [countryCode, setCountryCode] = useState('+91');
  const [whatsappDigits, setWhatsappDigits] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');

  const [unlockPin, setUnlockPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [showForgotPin, setShowForgotPin] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [resetNewPin, setResetNewPin] = useState('');

  const handlePinKeyPress = async (digit: string) => {
    if (unlockPin.length >= 4) return;
    const next = unlockPin + digit;
    setUnlockPin(next);
    setPinError(false);

    if (next.length === 4) {
      const ok = await unlockWithPin(next, switchWorkspace);
      if (!ok) {
        setPinError(true);
        showToast('Incorrect 4-Digit PIN', 'error', 'Please try again.');
        setTimeout(() => setUnlockPin(''), 450);
      } else {
        showToast('Workspace Unlocked', 'success', lockedSession?.agencyName);
      }
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await unlockWithPin(unlockPin, switchWorkspace);
    if (!ok) {
      setPinError(true);
      showToast('Incorrect 4-Digit PIN', 'error');
      setUnlockPin('');
    }
  };

  const handleInvitedStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (whatsappDigits.replace(/\D/g, '').length < 8 || !/^\d{4}$/.test(pinInput)) {
      showToast('Check Details', 'error', 'Enter a valid WhatsApp number and a 4-digit PIN.');
      return;
    }
    const fullWa = `${countryCode} ${whatsappDigits.trim()}`;
    completeInvitedStaffOnboarding({ whatsappNumber: fullWa, pin: pinInput }, updateStaffMember);
    celebrateDone('Welcome to the Team!', `${invitedContext?.workspace.name} • ${fullWa}`);
  };

  const handleNewOwnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !agencyName.trim() ||
      whatsappDigits.replace(/\D/g, '').length < 8 ||
      !/^\d{4}$/.test(pinInput)
    ) {
      showToast(
        'Complete Setup',
        'error',
        'Agency Name, WhatsApp number, and a 4-digit Access PIN are required.'
      );
      return;
    }
    const fullWa = `${countryCode} ${whatsappDigits.trim()}`;
    completeNewOwnerOnboarding(
      {
        agencyName,
        ownerName: ownerName.trim() || clerkIdentity?.fullName || 'Agency Owner',
        ownerWhatsApp: fullWa,
        pin: pinInput,
      },
      createAgencyWorkspace
    );
    celebrateDone('Workspace Created!', `${agencyName.trim()} is ready`);
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !inviteCodeInput.trim() ||
      whatsappDigits.replace(/\D/g, '').length < 8 ||
      !/^\d{4}$/.test(pinInput)
    ) {
      showToast(
        'Check Details',
        'error',
        'Enter Invite Code, WhatsApp number, and a 4-digit PIN.'
      );
      return;
    }
    const fullWa = `${countryCode} ${whatsappDigits.trim()}`;
    const res = await joinTeamByInviteCode(
      {
        inviteCode: inviteCodeInput,
        fullName: ownerName.trim() || clerkIdentity?.fullName || 'Team Member',
        email: clerkIdentity?.email || 'agent@agency.com',
        whatsapp: fullWa,
        pin: pinInput,
      },
      switchWorkspace,
      updateStaffMember,
      addStaffMember
    );
    if (!res.ok) {
      showToast('Invalid Invite Code', 'error', res.error);
    } else {
      celebrateDone('Joined Team!', 'Workspace unlocked');
    }
  };

  return (
    <div className="h-screen max-h-screen w-screen overflow-hidden relative bg-gradient-to-b from-[#080E1E] via-[#0A0A0A] to-[#120D05] text-white font-sans flex items-center justify-center lg:justify-between p-3 sm:p-6 lg:p-8 xl:p-12 select-none">
      {/* Two ambient blurred glow orbs behind the canvas */}
      <div className="absolute -top-16 left-1/2 -translate-x-1/2 lg:left-1/4 w-[420px] h-72 bg-[#2D5FC7]/25 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 lg:left-3/4 w-[420px] h-72 bg-[#C69432]/22 rounded-full blur-3xl pointer-events-none" />

      {/* Animated Harmonic Wave Canvas */}
      <WaveCanvas />

      {/* Left Brand Panel (Desktop only) */}
      <div className="hidden lg:flex lg:w-[50%] xl:w-[48%] h-full flex-col justify-between relative z-10 py-2 shrink-0">
        {/* Top Minimal Wordmark */}
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-[#C69432]" />
          <span className="font-mono text-[11px] text-slate-400 tracking-wider uppercase">
            KIVEX TECHNOLOGY / Propex
          </span>
        </div>

        {/* Center Two-Tone Uppercase Display Headline */}
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] xl:text-[48px] font-black tracking-tight leading-[1.08] uppercase">
            <span className="block text-[#F5EFE5]">CLOSE EVERY</span>
            <span className="block text-[#4A7AE8]">PROPERTY DEAL.</span>
          </h1>
          <p className="text-sm text-slate-300/80 max-w-md leading-relaxed">
            Multi-tenant real estate CRM with instant Smart Match, 1-click WhatsApp templates,
            and role-based staff isolation — engineered for high-velocity brokerages.
          </p>
        </div>

        {/* Bottom 3-Column Metrics Strip */}
        <div className="pt-4 border-t border-white/10 flex items-center justify-between max-w-lg">
          <div>
            <p className="font-mono tabular-nums text-lg font-bold text-white">96%</p>
            <p className="text-[11px] text-slate-400">Smart Property Match</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-lg font-bold text-[#E8B62A]">1-Tap</p>
            <p className="text-[11px] text-slate-400">WhatsApp &amp; Log</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-lg font-bold text-white">PWA</p>
            <p className="text-[11px] text-slate-400">Offline Site Visits</p>
          </div>
        </div>
      </div>

      {/* Right / Centered Floating White Login Card */}
      <div className="w-full lg:w-[46%] xl:w-[42%] h-full flex items-center justify-center relative z-10 shrink-0">
        <div className="w-full max-w-[390px] sm:max-w-[420px] bg-white text-slate-900 rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] p-5 sm:p-7 border border-white/20 flex flex-col justify-between my-auto max-h-[96vh] overflow-y-auto animate-stage-in">
          {/* Card Header with White/Blue P Logo */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <PropexLogoMark />
              <div>
                <p className="text-sm font-extrabold tracking-tight text-slate-900 leading-none">
                  Propex
                </p>
                <p className="text-[10px] font-mono text-slate-400 mt-0.5">by Kivex Technology</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#2D5FC7]/10 text-[#2D5FC7] text-[10px] font-bold">
              CRM
            </span>
          </div>

          {/* 1. Persistent Returning User: 4-Digit PIN Unlock */}
          {onboardingState === 'pin_locked' && lockedSession ? (
            <div className="space-y-4 text-center py-1">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#C69432]/15 text-[#9A6F1B] text-[11px] font-bold">
                  <LockKeyhole className="h-3 w-3" />
                  {lockedSession.agencyName}
                </span>
                <h2 className="text-lg font-extrabold mt-2 text-slate-900">
                  Enter 4-Digit Access PIN
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Welcome back, <strong>{lockedSession.user.name}</strong>
                </p>
              </div>

              <form onSubmit={handlePinSubmit} className="space-y-4">
                <div className="flex justify-center gap-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center text-lg font-extrabold font-mono transition-all ${
                        pinError
                          ? 'border-rose-500 bg-rose-50 text-rose-600'
                          : unlockPin.length > i
                            ? 'border-[#2D5FC7] bg-[#2D5FC7]/10 text-[#2D5FC7] scale-105'
                            : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      {unlockPin[i] ? '•' : ''}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 max-w-[220px] mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => void handlePinKeyPress(d)}
                      className="h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-mono text-base font-bold press-scale"
                    >
                      {d}
                    </button>
                  ))}
                  <div />
                  <button
                    type="button"
                    onClick={() => void handlePinKeyPress('0')}
                    className="h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-mono text-base font-bold press-scale"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnlockPin((p) => p.slice(0, -1))}
                    className="h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-500 press-scale"
                    aria-label="Backspace"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={unlockPin}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setUnlockPin(val);
                    if (val.length === 4) {
                      void unlockWithPin(val, switchWorkspace).then((ok) => {
                        if (!ok) {
                          setPinError(true);
                          showToast('Incorrect 4-Digit PIN', 'error');
                          setTimeout(() => setUnlockPin(''), 400);
                        }
                      });
                    }
                  }}
                  placeholder="Or type 4-digit PIN"
                  className="w-full h-9 text-center rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                />
              </form>

              <div className="flex items-center justify-center gap-3 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setShowForgotPin((v) => !v)}
                  className="text-[#2D5FC7] hover:underline"
                >
                  {showForgotPin ? 'Back to PIN' : 'Forgot PIN?'}
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => void (onSignOut ? onSignOut() : undefined)}
                  className="text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                >
                  <LogOut className="h-3 w-3" />
                  Switch Account
                </button>
              </div>

              {showForgotPin && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const res = resetPinWithRecovery(recoveryInput, resetNewPin);
                    if (!res.ok) {
                      showToast('Reset Failed', 'error', res.error);
                      return;
                    }
                    setShowForgotPin(false);
                    setRecoveryInput('');
                    setResetNewPin('');
                    showToast('PIN Reset!', 'success', 'Enter your new 4-digit PIN to unlock.');
                  }}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-left"
                >
                  <p className="text-[11px] font-bold text-slate-700">
                    Reset PIN via Email or Recovery Code
                  </p>
                  <input
                    required
                    type="text"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                    placeholder="Registered email or KVX-XXXX-XXXX"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  />
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={resetNewPin}
                    onChange={(e) => setResetNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="New 4-digit PIN"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono tracking-widest"
                  />
                  <button
                    type="submit"
                    className="w-full h-9 rounded-lg bg-[#2D5FC7] text-white text-xs font-bold"
                  >
                    Reset PIN
                  </button>
                </form>
              )}
            </div>
          ) : onboardingState === 'invited_staff_setup' && invitedContext ? (
            /* 2. Case A: Invited Staff Onboarding */
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-0.5">
                <p className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Invited ({clerkIdentity?.email})
                </p>
                <p className="text-xs font-semibold text-slate-800">
                  Joining <strong className="text-[#2D5FC7]">{invitedContext.workspace.name}</strong>{' '}
                  as <span className="capitalize font-bold">{invitedContext.staffMember.role.replace('_', ' ')}</span>
                </p>
              </div>

              <form onSubmit={handleInvitedStaffSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    WhatsApp Number *
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#2D5FC7]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        autoFocus
                        value={whatsappDigits}
                        onChange={(e) => setWhatsappDigits(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold pl-8 pr-3 font-mono focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                        placeholder="98250 11223"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Create 4-Digit Quick Unlock PIN *
                  </label>
                  <div className="relative">
                    <LockKeyhole className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono tracking-widest pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                      placeholder="1234"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full h-9 rounded-xl bg-[#2D5FC7] hover:bg-[#1E3D8A] text-white font-bold text-xs shadow-sm press-scale flex items-center justify-center gap-1.5"
                >
                  Enter Workspace
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : onboardingState === 'new_owner_setup' ? (
            /* 3. Case B: New Agency Owner or Join Invite Code */
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200 truncate">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{clerkIdentity?.email}</span>
                </span>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 inline-flex items-center gap-1 shrink-0"
                  >
                    <LogOut className="h-3 w-3" />
                    Switch
                  </button>
                )}
              </div>

              {!useInviteCodeMode ? (
                <>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      1-Time Agency Setup
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Create your agency workspace, WhatsApp link &amp; 4-digit PIN.
                    </p>
                  </div>

                  <form onSubmit={handleNewOwnerSubmit} className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Company / Agency Name *
                      </label>
                      <div className="relative">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={agencyName}
                          onChange={(e) => setAgencyName(e.target.value)}
                          className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                          placeholder="e.g. Aastha Realty"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Owner Full Name *
                      </label>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={ownerName || clerkIdentity?.fullName || ''}
                          onChange={(e) => setOwnerName(e.target.value)}
                          className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        WhatsApp Number *
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Country code"
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#2D5FC7]"
                        >
                          {COUNTRY_CODES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <div className="relative flex-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            required
                            autoFocus
                            value={whatsappDigits}
                            onChange={(e) => setWhatsappDigits(e.target.value)}
                            className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                            placeholder="98250 11223"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Create 4-Digit Quick Unlock PIN *
                      </label>
                      <div className="relative">
                        <LockKeyhole className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          required
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono tracking-widest pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                          placeholder="1234"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full h-9 rounded-xl bg-[#2D5FC7] hover:bg-[#1E3D8A] text-white font-bold text-xs shadow-sm press-scale flex items-center justify-center gap-1.5"
                    >
                      Create My CRM Workspace
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => setUseInviteCodeMode(true)}
                    className="w-full text-center text-[11px] font-bold text-[#2D5FC7] hover:underline"
                  >
                    Have an Agency Invite Code? Join an existing team →
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Join Existing Team</h2>
                    <p className="text-[11px] text-slate-500">
                      Enter your Broker&apos;s Invite Code, WhatsApp, and 4-digit PIN.
                    </p>
                  </div>
                  <form onSubmit={(e) => void handleJoinByCode(e)} className="space-y-2.5">
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#C69432] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono uppercase pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7] transition-all"
                        placeholder="KIVEX-PARTTH-2026"
                      />
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          required
                          value={whatsappDigits}
                          onChange={(e) => setWhatsappDigits(e.target.value)}
                          className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7]"
                          placeholder="98250 11223"
                        />
                      </div>
                    </div>
                    <div className="relative">
                      <LockKeyhole className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full h-9 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-bold font-mono tracking-widest pl-8 pr-3 focus:outline-none focus:ring-2 focus:ring-[#2D5FC7]"
                        placeholder="Create 4-Digit PIN"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full h-9 rounded-xl bg-[#2D5FC7] hover:bg-[#1E3D8A] text-white font-bold text-xs shadow-sm press-scale flex items-center justify-center gap-1.5"
                    >
                      Join Team Workspace
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setUseInviteCodeMode(false)}
                    className="w-full text-center text-[11px] font-semibold text-slate-500 hover:underline"
                  >
                    ← Back to Create New Agency
                  </button>
                </>
              )}
            </div>
          ) : clerkEnabled ? (
            <ClerkSignInBox isSyncing={isSyncingSession} />
          ) : (
            <div className="space-y-3 py-2">
              <h2 className="text-base font-extrabold text-slate-900">Instant RBAC Role Preview</h2>
              <div className="grid grid-cols-1 gap-2">
                {staff.slice(0, 3).map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => switchDemoUser(member)}
                    className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-[#2D5FC7] transition press-scale"
                  >
                    <p className="text-xs font-bold text-slate-900">{member.name}</p>
                    <p className="text-[11px] text-[#2D5FC7] capitalize">
                      {member.role.replace('_', ' ')} • {member.phone}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
