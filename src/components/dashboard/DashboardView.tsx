import {
  TrendingUp,
  Users,
  CalendarClock,
  Building2,
  IndianRupee,
  MapPin,
  MessageCircle,
  Phone,
  Award,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { LEAD_STAGES, type NavTab } from '../../types/crm';
import { buildWhatsAppUrl, formatINR, getTodayISO } from '../../utils/formatters';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { leads, properties, visits, staff, loadSampleData } = useCRM();
  const { currentUser, canViewAllLeads } = useAuth();
  const today = getTodayISO();

  const visibleLeads = canViewAllLeads
    ? leads
    : leads.filter((l) => l.assignedStaffId === currentUser?.id || l.assignedStaffId === null);

  if (leads.length === 0 && properties.length === 0) {
    return (
      <div className="card-luxury p-8 sm:p-14 text-center max-w-2xl mx-auto mt-6">
        <div className="h-16 w-16 rounded-2xl bg-royal-50 dark:bg-royal-900/40 border border-royal-200 dark:border-royal-800 flex items-center justify-center mx-auto">
          <Sparkles className="h-8 w-8 text-royal-600 dark:text-royal-400" />
        </div>
        <h2 className="font-display text-2xl font-extrabold mt-5 text-slate-900 dark:text-white">
          Welcome to Kivex Realty CRM
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
          Your agency workspace is currently empty. Pre-populate realistic Ahmedabad, GIFT City &amp;
          Dubai luxury properties, 12 buyer leads, and scheduled site visits in one click.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={loadSampleData}
            className="magnetic-btn px-6 py-3 rounded-xl bg-royal-600 hover:bg-royal-700 text-white font-semibold text-sm shadow-royal-glow inline-flex items-center gap-2"
          >
            <Sparkles className="h-4 w-4 text-gold-300" />
            Load Sample Real Estate Data
          </button>
          <button
            onClick={() => onNavigate('leads')}
            className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Add First Lead Manually
          </button>
        </div>
      </div>
    );
  }

  const activeLeads = visibleLeads.filter(
    (l) => l.stage !== 'Closed Won' && l.stage !== 'Closed Lost'
  );
  const todaysVisits = visits.filter((v) => v.scheduledDate === today && v.status === 'Scheduled');
  const availableProps = properties.filter((p) => p.status === 'Available');
  const pipelineValue = activeLeads.reduce((sum, l) => sum + (l.budgetMax || l.budgetMin), 0);

  const followUpsDue = visibleLeads
    .filter(
      (l) =>
        l.stage !== 'Closed Won' &&
        l.stage !== 'Closed Lost' &&
        l.nextFollowUpDate <= today
    )
    .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate));

  const funnelCounts = LEAD_STAGES.filter((s) => s !== 'Closed Lost').map((stage) => ({
    stage,
    count: visibleLeads.filter((l) => l.stage === stage).length,
  }));
  const maxFunnel = Math.max(1, ...funnelCounts.map((f) => f.count));

  const leaderboard = staff
    .filter((s) => s.active)
    .map((member) => {
      const wonDeals = leads.filter(
        (l) => l.assignedStaffId === member.id && l.stage === 'Closed Won'
      ).length;
      const activeCount = leads.filter(
        (l) =>
          l.assignedStaffId === member.id &&
          l.stage !== 'Closed Won' &&
          l.stage !== 'Closed Lost'
      ).length;
      const visitsDone = visits.filter(
        (v) => v.agentId === member.id && v.status === 'Completed'
      ).length;
      return { member, wonDeals, activeCount, visitsDone };
    })
    .sort((a, b) => b.wonDeals - a.wonDeals || b.visitsDone - a.visitsDone || b.activeCount - a.activeCount);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Executive Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time agency pulse for {currentUser?.name} •{' '}
            <span className="text-royal-600 dark:text-royal-400 font-medium">
              {canViewAllLeads ? 'Agency-Wide View' : 'My Assigned + Pool Leads'}
            </span>
          </p>
        </div>
        <button
          onClick={() => onNavigate('leads')}
          className="magnetic-btn self-start sm:self-auto px-4 py-2.5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-sm font-semibold shadow-royal-glow inline-flex items-center gap-2"
        >
          Open Lead Pipeline
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="card-luxury p-5 hover:shadow-luxury-lg transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active Leads
            </span>
            <span className="h-9 w-9 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 dark:text-royal-400 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="font-display text-3xl font-extrabold mt-3 tabular-nums">
            {activeLeads.length}
          </p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1 inline-flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5" />
            {visibleLeads.filter((l) => l.priority === 'Hot').length} Hot VIP inquiries
          </p>
        </div>

        <div className="card-luxury p-5 hover:shadow-luxury-lg transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Today&apos;s Site Visits
            </span>
            <span className="h-9 w-9 rounded-xl bg-gold-50 dark:bg-gold-900/30 text-gold-600 dark:text-gold-400 flex items-center justify-center">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <p className="font-display text-3xl font-extrabold mt-3 tabular-nums">
            {todaysVisits.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {visits.filter((v) => v.status === 'Completed').length} completed this week
          </p>
        </div>

        <div className="card-luxury p-5 hover:shadow-luxury-lg transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Available Inventory
            </span>
            <span className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <p className="font-display text-3xl font-extrabold mt-3 tabular-nums">
            {availableProps.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {properties.length} total agency mandates
          </p>
        </div>

        <div className="card-luxury p-5 border-gold-300/60 dark:border-gold-700/40 hover:shadow-luxury-lg transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gold-600 dark:text-gold-400">
              Pipeline Deal Value
            </span>
            <span className="h-9 w-9 rounded-xl bg-gold-100 dark:bg-gold-900/40 text-gold-600 dark:text-gold-400 flex items-center justify-center">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="font-display text-3xl font-extrabold mt-3 tabular-nums">
            {formatINR(pipelineValue)}
          </p>
          <p className="text-xs text-gold-600 dark:text-gold-400 font-semibold mt-1">
            {visibleLeads.filter((l) => l.stage === 'Closed Won').length} Closed Won Deals
          </p>
        </div>
      </div>

      {/* Today's Action Agenda Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Site Visits */}
        <div className="card-luxury p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold">Upcoming Site Visits</h2>
            <button
              onClick={() => onNavigate('visits')}
              className="text-xs font-semibold text-royal-600 dark:text-royal-400 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-3">
            {visits
              .filter((v) => v.status === 'Scheduled')
              .slice(0, 4)
              .map((visit) => {
                const lead = leads.find((l) => l.id === visit.leadId);
                const prop = properties.find((p) => p.id === visit.propertyId);
                if (!lead || !prop) return null;
                return (
                  <div
                    key={visit.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {lead.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {prop.title} • {prop.locality}
                      </p>
                      <p className="text-xs font-semibold text-royal-600 dark:text-royal-400 mt-1 tabular-nums">
                        {visit.scheduledDate} at {visit.scheduledTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={prop.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 hover:border-royal-500 transition"
                      >
                        <MapPin className="h-3.5 w-3.5 text-royal-600" />
                        Maps
                      </a>
                      <a
                        href={buildWhatsAppUrl(
                          lead.phone,
                          `Hi ${lead.fullName}, looking forward to our site visit at ${prop.title} (${prop.locality}) on ${visit.scheduledDate} at ${visit.scheduledTime}.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Remind
                      </a>
                    </div>
                  </div>
                );
              })}
            {visits.filter((v) => v.status === 'Scheduled').length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">No scheduled site visits.</p>
            )}
          </div>
        </div>

        {/* Overdue / Today's Follow-Ups */}
        <div className="card-luxury p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold">Overdue &amp; Today&apos;s Follow-Ups</h2>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
              {followUpsDue.length} Due
            </span>
          </div>
          <div className="space-y-3">
            {followUpsDue.slice(0, 4).map((lead) => {
              const isOverdue = lead.nextFollowUpDate < today;
              return (
                <div
                  key={lead.id}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {lead.fullName}
                      </p>
                      {isOverdue && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                          Overdue
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {lead.stage} • Budget {formatINR(lead.budgetMax)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`tel:${lead.phone}`}
                      className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-royal-600 hover:border-royal-500 transition"
                      title="Click to Call"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        lead.phone,
                        `Hi ${lead.fullName}, following up regarding your ${lead.bhkRequirement} requirement in ${lead.preferredLocations.join(', ')}.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
                      title="WhatsApp Follow-Up"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              );
            })}
            {followUpsDue.length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">All follow-ups are up to date!</p>
            )}
          </div>
        </div>
      </div>

      {/* Funnel Chart & Agent Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 card-luxury p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold mb-4">Lead Conversion Funnel</h2>
          <div className="space-y-3">
            {funnelCounts.map((item) => {
              const pct = Math.round((item.count / maxFunnel) * 100);
              const isWon = item.stage === 'Closed Won';
              return (
                <div key={item.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-700 dark:text-slate-200">{item.stage}</span>
                    <span className="tabular-nums text-slate-500">{item.count} leads</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isWon
                          ? 'bg-gradient-to-r from-gold-500 to-gold-400'
                          : 'bg-gradient-to-r from-royal-600 to-royal-400'
                      }`}
                      style={{ width: `${Math.max(pct, item.count > 0 ? 8 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 card-luxury p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold">Agent Leaderboard</h2>
            <Award className="h-5 w-5 text-gold-500" />
          </div>
          <div className="space-y-3">
            {leaderboard.map(({ member, wonDeals, activeCount, visitsDone }, idx) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-gold-500 text-slate-950'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{member.name}</p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {activeCount} leads • {visitsDone} visits done
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-extrabold text-gold-600 dark:text-gold-400 tabular-nums">
                    {wonDeals} Won
                  </p>
                  <p className="text-[10px] text-slate-400 tabular-nums">Target {member.targetDeals}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
