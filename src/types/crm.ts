export type UserRole = 'super_admin' | 'manager' | 'field_agent';

export interface FinanceSubPermissions {
  propertyInOut: boolean;
  staffPayroll: boolean;
  externalExpenses: boolean;
  propertyLending?: boolean;
  moneyLending?: boolean;
}

export interface StaffPermissions {
  canViewOwnerPhone: boolean;
  canViewAllLeads: boolean;
  canEditProperties: boolean;
  canDeleteOrExport: boolean;
  canViewAllWhatsApp?: boolean;
  allowedSections?: NavTab[];
  financeSections?: FinanceSubPermissions;
}

export const ALL_NAV_SECTIONS: Array<{ id: NavTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'catalog', label: 'Showcase' },
  { id: 'leads', label: 'Leads' },
  { id: 'properties', label: 'Properties' },
  { id: 'visits', label: 'Site Visits' },
  { id: 'notes', label: 'Notes' },
  { id: 'finance', label: 'Business Finance' },
  { id: 'templates', label: 'WhatsApp' },
  { id: 'wa_notifications', label: 'WA Notifications' },
  { id: 'staff', label: 'Team & Staff' },
  { id: 'settings', label: 'Settings' },
];

export interface AgencyWorkspace {
  id: string;
  name: string;
  inviteCode: string;
  ownerEmail: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  active: boolean;
  directOwnerAccess: boolean;
  permissions?: StaffPermissions;
  inviteStatus?: 'Invited' | 'Active';
  tempPin?: string;
  avatarColor: string;
  joinedAt: string;
  targetDeals: number;
}

export type LeadStage =
  | 'New Inquiry'
  | 'Contacted / Qualified'
  | 'Site Visit Scheduled'
  | 'Site Visit Done'
  | 'Negotiation / Token'
  | 'Closed Won'
  | 'Closed Lost';

export const LEAD_STAGES: LeadStage[] = [
  'New Inquiry',
  'Contacted / Qualified',
  'Site Visit Scheduled',
  'Site Visit Done',
  'Negotiation / Token',
  'Closed Won',
  'Closed Lost',
];

export type LeadSource =
  | 'Walk-in'
  | 'Reference'
  | 'Instagram/Meta Ads'
  | 'Portal'
  | 'Cold Call';

export type LeadPriority = 'Hot' | 'Warm' | 'Cold';
export type LookingForType = 'Buy' | 'Rent' | 'Commercial';

export interface ActivityItem {
  id: string;
  timestamp: string;
  type: 'call' | 'visit' | 'note' | 'status_change' | 'whatsapp';
  summary: string;
  authorName: string;
  offlinePending?: boolean;
}

export interface Lead {
  id: string;
  fullName: string;
  phone: string;
  source: LeadSource;
  budgetMin: number; // in INR
  budgetMax: number; // in INR
  lookingFor: LookingForType;
  preferredLocations: string[];
  bhkRequirement: string;
  assignedStaffId: string | null; // null => Unassigned Pool
  priority: LeadPriority;
  stage: LeadStage;
  nextFollowUpDate: string; // YYYY-MM-DD
  nextFollowUpTime: string; // HH:mm
  notes: string;
  activities: ActivityItem[];
  createdBy?: string;
  createdAt: string;
}

export type PropertyCategory = string;

export type TransactionType = string;
export type PropertyStatus = 'Available' | 'On Hold' | 'Sold/Rented';

export interface Property {
  id: string;
  title: string;
  projectName: string;
  category: PropertyCategory;
  transactionType: TransactionType;
  price: number; // in INR
  carpetArea: number; // sq. ft.
  superBuiltUpArea: number; // sq. ft.
  configuration: string;
  locality: string;
  amenities: string[];
  status: PropertyStatus;
  ownerName: string;
  ownerPhone: string;
  builderPayoutMargin: string; // Confidential to Admin/Manager
  photoUrls: string[];
  brochureUrl: string;
  floorPlanUrl: string;
  mapUrl: string;
  description: string;
  createdAt: string;
}

export type VisitStatus = 'Scheduled' | 'Completed' | 'Cancelled';

export interface SiteVisit {
  id: string;
  leadId: string;
  propertyId: string;
  agentId: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  status: VisitStatus;
  rating?: number; // 1-5
  likedPoints?: string;
  dislikedPoints?: string;
  nextAction?: string;
  notes?: string;
  createdBy?: string;
  offlineSynced: boolean;
}

export interface OfflineSyncItem {
  id: string;
  entity: 'lead' | 'visit' | 'property';
  action: 'create' | 'update';
  label: string;
  timestamp: string;
}

export interface StaffNotification {
  id: string;
  staffId: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: 'Inquiry' | 'Site Visit' | 'Follow-Up' | 'Brochure' | 'Custom';
  body: string;
  isCustom?: boolean;
  ownerStaffId?: string;
}

