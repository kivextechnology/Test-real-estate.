import { useState } from 'react';
import { Pencil, Plus, Trash2, X, Zap } from 'lucide-react';
import type { QuickReplyItem } from '../../types/crm';
import { useToast } from '../../context/ToastContext';

interface QuickRepliesModalProps {
  items: QuickReplyItem[];
  onSaveItems: (next: QuickReplyItem[]) => void;
  onInsert?: (body: string) => void;
  onClose: () => void;
  initialShortcut?: string;
}

export function QuickRepliesModal({
  items,
  onSaveItems,
  onInsert,
  onClose,
  initialShortcut = '',
}: QuickRepliesModalProps) {
  const { showToast } = useToast();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState(
    initialShortcut.replace(/^\/+/, '').replace(/\s+/g, '-')
  );
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setShortcut('');
    setTitle('');
    setBody('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShortcut = shortcut
      .trim()
      .toLowerCase()
      .replace(/^\/+/, '')
      .replace(/\s+/g, '-');
    if (!cleanShortcut || !body.trim()) return;

    if (editingId) {
      const next = items.map((q) =>
        q.id === editingId
          ? {
              ...q,
              shortcut: cleanShortcut,
              title: title.trim() || `/${cleanShortcut}`,
              body: body.trim(),
            }
          : q
      );
      onSaveItems(next);
      showToast('Quick Reply Updated', 'success', `/${cleanShortcut}`);
    } else {
      const created: QuickReplyItem = {
        id: `qr-${Date.now()}`,
        shortcut: cleanShortcut,
        title: title.trim() || `/${cleanShortcut}`,
        body: body.trim(),
      };
      onSaveItems([created, ...items]);
      showToast('Quick Reply Added', 'success', `Type /${cleanShortcut} in Inbox`);
    }
    resetForm();
  };

  const handleEdit = (item: QuickReplyItem) => {
    setEditingId(item.id);
    setShortcut(item.shortcut);
    setTitle(item.title);
    setBody(item.body);
  };

  const handleDelete = (item: QuickReplyItem) => {
    onSaveItems(items.filter((q) => q.id !== item.id));
    if (editingId === item.id) resetForm();
    showToast('Quick Reply Deleted', 'info', `/${item.shortcut}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Replies"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-luxury-lg overflow-hidden flex flex-col max-h-[85vh] animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gold-50 text-gold-600 flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                Quick Replies (<code>/shortcut</code>)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Add snippets here and type <code>/</code> in chat to insert instantly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Replies"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Add / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3 bg-slate-50/60 dark:bg-slate-800/30"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Shortcut *
              </label>
              <input
                required
                autoFocus
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder="e.g. map"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Label
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Office Map Link"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Message Text *
            </label>
            <textarea
              required
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the message that gets inserted when typing /shortcut..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel edit
              </button>
            )}
            <button
              type="submit"
              className="magnetic-btn min-h-[36px] px-4 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingId ? 'Save Changes' : 'Add Quick Reply'}
            </button>
          </div>
        </form>

        {/* Saved List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {items.length === 0 ? (
            <p className="text-center py-8 text-xs text-slate-400">
              No quick replies yet. Add your first shortcut above.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="px-1.5 py-0.5 rounded bg-royal-50 dark:bg-royal-900/40 text-royal-700 dark:text-royal-300 text-[11px] font-bold">
                      /{item.shortcut}
                    </code>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                    {item.body}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {onInsert && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsert(item.body);
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                    >
                      Insert
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Edit /${item.shortcut}`}
                    onClick={() => handleEdit(item)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete /${item.shortcut}`}
                    onClick={() => handleDelete(item)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
