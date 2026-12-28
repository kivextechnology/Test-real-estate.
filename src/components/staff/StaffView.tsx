import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  UserPlus,
  Shield,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  MessageCircle,
  Copy,
  Check,
  Building2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  ALL_NAV_SECTIONS,
  type StaffMember,
  type StaffPermissions,
  type UserRole,
} from '../../types/crm';
import { buildWhatsAppUrl } from '../../utils/formatters';
import { PermissionsEditor } from './PermissionsEditor';

function defaultPermissionsForRole(role: UserRole): StaffPermissions {
  const allIds = ALL_NAV_SECTIONS.map((s) => s.id);
  if (role === 'super_admin') {
    return {
      canViewOwnerPhone: true,
      canViewAllLeads: true,
      canEditProperties: true,
      canDeleteOrExport: true,
      canViewAllWhatsApp: true,
      allowedSections: allIds,
      financeSections: {
        propertyInOut: true,
        staffPayroll: true,
        externalExpenses: true,
        propertyLending: true,
        moneyLending: true,
      },
    };
  }
  if (role === 'manager') {
    return {
      canViewOwnerPhone: true,
      canViewAllLeads: true,
      canEditProperties: true,
      canDeleteOrExport: false,
      canViewAllWhatsApp: false,
      allowedSections: [
        'dashboard',
        'catalog',
        'leads',
        'properties',
        'visits',
        'notes',
        'finance',
        'templates',
        'wa_notifications',
        'settings',
      ],
      financeSections: {
        propertyInOut: true,
        staffPayroll: true,
        externalExpenses: true,
        propertyLending: true,
        moneyLending: false,
      },
    };
  }
  return {
    canViewOwnerPhone: false,
    canViewAllLeads: false,
    canEditProperties: true,
    canDeleteOrExport: false,
    canViewAllWhatsApp: false,
    allowedSections: [
      'dashboard',
      'catalog',
      'leads',
      'properties',
      'visits',
      'notes',
      'templates',
      'wa_notifications',
      'settings',
    ],
    financeSections: {
      propertyInOut: false,
      staffPayroll: false,
      externalExpenses: false,
      propertyLending: false,
      moneyLending: false,
    },
  };
}