export type NavTab =
  | 'dashboard'
  | 'leads'
  | 'properties'
  | 'catalog'
  | 'visits'
  | 'notes'
  | 'finance'
  | 'templates'
  | 'wa_notifications'
  | 'staff'
  | 'settings';

export type WhatsAppSessionState =
  | 'disconnected'
  | 'initializing'
  | 'qr'
  | 'authenticated'
  | 'ready'
  | 'error';

export interface WhatsAppSafetyConfig {
  minDelayMs: number;
  maxDelayMs: number;
  maxAutoRepliesPerHour: number;
  maxTotalSendsPerHour: number;
  replyOnlyMode: boolean;
}

export interface WhatsAppSessionInfo {
  staffId: string;
  staffName?: string;
  status: WhatsAppSessionState;
  qrDataUrl?: string | null;
  phoneNumber?: string | null;
  pushName?: string | null;
  lastError?: string | null;
  reconnectAttempts?: number;
  autoRepliesLastHour?: number;
  totalSendsLastHour?: number;
  rateLimitedUntil?: string | null;
  updatedAt: string;
}

export interface WhatsAppMessageItem {
  id: string;
  chatId: string;
  from: string;
  to: string;
  body: string;
  fromMe: boolean;
  timestamp: string;
  autoReplied?: boolean;
  ruleName?: string;
}

export interface WhatsAppConversation {
  id: string; // WhatsApp JID e.g. 919825011223@c.us or api:919825011223
  staffId: string; // owner of the connected WhatsApp session
  assignedStaffId?: string | null; // staff handling chat (Shared API Key mode)
  channel?: 'qr' | 'api';
  name: string;
  phone: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  autoReplied?: boolean;
  isGroup?: boolean;
}

export type AutomationMatchType = 'contains' | 'exact' | 'starts_with';

export interface WhatsAppAutomationRule {
  id: string;
  staffId: string;
  name: string;
  trigger: string;
  matchType: AutomationMatchType;
  replyText: string;
  active: boolean;
  cooldownMinutes: number;
  includeShowcaseLink?: boolean;
  hits: number;
  createdAt: string;
}

export interface WhatsAppNotificationItem {
  id: string;
  staffId: string;
  receivingStaffName?: string;
  type: 'message' | 'automation' | 'connection';
  title: string;
  body: string;
  senderName?: string;
  senderPhone?: string;
  messagePreview?: string;
  ruleName?: string;
  crmLeadId?: string;
  chatId?: string;
  timestamp: string;
  read: boolean;
}

export type BroadcastRecipientStatus =
  | 'pending'
  | 'checking'
  | 'sending'
  | 'sent'
  | 'skipped'
  | 'failed';

export interface BroadcastRecipient {
  id: string;
  name: string;
  phone: string;
  status: BroadcastRecipientStatus;
  error?: string;
  sentAt?: string;
}

export type BroadcastCampaignStatus =
  | 'running'
  | 'paused'
  | 'completed'
  | 'cancelled';

export interface BroadcastCampaign {
  id: string;
  staffId: string;
  staffName: string;
  name: string;
  messageTemplate: string;
  status: BroadcastCampaignStatus;
  minDelaySec: number;
  maxDelaySec: number;
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  recipients: BroadcastRecipient[];
  createdAt: string;
  updatedAt: string;
}

export type WhatsAppCloudKeyMode = 'shared' | 'per_staff';

export interface WhatsAppProviderSettings {
  personalQrEnabled: boolean;
  cloudApiEnabled: boolean;
  cloudKeyMode: WhatsAppCloudKeyMode;
}

export interface WhatsAppCloudCredential {
  staffId: string; // 'shared' when cloudKeyMode === 'shared'
  phoneNumberId: string;
  wabaId: string;
  accessToken: string; // masked on read
  hasAccessToken?: boolean;
  verifyToken: string;
  displayPhone?: string;
  verifiedName?: string;
  status?: 'connected' | 'unverified' | 'error';
  lastError?: string;
}

export interface QuickReplyItem {
  id: string;
  shortcut: string; // without leading slash, e.g. 'price'
  title: string;
  body: string;
  ownerStaffId?: string;
}

export type FlowNodeType = 'greeting' | 'question' | 'showcase' | 'assign_agent';

export interface WhatsAppFlowNode {
  id: string;
  type: FlowNodeType;
  title: string;
  message: string;
  nextHint?: string;
}

export interface WhatsAppFlow {
  id: string;
  staffId: string;
  name: string;
  trigger: string;
  active: boolean;
  nodes: WhatsAppFlowNode[];
  updatedAt: string;
}

export interface WhatsAppAIAgentConfig {
  staffId: string;
  enabled: boolean;
  name: string;
  tone: 'Professional' | 'Friendly' | 'Hinglish';
  usePropertyInventory: boolean;
  autoDraftOnly: boolean;
  provider: 'local_rag' | 'openai' | 'gemini';
  externalApiKey?: string;
  systemPrompt: string;
}
