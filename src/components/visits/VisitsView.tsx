import React, { useMemo, useState } from 'react';
import {
  Calendar,
  List,
  Plus,
  Star,
  MapPin,
  CheckCircle2,
  Clock,
  WifiOff,
  X,
  Trash2,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { SiteVisit } from '../../types/crm';
import { buildWhatsAppUrl, getTodayISO } from '../../utils/formatters';

export function VisitsView() {
  const { visits, leads, properties, staff, addSiteVisit, completeSiteVisit, deleteSiteVisit, isOnline } = useCRM();
  const { currentUser, canDeleteProperties } = useAuth();
  const { showToast, celebrateDone } = useToast();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [checkInVisit, setCheckInVisit] = useState<SiteVisit | null>(null);

  // Schedule form
  const [leadId, setLeadId] = useState(leads[0]?.id ?? '');
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '');
  const [agentId, setAgentId] = useState(
    staff.find((s) => s.active && s.role === 'field_agent')?.id ?? currentUser?.id ?? staff[0]?.id ?? ''
  );
  const [notifyStaffWa, setNotifyStaffWa] = useState(true);
  const [scheduledDate, setScheduledDate] = useState(getTodayISO());
  const [scheduledTime, setScheduledTime] = useState('16:00');
  const [notes, setNotes] = useState('');

  // Check-in form
  const [rating, setRating] = useState(5);
  const [likedPoints, setLikedPoints] = useState('');
  const [dislikedPoints, setDislikedPoints] = useState('');
  const [nextAction, setNextAction] = useState('');

  const groupedByDate = useMemo(() => {
    const map = new Map<string, SiteVisit[]>();
    for (const v of visits) {
      const arr = map.get(v.scheduledDate) ?? [];
      arr.push(v);
      map.set(v.scheduledDate, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [visits]);

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const targetLead = leadId || leads[0]?.id;
    const targetProp = propertyId || properties[0]?.id;
    const targetAgent = agentId || currentUser?.id || staff[0]?.id || 'staff-agent-1';
    if (!targetLead || !targetProp) {
      showToast('Missing Data', 'error', 'Add at least one lead and one property first.');
      return;
    }
    addSiteVisit({
      leadId: targetLead,
      propertyId: targetProp,
      agentId: targetAgent,
      scheduledDate,
      scheduledTime,
      status: 'Scheduled',
      notes: notes.trim(),
      createdBy: currentUser?.name,
    });

    const assignedMember = staff.find((s) => s.id === targetAgent);
    const leadObj = leads.find((l) => l.id === targetLead);
    const propObj = properties.find((p) => p.id === targetProp);

    if (notifyStaffWa && assignedMember?.phone && assignedMember.id !== currentUser?.id) {
      const msg = [
        `📍 *New Site Visit Assigned — ${assignedMember.name}*`,
        `👤 Client: ${leadObj?.fullName ?? 'Client'} (${leadObj?.phone ?? ''})`,
        `🏢 Property: ${propObj?.title ?? 'Property'} (${propObj?.locality ?? ''})`,
        `🗓️ Date & Time: ${scheduledDate} at ${scheduledTime}`,
        notes.trim() ? `📝 Notes: ${notes.trim()}` : '',
        propObj?.mapUrl ? `🗺️ Map: ${propObj.mapUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      window.open(buildWhatsAppUrl(assignedMember.phone, msg), '_blank', 'noopener,noreferrer');
    }

    setShowScheduleModal(false);
    celebrateDone(
      'Site Visit Scheduled!',
      `Assigned to ${assignedMember?.name ?? 'Staff'} • ${scheduledDate}`
    );
    setNotes('');
  };

  const handleCompleteCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInVisit) return;
    completeSiteVisit(
      checkInVisit.id,
      { rating, likedPoints, dislikedPoints, nextAction },
      currentUser?.name ?? 'Agent'
    );
    setCheckInVisit(null);
    celebrateDone('Visit Check-In Saved!', `${rating}★ client feedback logged`);
    setLikedPoints('');
    setDislikedPoints('');
    setNextAction('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Site Visit Scheduler
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track scheduled walkthroughs &amp; log post-visit feedback even offline
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-royal-600 text-white' : 'text-slate-500'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === 'calendar' ? 'bg-royal-600 text-white' : 'text-slate-500'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              By Date
            </button>
          </div>

          <button
            onClick={() => setShowScheduleModal(true)}
            className="magnetic-btn px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs sm:text-sm font-semibold shadow-royal-glow inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Schedule Visit
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" />
          Basement / Low-Network Mode: Post-visit check-ins are saved locally and auto-sync when online.
        </div>
      )}

      {viewMode === 'list' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visits.map((visit) => {
            const lead = leads.find((l) => l.id === visit.leadId);
            const prop = properties.find((p) => p.id === visit.propertyId);
            const agent = staff.find((s) => s.id === visit.agentId);
            return (
              <div key={visit.id} className="card-luxury p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        visit.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-royal-50 text-royal-700'
                      }`}
                    >
                      {visit.status}
                    </span>
                    {!visit.offlineSynced && (
                      <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        Pending Sync
                      </span>
                    )}
                    <h3 className="font-display font-bold text-base mt-2">
                      {lead?.fullName ?? 'Client'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {prop?.title ?? 'Property'} • {prop?.locality}
                    </p>
                  </div>

                  <div className="text-right text-xs tabular-nums">
                    <p className="font-bold text-royal-600 dark:text-royal-400">
                      {visit.scheduledDate}
                    </p>
                    <p className="text-slate-400 inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {visit.scheduledTime}
                    </p>
                  </div>
                </div>

                {visit.status === 'Completed' ? (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1 text-gold-500">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-3.5 w-3.5 ${
                                i < (visit.rating ?? 0) ? 'fill-gold-500' : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                        {canDeleteProperties && (
                          <button
                            type="button"
                            onClick={() => deleteSiteVisit(visit.id)}
                            className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Delete Site Visit (Admin)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p>
                        <strong>Liked:</strong> {visit.likedPoints || '—'}
                      </p>
                      <p>
                        <strong>Concerns:</strong> {visit.dislikedPoints || '—'}
                      </p>
                      <p>
                        <strong>Next Action:</strong> {visit.nextAction || '—'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs text-slate-400">Advisor: {agent?.name}</span>
                    <div className="flex items-center gap-2">
                      {prop?.mapUrl && (
                        <a
                          href={prop.mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <MapPin className="h-3.5 w-3.5 text-royal-600" />
                          Navigate
                        </a>
                      )}
                      <button
                        onClick={() => setCheckInVisit(visit)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Post-Visit Check-In
                      </button>
                      {canDeleteProperties && (
                        <button
                          type="button"
                          onClick={() => deleteSiteVisit(visit.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete Site Visit (Admin)"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, dayVisits]) => (
            <div key={date} className="card-luxury p-5">
              <h3 className="font-display font-bold text-sm text-royal-600 dark:text-royal-400 mb-3 tabular-nums">
                {date} ({dayVisits.length} visit{dayVisits.length > 1 ? 's' : ''})
              </h3>
              <div className="space-y-2.5">
                {dayVisits.map((v) => {
                  const lead = leads.find((l) => l.id === v.leadId);
                  const prop = properties.find((p) => p.id === v.propertyId);
                  return (
                    <div
                      key={v.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-sm"
                    >
                      <div>
                        <span className="font-bold tabular-nums mr-3 text-royal-600">
                          {v.scheduledTime}
                        </span>
                        <span className="font-semibold">{lead?.fullName}</span>
                        <span className="text-slate-400 text-xs ml-2">→ {prop?.title}</span>
                      </div>
                      <span className="text-xs font-semibold">{v.status}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Schedule Visit Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="card-luxury w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Schedule Site Visit</h3>
              <button onClick={() => setShowScheduleModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSchedule} className="space-y-3.5 text-sm">
              <div>
                <label className="text-xs font-semibold text-slate-500">Select Lead</label>
                <select
                  value={leadId || leads[0]?.id || ''}
                  onChange={(e) => setLeadId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {leads.length === 0 ? (
                    <option value="">No leads available</option>
                  ) : (
                    leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.fullName} ({l.bhkRequirement})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Select Property</label>
                <select
                  value={propertyId || properties[0]?.id || ''}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {properties.length === 0 ? (
                    <option value="">No properties available</option>
                  ) : (
                    properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.locality})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">
                  Assign Staff for Visit *
                </label>
                <select
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-semibold"
                >
                  {staff
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role.replace('_', ' ')})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Date</label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Time</label>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Prep Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyStaffWa}
                  onChange={(e) => setNotifyStaffWa(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600 rounded"
                />
                Notify assigned staff via WhatsApp + App Alert
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="magnetic-btn px-5 py-2 rounded-xl bg-royal-600 text-white text-xs font-semibold"
                >
                  Confirm Visit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Visit Check-In Modal */}
      {checkInVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="card-luxury w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">Post-Visit Check-In</h3>
              <button onClick={() => setCheckInVisit(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCompleteCheckIn} className="space-y-3.5 text-sm">
              <div>
                <label className="text-xs font-semibold text-slate-500">Client Rating</label>
                <div className="flex gap-2 mt-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          n <= rating ? 'fill-gold-500 text-gold-500' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">What Client Liked</label>
                <input
                  value={likedPoints}
                  onChange={(e) => setLikedPoints(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  placeholder="e.g. Balcony view, spacious living area"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Concerns / Dislikes</label>
                <input
                  value={dislikedPoints}
                  onChange={(e) => setDislikedPoints(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  placeholder="e.g. Wants ₹5L discount"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Next Action</label>
                <input
                  value={nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  placeholder="e.g. Call Friday with builder offer"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckInVisit(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  Save Feedback
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