export function StaffView() {
  const { agency, staff, leads, addStaffMember, updateStaffMember, deleteStaffMember, reassignStaffLeads } = useCRM();
  const { canManageStaff } = useAuth();
  const { showToast, celebrateDone } = useToast();

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [lastInvited, setLastInvited] = useState<StaffMember | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Invite form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [role, setRole] = useState<UserRole>('field_agent');
  const [tempPin, setTempPin] = useState('1234');
  const [perms, setPerms] = useState<StaffPermissions>(defaultPermissionsForRole('field_agent'));

  const [fromStaffId, setFromStaffId] = useState(staff[2]?.id ?? '');
  const [toStaffId, setToStaffId] = useState(staff[3]?.id ?? '');

  if (!canManageStaff) {
    return (
      <div className="card-luxury p-10 text-center max-w-md mx-auto">
        <Shield className="h-10 w-10 text-gold-500 mx-auto mb-3" />
        <h2 className="font-display text-lg font-bold">Super Admin Access Only</h2>
        <p className="text-sm text-slate-500 mt-1">
          Only the Agency Owner / Broker can manage staff accounts and RBAC permissions.
        </p>
      </div>
    );
  }

  const inviteCode = agency?.inviteCode ?? 'KIVEX-AGENCY-2026';
  const agencyName = agency?.name ?? 'Kivex Realty';

  const buildStaffInviteUrl = (member: StaffMember) => {
    const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://kivex.tech';
    const msg = [
      `👋 Welcome to *${agencyName}* on Kivex Realty CRM, ${member.name}!`,
      `🔑 Role: *${member.role.replace('_', ' ').toUpperCase()}*`,
      `👉 Sign in with Google using: *${member.email}*`,
      `🏢 Agency Invite Code: *${inviteCode}*`,
      `🌐 Open CRM: ${appUrl}`,
    ].join('\n');
    return buildWhatsAppUrl(member.phone || '+91', msg);
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      showToast('Missing Fields', 'error', 'Staff Name and Google Email are required.');
      return;
    }
    const created = addStaffMember({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      active: true,
      directOwnerAccess: perms.canViewOwnerPhone,
      permissions: perms,
      inviteStatus: 'Invited',
      tempPin: tempPin.trim() || undefined,
      avatarColor: role === 'manager' ? '#C59B27' : '#1E56C9',
      targetDeals: role === 'manager' ? 8 : 6,
    });
    setLastInvited(created);
    setShowInviteModal(false);
    celebrateDone('Staff Invited!', `${created.name} added to team`);
    setName('');
    setEmail('');
    setPhone('+91 ');
  };

  const handleReassign = () => {
    if (!fromStaffId || !toStaffId || fromStaffId === toStaffId) {
      showToast('Select two different staff members', 'warning');
      return;
    }
    const count = reassignStaffLeads(fromStaffId, toStaffId);
    showToast(
      'Leads Reassigned',
      'success',
      `Moved ${count} lead${count === 1 ? '' : 's'} to the selected advisor.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Team &amp; Staff Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Invite advisors via WhatsApp, configure granular RBAC permissions &amp; track onboarding
          </p>
        </div>
        <button
          onClick={() => {
            setRole('field_agent');
            setPerms(defaultPermissionsForRole('field_agent'));
            setShowInviteModal(true);
          }}
          className="magnetic-btn px-4 py-2.5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-sm font-semibold shadow-royal-glow inline-flex items-center gap-2 self-start"
        >
          <UserPlus className="h-4 w-4" />
          Add / Invite Staff
        </button>
      </div>

      {/* Agency Workspace Card */}
      <div className="card-luxury p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-royal-200 dark:border-royal-800/70">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-royal-600 text-white flex items-center justify-center shadow-royal-glow">
            <Building2 className="h-5 w-5 text-gold-300" />
          </div>
          <div>
            <p className="font-display font-bold text-base">{agencyName}</p>
            <p className="text-xs text-slate-500">
              Workspace ID: <span className="font-mono">{agency?.id ?? 'ws-default'}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-gold-50 dark:bg-gold-950/40 border border-gold-300/70 text-xs font-extrabold text-gold-700 dark:text-gold-400 tracking-wide">
            Invite Code: {inviteCode}
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(inviteCode);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 1800);
              showToast('Invite Code Copied', 'success');
            }}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Copy Invite Code"
          >
            {copiedCode ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* 1-Click Send Invite Banner after adding staff */}
      {lastInvited && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
              {lastInvited.name} added as {lastInvited.role.replace('_', ' ')}!
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Send their login email, PIN, and Agency Invite Code ({inviteCode}) directly on WhatsApp.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={buildStaffInviteUrl(lastInvited)}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="h-4 w-4" />
              Send Invite on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setLastInvited(null)}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Staff Directory Table */}
      <div className="card-luxury overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Staff Member</th>
                <th className="py-3.5 px-4">WhatsApp</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Onboarding</th>
                <th className="py-3.5 px-4">Leads</th>
                <th className="py-3.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((member) => {
                const leadCount = leads.filter((l) => l.assignedStaffId === member.id).length;
                const status = member.inviteStatus ?? 'Active';
                return (
                  <tr key={member.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="h-9 w-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                          style={{ backgroundColor: member.avatarColor }}
                        >
                          {member.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)}
                        </div>
                        <div>
                          <p className="font-bold">{member.name}</p>
                          <p className="text-xs text-slate-400">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <input
                        type="tel"
                        aria-label={`WhatsApp for ${member.name}`}
                        value={member.phone}
                        onChange={(e) =>
                          updateStaffMember(member.id, { phone: e.target.value })
                        }
                        className="w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold tabular-nums"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        disabled={member.role === 'super_admin'}
                        value={member.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          updateStaffMember(member.id, {
                            role: nextRole,
                            permissions: defaultPermissionsForRole(nextRole),
                            directOwnerAccess: nextRole !== 'field_agent',
                          });
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold capitalize disabled:opacity-60"
                      >
                        <option value="super_admin">Super Admin</option>
                        <option value="manager">Manager</option>
                        <option value="field_agent">Field Agent</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          !member.active
                            ? 'bg-rose-50 text-rose-700'
                            : status === 'Invited'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {!member.active
                          ? 'Deactivated'
                          : status === 'Invited'
                            ? 'Pending Login'
                            : 'Active'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold tabular-nums">{leadCount}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildStaffInviteUrl(member)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          title="Send Invite on WhatsApp"
                        >
                          <MessageCircle className="h-3 w-3" />
                          Invite
                        </a>
                        <button
                          type="button"
                          onClick={() => setEditingStaff(member)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-royal-500 text-slate-600 dark:text-slate-300"
                          title="Edit Permissions"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                        {member.role !== 'super_admin' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updateStaffMember(member.id, { active: !member.active })
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-600"
                              title={member.active ? 'Deactivate' : 'Activate'}
                            >
                              {member.active ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteStaffMember(member.id);
                                celebrateDone('Staff Removed', member.name);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50"
                              title="Delete Staff Member (Admin)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bulk Lead Reassignment */}
      <div className="card-luxury p-5 sm:p-6">
        <h3 className="font-display text-base font-bold flex items-center gap-2">
          <RefreshCw className="h-4 w-4 text-royal-600" />
          Reassign Leads (Leave / Coverage Handover)
        </h3>
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={fromStaffId}
            onChange={(e) => setFromStaffId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
          >
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                From: {s.name}
              </option>
            ))}
          </select>
          <span className="text-xs font-bold text-slate-400 text-center">→</span>
          <select
            value={toStaffId}
            onChange={(e) => setToStaffId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
          >
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                To: {s.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleReassign}
            className="px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-sm font-semibold"
          >
            Reassign All Leads
          </button>
        </div>
      </div>

      {/* Add / Invite Staff Modal */}
      {showInviteModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add or Invite Staff Member"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => setShowInviteModal(false)}
          >
            <form
              onSubmit={handleInvite}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-luxury-lg max-h-[90vh] flex flex-col overflow-hidden animate-pop-in"
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-display text-lg font-extrabold">Add / Invite Staff Member</h3>
                  <p className="text-xs text-slate-500">
                    Set login details and toggle section &amp; finance permissions
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setShowInviteModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-xs font-bold text-slate-500">Staff Full Name *</label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-medium"
                      placeholder="e.g. Kunal Mehta"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-medium"
                      placeholder="kunal@gmail.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="text-xs font-bold text-slate-500">WhatsApp (Optional)</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500">Role</label>
                    <select
                      value={role}
                      onChange={(e) => {
                        const next = e.target.value as UserRole;
                        setRole(next);
                        setPerms(defaultPermissionsForRole(next));
                      }}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-semibold"
                    >
                      <option value="field_agent">Field Agent</option>
                      <option value="manager">Manager</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500">Temp PIN (Optional)</label>
                    <input
                      value={tempPin}
                      onChange={(e) => setTempPin(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <PermissionsEditor
                  value={perms}
                  onChange={setPerms}
                  fallbackFinanceDefault={role !== 'field_agent'}
                  onResetDefault={() => setPerms(defaultPermissionsForRole(role))}
                />
              </div>

              <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
                >
                  Create Invite
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Edit Staff Permissions Modal */}
      {editingStaff &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Permissions for ${editingStaff.name}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => setEditingStaff(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-luxury-lg max-h-[90vh] flex flex-col overflow-hidden animate-pop-in"
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="h-10 w-10 rounded-full flex items-center justify-center text-white text-xs font-extrabold shrink-0"
                    style={{ backgroundColor: editingStaff.avatarColor || '#1E56C9' }}
                  >
                    {editingStaff.name
                      .split(/\s+/)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold truncate">
                      {editingStaff.name}
                    </h3>
                    <p className="text-xs text-slate-500 capitalize">
                      {editingStaff.role.replace('_', ' ')} · {editingStaff.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setEditingStaff(null)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <PermissionsEditor
                  value={editingStaff.permissions ?? defaultPermissionsForRole(editingStaff.role)}
                  fallbackFinanceDefault={editingStaff.role !== 'field_agent'}
                  onResetDefault={() => {
                    const next = defaultPermissionsForRole(editingStaff.role);
                    setEditingStaff({ ...editingStaff, permissions: next });
                    updateStaffMember(editingStaff.id, {
                      permissions: next,
                      directOwnerAccess: next.canViewOwnerPhone,
                    });
                  }}
                  onChange={(updated) => {
                    setEditingStaff({ ...editingStaff, permissions: updated });
                    updateStaffMember(editingStaff.id, {
                      permissions: updated,
                      directOwnerAccess: updated.canViewOwnerPhone,
                    });
                  }}
                />
              </div>

              <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStaff(null);
                    showToast('Permissions Saved', 'success', editingStaff.name);
                  }}
                  className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
