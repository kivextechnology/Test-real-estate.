import React, { createContext, useCallback, useContext, useState } from 'react';
import type { AgencyWorkspace, NavTab, StaffMember, UserRole } from '../types/crm';
import {
  findInvitedStaffAcrossWorkspacesRemote,
  findWorkspaceByInviteCodeRemote,
  getWorkspaceRegistry,
} from '../services/offlineStore';

export type OnboardingState =
  | 'unauthenticated'
  | 'pin_locked'
  | 'invited_staff_setup'
  | 'new_owner_setup'
  | 'ready';

export interface ClerkSessionIdentity {
  id: string;
  fullName: string | null;
  email: string;
}

export interface PersistentPinSession {
  workspaceId: string;
  agencyName: string;
  user: StaffMember;
  pin: string;
  recoveryCode?: string;
}

function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `KVX-${pick(4)}-${pick(4)}`;
}

interface AuthContextValue {
  currentUser: StaffMember | null;
  clerkIdentity: ClerkSessionIdentity | null;
  onboardingState: OnboardingState;
  isSyncingSession: boolean;
  lockedSession: PersistentPinSession | null;
  invitedContext: { workspace: AgencyWorkspace; staffMember: StaffMember } | null;
  effectiveRole: UserRole;
  demoRoleOverride: 'super_admin' | 'field_agent' | null;
  setDemoRoleOverride: (role: 'super_admin' | 'field_agent' | null) => void;
  syncClerkSession: (
    clerkUser: ClerkSessionIdentity,
    onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>
  ) => Promise<void>;
  unlockWithPin: (
    pin: string,
    onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>
  ) => Promise<boolean>;
  updateSecurityPin: (newPin: string) => void;
  changeSecurityPin: (currentPin: string, newPin: string) => { ok: boolean; error?: string };
  resetPinWithRecovery: (identifier: string, newPin: string) => { ok: boolean; error?: string };
  getPinRecoveryDetails: () => {
    pin: string;
    recoveryCode: string;
    email: string;
    name: string;
    agencyName: string;
  } | null;
  completeInvitedStaffOnboarding: (
    opts: { whatsappNumber: string; pin: string },
    onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void
  ) => void;
  completeNewOwnerOnboarding: (
    opts: { agencyName: string; ownerName: string; ownerWhatsApp: string; pin: string },
    onCreateAgency: (name: string, ownerMember: StaffMember) => AgencyWorkspace
  ) => void;
  joinTeamByInviteCode: (
    opts: { inviteCode: string; fullName: string; email: string; whatsapp: string; pin: string },
    onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>,
    onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void,
    onAddStaff: (member: Omit<StaffMember, 'id' | 'joinedAt'>) => StaffMember
  ) => Promise<{ ok: boolean; error?: string }>;
  updateConnectedWhatsApp: (
    newWhatsApp: string,
    onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void
  ) => void;
  switchDemoUser: (staff: StaffMember) => void;
  logout: () => void;
  // RBAC permissions
  isAdmin: boolean;
  isActualAdmin: boolean;
  isManagerOrAbove: boolean;
  canViewAllLeads: boolean;
  canManageStaff: boolean;
  canEditProperties: boolean;
  canDeleteProperties: boolean;
  canBulkExport: boolean;
  canViewOwnerDetails: boolean;
  canViewBuilderMargin: boolean;
  canViewAllWhatsApp: boolean;
  canAccessSection: (tab: NavTab) => boolean;
  canAccessFinanceTab: (
    sub: 'property' | 'staff' | 'external' | 'property_lending' | 'money_lending'
  ) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const PIN_SESSION_KEY = 'kivex_persistent_pin_session';

function readPinSession(): PersistentPinSession | null {
  try {
    const raw = localStorage.getItem(PIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistentPinSession;
    if (parsed?.pin && parsed?.user?.email && parsed?.workspaceId) {
      return parsed;
    }
  } catch {
    // Ignore
  }
  return null;
}

function writePinSession(session: PersistentPinSession): void {
  try {
    localStorage.setItem(PIN_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialLocked = readPinSession();

  const [lockedSession, setLockedSession] = useState<PersistentPinSession | null>(initialLocked);
  const [currentUser, setCurrentUser] = useState<StaffMember | null>(null);
  const [clerkIdentity, setClerkIdentity] = useState<ClerkSessionIdentity | null>(null);
  const [isSyncingSession, setIsSyncingSession] = useState(false);
  const [onboardingState, setOnboardingState] = useState<OnboardingState>(
    initialLocked ? 'pin_locked' : 'unauthenticated'
  );
  const [invitedContext, setInvitedContext] = useState<{
    workspace: AgencyWorkspace;
    staffMember: StaffMember;
  } | null>(null);
  const [demoRoleOverride, setDemoRoleOverride] = useState<'super_admin' | 'field_agent' | null>(
    null
  );

  const syncClerkSession = useCallback(
    async (
      clerkUser: ClerkSessionIdentity,
      onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>
    ) => {
      // If returning user already has a persistent PIN session for this email, stay on PIN lock
      const existingPinSession = readPinSession();
      if (
        existingPinSession &&
        existingPinSession.user.email.toLowerCase() === clerkUser.email.trim().toLowerCase()
      ) {
        setClerkIdentity(clerkUser);
        setLockedSession(existingPinSession);
        setOnboardingState((prev) => (prev === 'ready' ? 'ready' : 'pin_locked'));
        return;
      }

      setIsSyncingSession(true);
      try {
        setClerkIdentity(clerkUser);
        const match = await findInvitedStaffAcrossWorkspacesRemote(clerkUser.email);

        if (match) {
          await onSwitchWorkspace(match.workspace);
          setInvitedContext(match);
          setCurrentUser(match.staffMember);
          setOnboardingState('invited_staff_setup');
          return;
        }

        setInvitedContext(null);
        setOnboardingState('new_owner_setup');
      } finally {
        setIsSyncingSession(false);
      }
    },
    []
  );

  const unlockWithPin = useCallback(
    async (
      pin: string,
      onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>
    ): Promise<boolean> => {
      const session = lockedSession ?? readPinSession();
      if (!session || session.pin !== pin.trim()) {
        return false;
      }

      const ws =
        getWorkspaceRegistry().find((w) => w.id === session.workspaceId) ??
        ({
          id: session.workspaceId,
          name: session.agencyName,
          inviteCode: 'KIVEX-WORKSPACE',
          ownerEmail: session.user.email,
          createdAt: new Date().toISOString().slice(0, 10),
        } satisfies AgencyWorkspace);

      await onSwitchWorkspace(ws);
      setCurrentUser(session.user);
      setOnboardingState('ready');
      return true;
    },
    [lockedSession]
  );

  const updateSecurityPin = useCallback((newPin: string) => {
    const cleanPin = newPin.trim();
    if (!/^\d{4}$/.test(cleanPin)) return;
    const session = readPinSession();
    if (session) {
      const updated: PersistentPinSession = {
        ...session,
        pin: cleanPin,
        recoveryCode: session.recoveryCode || generateRecoveryCode(),
      };
      writePinSession(updated);
      setLockedSession(updated);
    } else if (currentUser) {
      const created: PersistentPinSession = {
        workspaceId: 'default',
        agencyName: 'Propex',
        user: currentUser,
        pin: cleanPin,
        recoveryCode: generateRecoveryCode(),
      };
      writePinSession(created);
      setLockedSession(created);
    }
  }, [currentUser]);

  const changeSecurityPin = useCallback(
    (currentPin: string, newPin: string): { ok: boolean; error?: string } => {
      const cleanCurrent = currentPin.trim();
      const cleanNew = newPin.trim();
      if (!/^\d{4}$/.test(cleanNew)) {
        return { ok: false, error: 'New PIN must be exactly 4 digits.' };
      }
      const session = readPinSession();
      if (session && session.pin !== cleanCurrent) {
        return { ok: false, error: 'Current 4-digit PIN is incorrect.' };
      }
      updateSecurityPin(cleanNew);
      return { ok: true };
    },
    [updateSecurityPin]
  );

  const resetPinWithRecovery = useCallback(
    (identifier: string, newPin: string): { ok: boolean; error?: string } => {
      const cleanId = identifier.trim().toLowerCase();
      const cleanNew = newPin.trim();
      if (!/^\d{4}$/.test(cleanNew)) {
        return { ok: false, error: 'New PIN must be exactly 4 digits.' };
      }
      const session = lockedSession ?? readPinSession();
      if (!session) {
        if (currentUser && cleanId === currentUser.email.toLowerCase()) {
          updateSecurityPin(cleanNew);
          return { ok: true };
        }
        return { ok: false, error: 'No saved PIN session found on this device.' };
      }
      const emailMatch = cleanId && cleanId === session.user.email.toLowerCase();
      const codeMatch =
        Boolean(session.recoveryCode) &&
        identifier.trim().toUpperCase() === session.recoveryCode!.toUpperCase();
      if (!emailMatch && !codeMatch) {
        return {
          ok: false,
          error: 'Registered email or Recovery Code did not match.',
        };
      }
      const updated: PersistentPinSession = {
        ...session,
        pin: cleanNew,
        recoveryCode: session.recoveryCode || generateRecoveryCode(),
      };
      writePinSession(updated);
      setLockedSession(updated);
      return { ok: true };
    },
    [lockedSession, currentUser, updateSecurityPin]
  );

  const getPinRecoveryDetails = useCallback(() => {
    const existing = lockedSession ?? readPinSession();
    if (existing) {
      const recoveryCode = existing.recoveryCode || generateRecoveryCode();
      if (!existing.recoveryCode) {
        const updated = { ...existing, recoveryCode };
        writePinSession(updated);
        setLockedSession(updated);
      }
      return {
        pin: existing.pin,
        recoveryCode,
        email: existing.user.email,
        name: existing.user.name,
        agencyName: existing.agencyName,
      };
    }
    if (currentUser) {
      const recoveryCode = generateRecoveryCode();
      const created: PersistentPinSession = {
        workspaceId: 'default',
        agencyName: 'Propex',
        user: currentUser,
        pin: '0000',
        recoveryCode,
      };
      writePinSession(created);
      setLockedSession(created);
      return {
        pin: created.pin,
        recoveryCode,
        email: currentUser.email,
        name: currentUser.name,
        agencyName: created.agencyName,
      };
    }
    return null;
  }, [lockedSession, currentUser]);

  const completeInvitedStaffOnboarding = useCallback(
    (
      { whatsappNumber, pin }: { whatsappNumber: string; pin: string },
      onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void
    ) => {
      if (!invitedContext) return;
      const cleaned = whatsappNumber.trim();
      const member = invitedContext.staffMember;
      onUpdateStaff(member.id, {
        phone: cleaned,
        inviteStatus: 'Active',
      });
      const updatedMember: StaffMember = {
        ...member,
        phone: cleaned,
        inviteStatus: 'Active',
      };
      const session: PersistentPinSession = {
        workspaceId: invitedContext.workspace.id,
        agencyName: invitedContext.workspace.name,
        user: updatedMember,
        pin: pin.trim(),
      };
      writePinSession(session);
      setLockedSession(session);
      setCurrentUser(updatedMember);
      setOnboardingState('ready');
    },
    [invitedContext]
  );

  const completeNewOwnerOnboarding = useCallback(
    (
      {
        agencyName,
        ownerName,
        ownerWhatsApp,
        pin,
      }: { agencyName: string; ownerName: string; ownerWhatsApp: string; pin: string },
      onCreateAgency: (name: string, ownerMember: StaffMember) => AgencyWorkspace
    ) => {
      const email =
        clerkIdentity?.email ||
        `${ownerName.toLowerCase().replace(/\s+/g, '.')}@agency.com`;
      const cleanedWa = ownerWhatsApp.trim();
      const ownerMember: StaffMember = {
        id: `owner-${clerkIdentity?.id ?? Date.now()}`,
        name: ownerName.trim() || clerkIdentity?.fullName || 'Agency Owner',
        email,
        phone: cleanedWa,
        role: 'super_admin',
        active: true,
        directOwnerAccess: true,
        inviteStatus: 'Active',
        permissions: {
          canViewOwnerPhone: true,
          canViewAllLeads: true,
          canEditProperties: true,
          canDeleteOrExport: true,
        },
        avatarColor: '#1E56C9',
        joinedAt: new Date().toISOString().slice(0, 10),
        targetDeals: 12,
      };
      const ws = onCreateAgency(agencyName, ownerMember);
      const session: PersistentPinSession = {
        workspaceId: ws.id,
        agencyName: ws.name,
        user: ownerMember,
        pin: pin.trim(),
      };
      writePinSession(session);
      setLockedSession(session);
      setCurrentUser(ownerMember);
      setOnboardingState('ready');
    },
    [clerkIdentity]
  );

  const joinTeamByInviteCode = useCallback(
    async (
      {
        inviteCode,
        fullName,
        email,
        whatsapp,
        pin,
      }: { inviteCode: string; fullName: string; email: string; whatsapp: string; pin: string },
      onSwitchWorkspace: (ws: AgencyWorkspace) => Promise<void>,
      onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void,
      onAddStaff: (member: Omit<StaffMember, 'id' | 'joinedAt'>) => StaffMember
    ): Promise<{ ok: boolean; error?: string }> => {
      const found = await findWorkspaceByInviteCodeRemote(inviteCode);
      if (!found) {
        return {
          ok: false,
          error: 'Agency Invite Code not found. Ask your Broker for the exact code.',
        };
      }

      const { workspace: ws, state: wsState } = found;
      const emailLower = email.trim().toLowerCase();
      const existing = wsState?.staff.find((s) => s.email.toLowerCase() === emailLower);

      await onSwitchWorkspace(ws);
      let finalMember: StaffMember;
      if (existing) {
        onUpdateStaff(existing.id, {
          name: fullName.trim() || existing.name,
          phone: whatsapp.trim(),
          inviteStatus: 'Active',
        });
        finalMember = {
          ...existing,
          name: fullName.trim() || existing.name,
          phone: whatsapp.trim(),
          inviteStatus: 'Active',
        };
      } else {
        finalMember = onAddStaff({
          name: fullName.trim(),
          email: email.trim(),
          phone: whatsapp.trim(),
          role: 'field_agent',
          active: true,
          directOwnerAccess: false,
          inviteStatus: 'Active',
          permissions: {
            canViewOwnerPhone: false,
            canViewAllLeads: false,
            canEditProperties: true,
            canDeleteOrExport: false,
          },
          avatarColor: '#0EA5E9',
          targetDeals: 6,
        });
      }

      const session: PersistentPinSession = {
        workspaceId: ws.id,
        agencyName: ws.name,
        user: finalMember,
        pin: pin.trim(),
      };
      writePinSession(session);
      setLockedSession(session);
      setCurrentUser(finalMember);
      setOnboardingState('ready');

      return { ok: true };
    },
    []
  );

  const updateConnectedWhatsApp = useCallback(
    (newWhatsApp: string, onUpdateStaff: (id: string, patch: Partial<StaffMember>) => void) => {
      if (!currentUser) return;
      const cleaned = newWhatsApp.trim();
      onUpdateStaff(currentUser.id, { phone: cleaned });
      const updatedUser = { ...currentUser, phone: cleaned };
      setCurrentUser(updatedUser);
      const session = readPinSession();
      if (session) {
        writePinSession({ ...session, user: updatedUser });
      }
    },
    [currentUser]
  );

  const switchDemoUser = useCallback((staff: StaffMember) => {
    setDemoRoleOverride(null);
    setCurrentUser(staff);
    setOnboardingState('ready');
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(PIN_SESSION_KEY);
    } catch {
      // Ignore
    }
    setDemoRoleOverride(null);
    setLockedSession(null);
    setCurrentUser(null);
    setClerkIdentity(null);
    setInvitedContext(null);
    setOnboardingState('unauthenticated');
  }, []);

  const actualRole = currentUser?.role ?? 'field_agent';
  const effectiveRole: UserRole =
    actualRole === 'super_admin' && demoRoleOverride ? demoRoleOverride : actualRole;

  const isActualAdmin = actualRole === 'super_admin';
  const isAdmin = effectiveRole === 'super_admin';
  const isManagerOrAbove = effectiveRole === 'super_admin' || effectiveRole === 'manager';
  const isDemoFieldAgent = demoRoleOverride === 'field_agent';
  const perms = currentUser?.permissions;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        clerkIdentity,
        onboardingState,
        isSyncingSession,
        lockedSession,
        invitedContext,
        effectiveRole,
        demoRoleOverride,
        setDemoRoleOverride,
        syncClerkSession,
        unlockWithPin,
        updateSecurityPin,
        changeSecurityPin,
        resetPinWithRecovery,
        getPinRecoveryDetails,
        completeInvitedStaffOnboarding,
        completeNewOwnerOnboarding,
        joinTeamByInviteCode,
        updateConnectedWhatsApp,
        switchDemoUser,
        logout,
        isAdmin,
        isActualAdmin,
        isManagerOrAbove,
        canViewAllLeads: !isDemoFieldAgent && (isManagerOrAbove || Boolean(perms?.canViewAllLeads)),
        canManageStaff: isAdmin,
        canEditProperties: isAdmin || (perms?.canEditProperties ?? true),
        canDeleteProperties: !isDemoFieldAgent && (isAdmin || Boolean(perms?.canDeleteOrExport)),
        canBulkExport: !isDemoFieldAgent && (isManagerOrAbove || Boolean(perms?.canDeleteOrExport)),
        canViewOwnerDetails:
          !isDemoFieldAgent &&
          (isManagerOrAbove || Boolean(currentUser?.directOwnerAccess || perms?.canViewOwnerPhone)),
        canViewBuilderMargin: !isDemoFieldAgent && isManagerOrAbove,
        canViewAllWhatsApp:
          !isDemoFieldAgent && (isAdmin || Boolean(perms?.canViewAllWhatsApp)),
        canAccessSection: (tab: NavTab) => {
          if (isAdmin) return true;
          if (Array.isArray(perms?.allowedSections)) {
            return perms.allowedSections.includes(tab);
          }
          if (tab === 'staff' || tab === 'finance') return isManagerOrAbove;
          return true;
        },
        canAccessFinanceTab: (
          sub: 'property' | 'staff' | 'external' | 'property_lending' | 'money_lending'
        ) => {
          if (isAdmin) return true;
          if (Array.isArray(perms?.allowedSections) && !perms.allowedSections.includes('finance')) {
            return false;
          }
          const fs = perms?.financeSections;
          if (fs) {
            if (sub === 'property') return Boolean(fs.propertyInOut);
            if (sub === 'staff') return Boolean(fs.staffPayroll);
            if (sub === 'external') return Boolean(fs.externalExpenses);
            if (sub === 'property_lending') {
              return fs.propertyLending !== undefined
                ? Boolean(fs.propertyLending)
                : isManagerOrAbove;
            }
            return fs.moneyLending !== undefined ? Boolean(fs.moneyLending) : false;
          }
          if (sub === 'money_lending') return false;
          return isManagerOrAbove;
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
