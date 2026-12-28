import { useState } from 'react';
import { Layers, Plus, RotateCcw, Tag, Trash2, X } from 'lucide-react';
import {
  type PropertyOptionsState,
  usePropertyOptions,
} from '../../services/propertyOptionsStore';
import { useToast } from '../../context/ToastContext';

function OptionGroup({
  title,
  hint,
  items,
  placeholder,
  onAdd,
  onRemove,
}: {
  title: string;
  hint: string;
  items: string[];
  placeholder: string;
  onAdd: (val: string) => void;
  onRemove: (val: string) => void;
}) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAdd(clean);
    setDraft('');
  };

  return (
    <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
      <div>
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Tag className="h-3.5 w-3.5 text-royal-600" />
          {title}
        </h3>
        <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold outline-none focus:border-royal-600"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="min-h-[38px] px-3.5 rounded-xl bg-royal-600 hover:bg-royal-700 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <span>{item}</span>
            <button
              type="button"
              onClick={() => onRemove(item)}
              disabled={items.length <= 1}
              aria-label={`Remove ${item}`}
              title={items.length <= 1 ? 'Keep at least 1 option' : `Remove ${item}`}
              className="p-0.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 disabled:opacity-30"
            >
              {items.length <= 1 ? <Trash2 className="h-3 w-3" /> : <X className="h-3 w-3" />}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

export function PropertyOptionsSettingsCard() {
  const { options, saveOptions, addOption, resetOptions } = usePropertyOptions();
  const { showToast } = useToast();

  const handleAdd = (group: keyof PropertyOptionsState, val: string) => {
    addOption(group, val);
    showToast('Option Added', 'success', `${val} synced to Properties & Showcase`);
  };

  const handleRemove = (group: keyof PropertyOptionsState, val: string) => {
    if (options[group].length <= 1) return;
    saveOptions({
      ...options,
      [group]: options[group].filter((x) => x !== val),
    });
    showToast('Option Removed', 'info', val);
  };

  return (
    <div className="card-luxury p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-royal-50 dark:bg-royal-900/40 text-royal-600 flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold">
              Property Categories, Transactions &amp; Configurations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes sync live to <strong>Properties Inventory</strong>, <strong>Add/Edit Property</strong>, and public <strong>Showcase</strong> filters.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            resetOptions();
            showToast('Defaults Restored', 'success');
          }}
          className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 self-start shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>
      </div>

      <div className="space-y-3">
        <OptionGroup
          title="Property Categories"
          hint="e.g. Farmhouse, Industrial Shed, Warehouse, Showroom"
          items={options.categories}
          placeholder="Add category..."
          onAdd={(v) => handleAdd('categories', v)}
          onRemove={(v) => handleRemove('categories', v)}
        />
        <OptionGroup
          title="Transaction Types"
          hint="Types containing 'lease', 'rent', or 'pg' automatically display /mo pricing."
          items={options.transactionTypes}
          placeholder="Add transaction (e.g. Joint Venture)..."
          onAdd={(v) => handleAdd('transactionTypes', v)}
          onRemove={(v) => handleRemove('transactionTypes', v)}
        />
        <OptionGroup
          title="Configuration Types"
          hint="e.g. 5BHK Villa, Half-Floor Office, Corner Plot"
          items={options.configurations}
          placeholder="Add configuration..."
          onAdd={(v) => handleAdd('configurations', v)}
          onRemove={(v) => handleRemove('configurations', v)}
        />
        <OptionGroup
          title="Amenities & Highlights"
          hint="Selectable chip options inside Add / Edit Property and Showcase filters."
          items={options.amenities}
          placeholder="Add amenity (e.g. Helipad, Private Lift)..."
          onAdd={(v) => handleAdd('amenities', v)}
          onRemove={(v) => handleRemove('amenities', v)}
        />
      </div>
    </div>
  );
}
