import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Maximize2,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote as StickyNoteIcon,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteColor, StickyNote } from '../../types/workspace';
import { useToast } from '../../context/ToastContext';

interface NotesViewProps {
  notes: StickyNote[];
  staffId: string;
  staffName: string;
  onSaveNotes: (next: StickyNote[]) => void;
}

const COLOR_STYLES: Record<
  NoteColor,
  {
    label: string;
    card: string;
    tape: string;
    swatch: string;
    accent: string;
    divider: string;
  }
> = {
  amber: {
    label: 'Butter Yellow',
    card: 'bg-[#FFF9DB] border-[#F3E19B] dark:bg-[#241E0F] dark:border-[#4D3F1C]',
    tape: 'bg-[#F5D66B]/75 dark:bg-[#B8962E]/40',
    swatch: 'bg-[#F5D66B]',
    accent: 'text-amber-800 dark:text-amber-300',
    divider: 'border-[#EEDF9C] dark:border-[#3D3318]',
  },
  sky: {
    label: 'Sky Mist',
    card: 'bg-[#EDF7FF] border-[#C6E3FA] dark:bg-[#101F2E] dark:border-[#24425E]',
    tape: 'bg-[#9ED0FA]/75 dark:bg-[#3A7BB8]/40',
    swatch: 'bg-[#8AC6F7]',
    accent: 'text-sky-800 dark:text-sky-300',
    divider: 'border-[#CEE5F7] dark:border-[#1E364D]',
  },
  emerald: {
    label: 'Sage Mint',
    card: 'bg-[#ECFAF3] border-[#BDE8D3] dark:bg-[#0F241B] dark:border-[#214D39]',
    tape: 'bg-[#92DEC0]/75 dark:bg-[#2E8C66]/40',
    swatch: 'bg-[#7ED6B2]',
    accent: 'text-emerald-800 dark:text-emerald-300',
    divider: 'border-[#C5E9D7] dark:border-[#1C3F30]',
  },
  rose: {
    label: 'Blush Rose',
    card: 'bg-[#FFF0F3] border-[#F9CBD5] dark:bg-[#28121A] dark:border-[#592639]',
    tape: 'bg-[#F7AEBE]/75 dark:bg-[#B84B6D]/40',
    swatch: 'bg-[#F5A3B5]',
    accent: 'text-rose-800 dark:text-rose-300',
    divider: 'border-[#F7CFD8] dark:border-[#461F2D]',
  },
  slate: {
    label: 'Crisp Paper',
    card: 'bg-white border-slate-200/95 dark:bg-[#15131E] dark:border-[#2C2840]',
    tape: 'bg-violet-300/70 dark:bg-violet-600/40',
    swatch: 'bg-violet-300',
    accent: 'text-slate-700 dark:text-violet-300',
    divider: 'border-slate-200/70 dark:border-[#262335]',
  },
};

type NoteFilter = 'all' | 'pinned' | 'reminders' | 'done';

/** Endless auto-growing textarea: grows cleanly to full content height, zero inner scrolling */
function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  className = '',
  minHeight = 96,
  autoFocus = false,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: number;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  }, [value, minHeight]);

  return (
    <textarea
      ref={ref}
      autoFocus={autoFocus}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{ minHeight }}
      className={`w-full overflow-hidden resize-none outline-none ${className}`}
    />
  );
}

function formatReminder(iso: string | undefined, nowTs: number): { text: string; isDue: boolean } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const isDue = d.getTime() <= nowTs;
  const datePart = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return { text: `${datePart} · ${timePart}`, isDue };
}

