import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  ActivityItem,
  AgencyWorkspace,
  Lead,
  LeadStage,
  OfflineSyncItem,
  Property,
  SiteVisit,
  StaffMember,
  StaffNotification,
  WhatsAppTemplate,
} from '../types/crm';
import {
  createSampleLeads,
  createSampleProperties,
  createSampleVisits,
  DEFAULT_STAFF,
} from '../data/sampleData';
import { DEFAULT_WHATSAPP_TEMPLATES } from '../services/whatsappTemplates';
import {
  fetchRemoteWorkspaceState,
  loadWorkspaceState,
  mergeWorkspaceStates,
  registerWorkspaceInRegistry,
  saveWorkspaceState,
} from '../services/offlineStore';
import { buildWhatsAppUrl } from '../utils/formatters';
import { sendSystemNotification } from '../services/notifications';
import { useToast } from './ToastContext';

interface CRMContextValue {
  agency: AgencyWorkspace | null;
  leads: Lead[];
  properties: Property[];
  visits: SiteVisit[];
  staff: StaffMember[];
  notifications: StaffNotification[];
  templates: WhatsAppTemplate[];
  offlineQueue: OfflineSyncItem[];
  isOnline: boolean;
  isHydrated: boolean;
  lastSyncedAt: string;
  createAgencyWorkspace: (
    name: string,
    ownerMember: StaffMember
  ) => AgencyWorkspace;
  switchWorkspace: (ws: AgencyWorkspace) => Promise<void>;
  loadSampleData: () => void;
  clearWorkspaceData: () => void;
  exportFullStateSnapshot: () => Record<string, unknown>;
  importFullStateSnapshot: (snapshot: Record<string, unknown>) => { ok: boolean; error?: string };
  // Leads
  addLead: (lead: Omit<Lead, 'id' | 'createdAt' | 'activities'>) => void;
  updateLead: (id: string, patch: Partial<Lead>) => void;
  moveLeadStage: (id: string, stage: LeadStage, authorName: string) => void;
  claimUnassignedLead: (id: string, staffId: string, staffName: string) => void;
  addLeadActivity: (leadId: string, item: Omit<ActivityItem, 'id' | 'timestamp'>) => void;
  reassignStaffLeads: (fromStaffId: string, toStaffId: string) => number;
  deleteLead: (id: string) => void;
  // Properties
  addProperty: (prop: Omit<Property, 'id' | 'createdAt'>) => void;
  updateProperty: (id: string, patch: Partial<Property>) => void;
  deleteProperty: (id: string) => void;
  // Visits
  addSiteVisit: (visit: Omit<SiteVisit, 'id' | 'offlineSynced'>) => void;
  completeSiteVisit: (
    visitId: string,
    feedback: { rating: number; likedPoints: string; dislikedPoints: string; nextAction: string },
    authorName: string
  ) => void;
  deleteSiteVisit: (id: string) => void;
  // Staff
  addStaffMember: (member: Omit<StaffMember, 'id' | 'joinedAt'>) => StaffMember;
  updateStaffMember: (id: string, patch: Partial<StaffMember>) => void;
  deleteStaffMember: (id: string) => void;
  markStaffNotificationsRead: (staffId: string) => void;
  // WhatsApp Templates & Logging
  addTemplate: (tpl: Omit<WhatsAppTemplate, 'id'>) => void;
  updateTemplate: (id: string, patch: Partial<WhatsAppTemplate>) => void;
  deleteTemplate: (id: string) => void;
  sendWhatsAppAndLog: (opts: {
    leadId?: string;
    phone: string;
    message: string;
    agentName: string;
    agentWhatsApp: string;
    templateName?: string;
  }) => void;
}

const CRMContext = createContext<CRMContextValue | undefined>(undefined);

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [workspaceId, setWorkspaceId] = useState<string>('default');
  const [agency, setAgency] = useState<AgencyWorkspace | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>(DEFAULT_STAFF);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>(DEFAULT_WHATSAPP_TEMPLATES);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineSyncItem[]>([]);
  const skipNextSaveRef = useRef(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(new Date().toISOString());

  const hydrateWorkspace = useCallback(async (wsId: string) => {
    setIsHydrated(false);
    const saved = await loadWorkspaceState(wsId);
    if (saved) {
      setAgency(saved.agency ?? null);
      setLeads(saved.leads ?? []);
      setProperties(saved.properties ?? []);
      setVisits(saved.visits ?? []);
      setStaff(saved.staff?.length ? saved.staff : DEFAULT_STAFF);
      setNotifications(saved.notifications ?? []);
      setTemplates(saved.templates?.length ? saved.templates : DEFAULT_WHATSAPP_TEMPLATES);
      setDeletedIds(saved.deletedIds ?? []);
      setOfflineQueue(saved.offlineQueue ?? []);
      setLastSyncedAt(saved.lastSyncedAt ?? new Date().toISOString());
    } else {
      setAgency(null);
      setLeads([]);
      setProperties([]);
      setVisits([]);
      setStaff(DEFAULT_STAFF);
      setNotifications([]);
      setTemplates(DEFAULT_WHATSAPP_TEMPLATES);
      setDeletedIds([]);
      setOfflineQueue([]);
    }
    skipNextSaveRef.current = true;
    setWorkspaceId(wsId);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    void hydrateWorkspace('default');
  }, [hydrateWorkspace]);

  // Persist current workspace state
  useEffect(() => {
    if (!isHydrated) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    void saveWorkspaceState(workspaceId, {
      agency,
      leads,
      properties,
      visits,
      staff,
      notifications,
      templates,
      deletedIds,
      offlineQueue,
      lastSyncedAt,
    });
  }, [
    workspaceId,
    agency,
    leads,
    properties,
    visits,
    staff,
    notifications,
    templates,
    deletedIds,
    offlineQueue,
    lastSyncedAt,
    isHydrated,
  ]);

  // Live background sync from Neon DB (every 8s + on tab focus) so Admin & Staff see each other's updates immediately
  const pullRemoteAndMerge = useCallback(async () => {
    if (!isHydrated || !agency || workspaceId === 'default' || !navigator.onLine) return;
    const remote = await fetchRemoteWorkspaceState(workspaceId);
    if (!remote) return;

    const merged = mergeWorkspaceStates(
      {
        agency,
        leads,
        properties,
        visits,
        staff,
        notifications,
        templates,
        deletedIds,
        offlineQueue,
        lastSyncedAt,
      },
      remote,
      true
    );

    const changed =
      merged.leads.length !== leads.length ||
      merged.properties.length !== properties.length ||
      merged.visits.length !== visits.length ||
      merged.staff.length !== staff.length ||
      merged.notifications?.length !== notifications.length ||
      JSON.stringify(merged.leads) !== JSON.stringify(leads) ||
      JSON.stringify(merged.properties) !== JSON.stringify(properties) ||
      JSON.stringify(merged.visits) !== JSON.stringify(visits);

    if (changed) {
      skipNextSaveRef.current = true;
      setLeads(merged.leads);
      setProperties(merged.properties);
      setVisits(merged.visits);
      setStaff(merged.staff.length ? merged.staff : DEFAULT_STAFF);
      setNotifications(merged.notifications ?? []);
      setTemplates(merged.templates?.length ? merged.templates : DEFAULT_WHATSAPP_TEMPLATES);
      setDeletedIds(merged.deletedIds ?? []);
      setLastSyncedAt(merged.lastSyncedAt);
    }
  }, [
    isHydrated,
    agency,
    workspaceId,
    leads,
    properties,
    visits,
    staff,
    notifications,
    templates,
    deletedIds,
    offlineQueue,
    lastSyncedAt,
  ]);

  useEffect(() => {
    if (!isHydrated || workspaceId === 'default') return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullRemoteAndMerge();
      }
    }, 8000);
    const onFocus = () => void pullRemoteAndMerge();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [isHydrated, workspaceId, pullRemoteAndMerge]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setOfflineQueue((prev) => {
        if (prev.length > 0) {
          showToast(
            `Synced ${prev.length} offline record${prev.length > 1 ? 's' : ''}`,
            'success',
            'All site-visit notes and lead updates are now synced.'
          );
        }
        return [];
      });
      setVisits((prev) => prev.map((v) => ({ ...v, offlineSynced: true })));
      setLeads((prev) =>
        prev.map((l) => ({
          ...l,
          activities: l.activities.map((a) => ({ ...a, offlinePending: false })),
        }))
      );
      setLastSyncedAt(new Date().toISOString());
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast(
        'Offline Site-Visit Mode Active',
        'warning',
        'Changes are saved locally in IndexedDB and will auto-sync when online.'
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  const queueIfOffline = useCallback(
    (entity: OfflineSyncItem['entity'], action: OfflineSyncItem['action'], label: string) => {
      if (!navigator.onLine) {
        setOfflineQueue((prev) => [
          ...prev,
          {
            id: `sync-${Date.now()}`,
            entity,
            action,
            label,
            timestamp: new Date().toISOString(),
          },
        ]);
      } else {
        setLastSyncedAt(new Date().toISOString());
      }
    },
    []
  );

  const createAgencyWorkspace = useCallback(
    (name: string, ownerMember: StaffMember): AgencyWorkspace => {
      const slug =
        name
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '')
          .slice(0, 8) || 'REALTY';
      const year = new Date().getFullYear();
      const ws: AgencyWorkspace = {
        id: `ws-${Date.now()}`,
        name: name.trim(),
        inviteCode: `KIVEX-${slug}-${year}`,
        ownerEmail: ownerMember.email.trim().toLowerCase(),
        createdAt: new Date().toISOString().slice(0, 10),
      };

      registerWorkspaceInRegistry(ws);

      const initialStaff = [ownerMember];
      setWorkspaceId(ws.id);
      setAgency(ws);
      setLeads([]);
      setProperties([]);
      setVisits([]);
      setStaff(initialStaff);
      setTemplates(DEFAULT_WHATSAPP_TEMPLATES);
      setOfflineQueue([]);
      setIsHydrated(true);

      void saveWorkspaceState(ws.id, {
        agency: ws,
        leads: [],
        properties: [],
        visits: [],
        staff: initialStaff,
        templates: DEFAULT_WHATSAPP_TEMPLATES,
        offlineQueue: [],
        lastSyncedAt: new Date().toISOString(),
      });

      return ws;
    },
    []
  );

  const switchWorkspace = useCallback(
    async (ws: AgencyWorkspace) => {
      await hydrateWorkspace(ws.id);
      setAgency(ws);
    },
    [hydrateWorkspace]
  );

  const loadSampleData = useCallback(() => {
    setProperties(createSampleProperties());
    setLeads(createSampleLeads());
    setVisits(createSampleVisits());
    setStaff((prev) => (prev.length > 1 ? prev : DEFAULT_STAFF));
    setOfflineQueue([]);
    setLastSyncedAt(new Date().toISOString());
    showToast(
      'Sample Real Estate Data Loaded',
      'success',
      '8 luxury properties, 12 leads, and 4 site visits ready to explore.'
    );
  }, [showToast]);

  const clearWorkspaceData = useCallback(() => {
    setProperties([]);
    setLeads([]);
    setVisits([]);
    setOfflineQueue([]);
    showToast('Workspace Cleared', 'info', 'Click "Load Sample Real Estate Data" anytime.');
  }, [showToast]);

  const addLead = useCallback(
    (leadData: Omit<Lead, 'id' | 'createdAt' | 'activities'>) => {
      const newLead: Lead = {
        ...leadData,
        id: `lead-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'note',
            summary: 'Lead added to CRM pipeline.',
            authorName: leadData.createdBy || 'System',
            offlinePending: !navigator.onLine,
          },
        ],
      };
      setLeads((prev) => [newLead, ...prev]);
      queueIfOffline('lead', 'create', newLead.fullName);
      showToast('Lead Added', 'success', `${newLead.fullName} added to ${newLead.stage}.`);
      void sendSystemNotification(
        'New Lead Added',
        `${newLead.fullName} • ${newLead.bhkRequirement} (${newLead.preferredLocations.join(', ')})`,
        'leads'
      );
    },
    [queueIfOffline, showToast]
  );

  const updateLead = useCallback(
    (id: string, patch: Partial<Lead>) => {
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
      queueIfOffline('lead', 'update', id);
    },
    [queueIfOffline]
  );

  const moveLeadStage = useCallback(
    (id: string, stage: LeadStage, authorName: string) => {
      setLeads((prev) =>
        prev.map((l) => {
          if (l.id !== id || l.stage === stage) return l;
          const act: ActivityItem = {
            id: `act-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'status_change',
            summary: `Pipeline stage moved from "${l.stage}" → "${stage}".`,
            authorName,
            offlinePending: !navigator.onLine,
          };
          return { ...l, stage, activities: [act, ...l.activities] };
        })
      );
      queueIfOffline('lead', 'update', `Stage → ${stage}`);
      showToast('Pipeline Updated', stage === 'Closed Won' ? 'success' : 'info', `Moved to ${stage}`);
    },
    [queueIfOffline, showToast]
  );

  const claimUnassignedLead = useCallback(
    (id: string, staffId: string, staffName: string) => {
      setLeads((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          const act: ActivityItem = {
            id: `act-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'note',
            summary: `Claimed from Unassigned Pool by ${staffName}.`,
            authorName: staffName,
            offlinePending: !navigator.onLine,
          };
          return { ...l, assignedStaffId: staffId, activities: [act, ...l.activities] };
        })
      );
      showToast('Lead Claimed', 'success', `Assigned to ${staffName}`);
    },
    [showToast]
  );

  const addLeadActivity = useCallback(
    (leadId: string, item: Omit<ActivityItem, 'id' | 'timestamp'>) => {
      const newAct: ActivityItem = {
        ...item,
        id: `act-${Date.now()}`,
        timestamp: new Date().toISOString(),
        offlinePending: !navigator.onLine,
      };
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, activities: [newAct, ...l.activities] } : l))
      );
      queueIfOffline('lead', 'update', item.summary);
    },
    [queueIfOffline]
  );

  const reassignStaffLeads = useCallback((fromStaffId: string, toStaffId: string) => {
    let count = 0;
    setLeads((prev) =>
      prev.map((l) => {
        if (l.assignedStaffId === fromStaffId) {
          count += 1;
          return { ...l, assignedStaffId: toStaffId };
        }
        return l;
      })
    );
    return count;
  }, []);

  const deleteLead = useCallback(
    (id: string) => {
      setDeletedIds((prev) => [...prev, id]);
      setLeads((prev) => prev.filter((l) => l.id !== id));
      setVisits((prev) => prev.filter((v) => v.leadId !== id));
      showToast('Lead Deleted', 'info');
    },
    [showToast]
  );

  const addProperty = useCallback(
    (prop: Omit<Property, 'id' | 'createdAt'>) => {
      const newProp: Property = {
        ...prop,
        id: `prop-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setProperties((prev) => [newProp, ...prev]);
      queueIfOffline('property', 'create', newProp.title);
      showToast('Property Listed', 'success', `${newProp.title} added to inventory.`);
    },
    [queueIfOffline, showToast]
  );

  const updateProperty = useCallback(
    (id: string, patch: Partial<Property>) => {
      setProperties((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      queueIfOffline('property', 'update', id);
    },
    [queueIfOffline]
  );

  const deleteProperty = useCallback(
    (id: string) => {
      setDeletedIds((prev) => [...prev, id]);
      setProperties((prev) => prev.filter((p) => p.id !== id));
      showToast('Property Removed', 'info');
    },
    [showToast]
  );

  const addSiteVisit = useCallback(
    (visit: Omit<SiteVisit, 'id' | 'offlineSynced'>) => {
      const newVisit: SiteVisit = {
        ...visit,
        id: `visit-${Date.now()}`,
        offlineSynced: navigator.onLine,
      };
      setVisits((prev) => [newVisit, ...prev]);

      const assignedAgent = staff.find((s) => s.id === visit.agentId);
      const lead = leads.find((l) => l.id === visit.leadId);
      const prop = properties.find((p) => p.id === visit.propertyId);
      const summary = `${lead?.fullName ?? 'Client'} at ${prop?.title ?? 'Property'} on ${visit.scheduledDate} at ${visit.scheduledTime}`;

      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          staffId: visit.agentId,
          title: 'New Site Visit Assigned',
          message: summary,
          timestamp: new Date().toISOString(),
          read: false,
        },
        ...prev,
      ]);

      queueIfOffline('visit', 'create', `Site visit ${visit.scheduledDate}`);
      showToast(
        'Site Visit Scheduled',
        'success',
        `Assigned to ${assignedAgent?.name ?? 'Staff'} • ${visit.scheduledDate} ${visit.scheduledTime}`
      );
      void sendSystemNotification(
        `Site Visit Assigned → ${assignedAgent?.name ?? 'Staff'}`,
        summary,
        'visits'
      );
    },
    [leads, properties, queueIfOffline, showToast, staff]
  );

  const completeSiteVisit = useCallback(
    (
      visitId: string,
      feedback: { rating: number; likedPoints: string; dislikedPoints: string; nextAction: string },
      authorName: string
    ) => {
      let targetLeadId = '';
      setVisits((prev) =>
        prev.map((v) => {
          if (v.id !== visitId) return v;
          targetLeadId = v.leadId;
          return {
            ...v,
            status: 'Completed',
            ...feedback,
            offlineSynced: navigator.onLine,
          };
        })
      );

      if (targetLeadId) {
        addLeadActivity(targetLeadId, {
          type: 'visit',
          summary: `Site visit completed (${feedback.rating}★). Liked: ${feedback.likedPoints || '—'}. Next: ${feedback.nextAction || 'Follow up'}`,
          authorName,
        });
      }
      queueIfOffline('visit', 'update', 'Site visit check-in');
      showToast(
        navigator.onLine ? 'Visit Check-In Saved' : 'Saved Offline',
        navigator.onLine ? 'success' : 'warning'
      );
    },
    [addLeadActivity, queueIfOffline, showToast]
  );

  const addStaffMember = useCallback(
    (member: Omit<StaffMember, 'id' | 'joinedAt'>): StaffMember => {
      const created: StaffMember = {
        ...member,
        id: `staff-${Date.now()}`,
        joinedAt: new Date().toISOString().slice(0, 10),
      };
      setStaff((prev) => [...prev, created]);
      showToast('Staff Member Added', 'success', `${created.name} (${created.role.replace('_', ' ')})`);
      return created;
    },
    [showToast]
  );

  const updateStaffMember = useCallback((id: string, patch: Partial<StaffMember>) => {
    setStaff((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const deleteSiteVisit = useCallback(
    (id: string) => {
      setDeletedIds((prev) => [...prev, id]);
      setVisits((prev) => prev.filter((v) => v.id !== id));
      showToast('Site Visit Deleted', 'info');
    },
    [showToast]
  );

  const deleteStaffMember = useCallback(
    (id: string) => {
      setDeletedIds((prev) => [...prev, id]);
      setStaff((prev) => prev.filter((s) => s.id !== id));
      setLeads((prev) =>
        prev.map((l) => (l.assignedStaffId === id ? { ...l, assignedStaffId: null } : l))
      );
      showToast('Staff Member Removed', 'info', 'Their leads moved to Unassigned Pool.');
    },
    [showToast]
  );

  const markStaffNotificationsRead = useCallback((staffId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.staffId === staffId ? { ...n, read: true } : n))
    );
  }, []);

  const addTemplate = useCallback(
    (tpl: Omit<WhatsAppTemplate, 'id'>) => {
      const created: WhatsAppTemplate = {
        ...tpl,
        id: `tpl-${Date.now()}`,
        isCustom: true,
      };
      setTemplates((prev) => [...prev, created]);
      showToast('Template Saved', 'success', created.name);
    },
    [showToast]
  );

  const updateTemplate = useCallback(
    (id: string, patch: Partial<WhatsAppTemplate>) => {
      setTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      showToast('Template Updated', 'success');
    },
    [showToast]
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      showToast('Template Deleted', 'info');
    },
    [showToast]
  );

  const exportFullStateSnapshot = useCallback((): Record<string, unknown> => {
    const waAutomations: Record<string, unknown> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('kivex_wa_automations_')) {
          const val = localStorage.getItem(k);
          if (val) waAutomations[k] = JSON.parse(val);
        }
      }
    } catch {
      // ignore
    }
    let brandTheme: unknown = null;
    try {
      const tRaw = localStorage.getItem('kivex_brand_theme_v1');
      if (tRaw) brandTheme = JSON.parse(tRaw);
    } catch {
      // ignore
    }
    return {
      agency,
      leads,
      properties,
      visits,
      staff,
      notifications,
      templates,
      brandTheme,
      waAutomations,
      exportedAt: new Date().toISOString(),
    };
  }, [agency, leads, properties, visits, staff, notifications, templates]);

  const importFullStateSnapshot = useCallback(
    (snapshot: Record<string, unknown>): { ok: boolean; error?: string } => {
      try {
        const rawState = (snapshot.payload ?? snapshot) as Record<string, unknown>;
        if (!rawState || typeof rawState !== 'object') {
          return { ok: false, error: 'Invalid backup structure.' };
        }
        if (rawState.agency && typeof rawState.agency === 'object') {
          setAgency(rawState.agency as AgencyWorkspace);
        }
        if (Array.isArray(rawState.leads)) setLeads(rawState.leads as Lead[]);
        if (Array.isArray(rawState.properties)) setProperties(rawState.properties as Property[]);
        if (Array.isArray(rawState.visits)) setVisits(rawState.visits as SiteVisit[]);
        if (Array.isArray(rawState.staff) && rawState.staff.length > 0) {
          setStaff(rawState.staff as StaffMember[]);
        }
        if (Array.isArray(rawState.notifications)) {
          setNotifications(rawState.notifications as StaffNotification[]);
        }
        if (Array.isArray(rawState.templates)) {
          setTemplates(rawState.templates as WhatsAppTemplate[]);
        }
        if (rawState.brandTheme && typeof rawState.brandTheme === 'object') {
          try {
            localStorage.setItem('kivex_brand_theme_v1', JSON.stringify(rawState.brandTheme));
          } catch {
            // ignore
          }
        }
        if (rawState.waAutomations && typeof rawState.waAutomations === 'object') {
          try {
            for (const [k, v] of Object.entries(rawState.waAutomations as Record<string, unknown>)) {
              localStorage.setItem(k, JSON.stringify(v));
            }
          } catch {
            // ignore
          }
        }
        setLastSyncedAt(new Date().toISOString());
        showToast('Backup Restored!', 'success', 'All workspace data has been restored.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Restore failed' };
      }
    },
    [showToast]
  );

  const sendWhatsAppAndLog = useCallback(
    ({
      leadId,
      phone,
      message,
      agentName,
      agentWhatsApp,
      templateName,
    }: {
      leadId?: string;
      phone: string;
      message: string;
      agentName: string;
      agentWhatsApp: string;
      templateName?: string;
    }) => {
      const url = buildWhatsAppUrl(phone, message);
      window.open(url, '_blank', 'noopener,noreferrer');
      if (leadId) {
        addLeadActivity(leadId, {
          type: 'whatsapp',
          summary: `WhatsApp message sent by ${agentName} (${agentWhatsApp})${
            templateName ? ` [${templateName}]` : ''
          }: "${message.slice(0, 90)}${message.length > 90 ? '…' : ''}"`,
          authorName: agentName,
        });
      }
      showToast('WhatsApp Opened & Logged', 'success', `Sent as ${agentName} (${agentWhatsApp})`);
    },
    [addLeadActivity, showToast]
  );

  return (
    <CRMContext.Provider
      value={{
        agency,
        leads,
        properties,
        visits,
        staff,
        notifications,
        templates,
        offlineQueue,
        isOnline,
        isHydrated,
        lastSyncedAt,
        createAgencyWorkspace,
        switchWorkspace,
        loadSampleData,
        clearWorkspaceData,
        exportFullStateSnapshot,
        importFullStateSnapshot,
        addLead,
        updateLead,
        moveLeadStage,
        claimUnassignedLead,
        addLeadActivity,
        reassignStaffLeads,
        deleteLead,
        addProperty,
        updateProperty,
        deleteProperty,
        addSiteVisit,
        completeSiteVisit,
        deleteSiteVisit,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        markStaffNotificationsRead,
        addTemplate,
        updateTemplate,
        deleteTemplate,
        sendWhatsAppAndLog,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used within CRMProvider');
  return ctx;
}