export function NotesView({ notes, staffId, staffName, onSaveNotes }: NotesViewProps) {
  const { showToast } = useToast();

  const [filter, setFilter] = useState<NoteFilter>('all');
  const [search, setSearch] = useState('');
  const [nowTs, setNowTs] = useState(() => Date.now());

  // Inline Quick-Compose (endless right on the board!)
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickColor, setQuickColor] = useState<NoteColor>('amber');
  const [quickDate, setQuickDate] = useState('');
  const [quickTime, setQuickTime] = useState('');
  const [quickPinned, setQuickPinned] = useState(false);

  // Full Focus Edit Modal (also endless auto-grow, rendered via portal)
  const [editingNote, setEditingNote] = useState<StickyNote | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editColor, setEditColor] = useState<NoteColor>('amber');
  const [editPinned, setEditPinned] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const counts = useMemo(() => {
    let pinnedCount = 0;
    let reminderCount = 0;
    let dueCount = 0;
    let doneCount = 0;
    for (const n of notes) {
      if (n.pinned && !n.completed) pinnedCount++;
      if (n.completed) doneCount++;
      if (n.reminderAt && !n.completed) {
        reminderCount++;
        if (new Date(n.reminderAt).getTime() <= nowTs) dueCount++;
      }
    }
    return { total: notes.length, pinnedCount, reminderCount, dueCount, doneCount };
  }, [notes, nowTs]);

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (filter === 'pinned') return n.pinned && !n.completed;
        if (filter === 'reminders') return Boolean(n.reminderAt) && !n.completed;
        if (filter === 'done') return n.completed;
        return true;
      })
      .filter((n) => {
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, filter, search]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() && !quickBody.trim()) {
      showToast('Write a title or note first', 'warning');
      return;
    }
    const reminderAt = quickDate ? `${quickDate}T${quickTime || '09:00'}` : undefined;
    const nowIso = new Date().toISOString();
    const created: StickyNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      staffId,
      title: quickTitle.trim() || 'Quick Note',
      body: quickBody.trim(),
      color: quickColor,
      pinned: quickPinned,
      completed: false,
      reminderAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveNotes([created, ...notes]);
    setQuickTitle('');
    setQuickBody('');
    setQuickDate('');
    setQuickTime('');
    setQuickPinned(false);
    showToast(reminderAt ? 'Note & Reminder Added' : 'Sticky Note Pinned', 'success', created.title);
  };

  const openEditor = (note: StickyNote) => {
    setEditingNote(note);
    setEditTitle(note.title);
    setEditBody(note.body);
    setEditColor(note.color);
    setEditPinned(note.pinned);
    if (note.reminderAt) {
      const [d, t] = note.reminderAt.split('T');
      setEditDate(d || '');
      setEditTime((t || '').slice(0, 5));
    } else {
      setEditDate('');
      setEditTime('');
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNote) return;
    const reminderAt = editDate ? `${editDate}T${editTime || '09:00'}` : undefined;
    const nowIso = new Date().toISOString();
    const next = notes.map((n) =>
      n.id === editingNote.id
        ? {
            ...n,
            title: editTitle.trim() || 'Untitled Note',
            body: editBody,
            color: editColor,
            pinned: editPinned,
            reminderAt,
            notifiedAt: n.reminderAt !== reminderAt ? undefined : n.notifiedAt,
            updatedAt: nowIso,
          }
        : n
    );
    onSaveNotes(next);
    setEditingNote(null);
    showToast('Note Saved', 'success');
  };

  const updateInlineBody = (id: string, nextBody: string) => {
    onSaveNotes(
      notes.map((n) =>
        n.id === id ? { ...n, body: nextBody, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const togglePin = (id: string) => {
    onSaveNotes(
      notes.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const toggleDone = (id: string) => {
    onSaveNotes(
      notes.map((n) =>
        n.id === id ? { ...n, completed: !n.completed, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const copyNote = (note: StickyNote) => {
    void navigator.clipboard?.writeText(`${note.title}\n\n${note.body}`);
    showToast('Copied Note', 'success');
  };

  const deleteNote = (note: StickyNote) => {
    onSaveNotes(notes.filter((n) => n.id !== note.id));
    showToast('Note Deleted', 'info', note.title);
  };

  const quickStyle = COLOR_STYLES[quickColor];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-100/90 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0 shadow-sm">
            <StickyNoteIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl font-extrabold tracking-tight leading-tight">
                Sticky Notes Board
              </h1>
              {counts.dueCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums">
                  <Bell className="h-3 w-3" />
                  {counts.dueCount} due
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Endless auto-expanding notes &amp; reminders for <strong>{staffName}</strong> — write as much as you want with zero inner scrollbars
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search notes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs font-medium outline-none focus:border-royal-600"
          />
        </div>
      </div>

      {/* Tactile Endless Quick-Compose Sticky Note */}
      <form
        onSubmit={handleQuickAdd}
        className={`relative rounded-2xl border shadow-luxury p-5 pt-6 space-y-3 transition-colors duration-200 ${quickStyle.card}`}
      >
        {/* Decorative top tape strip */}
        <div
          aria-hidden="true"
          className={`absolute -top-2 left-8 h-4 w-24 rounded-sm shadow-sm ${quickStyle.tape}`}
        />

        <input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Sticky note title..."
          className="w-full bg-transparent text-base font-display font-extrabold text-slate-900 dark:text-white placeholder:text-slate-400/90 outline-none"
        />

        <AutoGrowTextarea
          value={quickBody}
          onChange={setQuickBody}
          minHeight={80}
          placeholder="Start typing endlessly — this note expands automatically with every line, no scroll needed..."
          className="bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-500/80 dark:placeholder:text-slate-400/70"
        />

        <div
          className={`pt-3 border-t flex flex-wrap items-center justify-between gap-3 ${quickStyle.divider}`}
        >
          {/* Left: Colors + Reminder Date/Time */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={COLOR_STYLES[c].label}
                  onClick={() => setQuickColor(c)}
                  className={`h-6 w-6 rounded-full ${COLOR_STYLES[c].swatch} border-2 transition flex items-center justify-center ${
                    quickColor === c
                      ? 'border-slate-900 dark:border-white scale-110 shadow-sm'
                      : 'border-white/90 dark:border-slate-700'
                  }`}
                >
                  {quickColor === c && <Check className="h-3 w-3 text-slate-900" />}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="date"
                aria-label="Reminder date"
                value={quickDate}
                onChange={(e) => setQuickDate(e.target.value)}
                className="h-8 rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-slate-900/60 px-2 text-xs font-semibold tabular-nums"
              />
              <input
                type="time"
                aria-label="Reminder time"
                value={quickTime}
                onChange={(e) => setQuickTime(e.target.value)}
                className="h-8 rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-slate-900/60 px-2 text-xs font-semibold tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => setQuickPinned((v) => !v)}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition ${
                quickPinned
                  ? 'bg-royal-600 text-white border-royal-600'
                  : 'bg-white/70 dark:bg-slate-900/60 border-black/10 dark:border-white/15 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Pin className="h-3 w-3" />
              {quickPinned ? 'Pinned' : 'Pin'}
            </button>
          </div>

          <button
            type="submit"
            className="magnetic-btn min-h-[38px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-royal-glow"
          >
            <Plus className="h-4 w-4" />
            Add Sticky Note
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="inline-flex flex-wrap rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-1 gap-1 shadow-sm">
        {(
          [
            ['all', 'All Notes', counts.total],
            ['pinned', 'Pinned', counts.pinnedCount],
            ['reminders', 'Reminders', counts.reminderCount],
            ['done', 'Completed', counts.doneCount],
          ] as const
        ).map(([id, label, count]) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[34px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                active
                  ? 'bg-royal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums leading-none ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Endless Masonry Sticky Notes Board */}
      {visibleNotes.length === 0 ? (
        <div role="status" className="card-luxury p-12 text-center space-y-2">
          <div className="h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/30 text-amber-500 flex items-center justify-center mx-auto">
            <StickyNoteIcon className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Your sticky note board is clear
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Type directly into the yellow note pad above — it grows endlessly as you write and alerts you at your reminder date &amp; time.
          </p>
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
          {visibleNotes.map((note) => {
            const style = COLOR_STYLES[note.color] ?? COLOR_STYLES.amber;
            const reminder = formatReminder(note.reminderAt, nowTs);
            return (
              <article
                key={note.id}
                className={`relative break-inside-avoid rounded-2xl border p-5 pt-6 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.10)] hover:shadow-[0_14px_30px_-8px_rgba(15,23,42,0.16)] transition-all duration-200 ${style.card} ${
                  note.completed ? 'opacity-65' : ''
                }`}
              >
                {/* Decorative top tape accent */}
                <div
                  aria-hidden="true"
                  className={`absolute -top-2 left-1/2 -translate-x-1/2 h-3.5 w-16 rounded-sm shadow-sm ${style.tape}`}
                />

                {/* Title Row */}
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <h3
                    className={`font-display font-extrabold text-[15px] text-slate-900 dark:text-white leading-snug break-words ${
                      note.completed ? 'line-through' : ''
                    }`}
                  >
                    {note.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => togglePin(note.id)}
                    aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                    title={note.pinned ? 'Unpin' : 'Pin to top'}
                    className={`p-1.5 rounded-lg transition shrink-0 ${
                      note.pinned
                        ? 'text-royal-600 bg-white/80 dark:bg-slate-800/80 shadow-sm'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                    }`}
                  >
                    {note.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Endless Auto-Growing Inline Editable Note Body (NO scrollbar, NO clamping!) */}
                <AutoGrowTextarea
                  value={note.body}
                  onChange={(val) => updateInlineBody(note.id, val)}
                  minHeight={44}
                  placeholder="Write details..."
                  className={`bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 ${
                    note.completed ? 'line-through' : ''
                  }`}
                />

                {/* Footer: Reminder & Crisp Actions */}
                <div className={`mt-3 pt-3 border-t space-y-2.5 ${style.divider}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {reminder ? (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums ${
                          note.completed
                            ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500'
                            : reminder.isDue
                              ? 'bg-rose-500 text-white shadow-sm'
                              : 'bg-white/85 dark:bg-slate-900/70 ' + style.accent
                        }`}
                      >
                        {note.completed ? (
                          <BellOff className="h-3 w-3 shrink-0" />
                        ) : reminder.isDue ? (
                          <Bell className="h-3 w-3 shrink-0" />
                        ) : (
                          <Clock className="h-3 w-3 shrink-0" />
                        )}
                        {reminder.isDue && !note.completed ? 'Due · ' : ''}
                        {reminder.text}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500/80 tabular-nums">
                        {new Date(note.updatedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => toggleDone(note.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                        note.completed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white/80 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 hover:text-emerald-600'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {note.completed ? 'Done' : 'Complete'}
                    </button>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => copyNote(note)}
                        aria-label={`Copy ${note.title}`}
                        title="Copy text"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-white/75 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor(note)}
                        aria-label={`Expand ${note.title}`}
                        title="Edit details & reminder"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-white/75 dark:hover:bg-slate-800"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNote(note)}
                        aria-label={`Delete ${note.title}`}
                        title="Delete note"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100/80 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Height Focus Edit Modal (Portal to document.body — zero trapped scroll!) */}
      {editingNote &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Sticky Note"
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm overflow-y-auto p-4 sm:p-8 flex items-start justify-center"
            onClick={() => setEditingNote(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingNote(null);
            }}
          >
            <form
              onSubmit={handleSaveEdit}
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full max-w-2xl rounded-2xl border shadow-luxury-lg p-6 my-auto space-y-4 animate-pop-in ${
                COLOR_STYLES[editColor].card
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <input
                  autoFocus
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Note title..."
                  className="flex-1 bg-transparent font-display text-xl font-extrabold text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setEditingNote(null)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <AutoGrowTextarea
                value={editBody}
                onChange={setEditBody}
                minHeight={180}
                placeholder="Write endlessly — this dialog grows with your note..."
                className="bg-transparent text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-100"
              />

              <div className={`pt-4 border-t space-y-3 ${COLOR_STYLES[editColor].divider}`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Reminder Date
                    </label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/15 bg-white/85 dark:bg-slate-900/70 px-3 text-xs font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Reminder Time
                    </label>
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/15 bg-white/85 dark:bg-slate-900/70 px-3 text-xs font-semibold tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={COLOR_STYLES[c].label}
                        onClick={() => setEditColor(c)}
                        className={`h-7 w-7 rounded-full ${COLOR_STYLES[c].swatch} border-2 flex items-center justify-center ${
                          editColor === c
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-white dark:border-slate-700'
                        }`}
                      >
                        {editColor === c && <Check className="h-3.5 w-3.5 text-slate-900" />}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditPinned((v) => !v)}
                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
                        editPinned
                          ? 'bg-royal-600 border-royal-600 text-white'
                          : 'bg-white/80 dark:bg-slate-900/70 border-black/10 dark:border-white/15'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {editPinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="submit"
                      className="magnetic-btn min-h-[38px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
