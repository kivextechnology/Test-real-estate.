import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, Plus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { Property, PropertyStatus } from '../../types/crm';
import { isRecurringTransaction } from '../../services/propertyOptionsStore';
import {
  type CatalogFacets,
  type CatalogFilterState,
  type CatalogSortBy,
  type CustomAreaEntry,
  INITIAL_CATALOG_FILTERS,
  LEASE_BUDGET_PRESETS,
  type LocationFacets,
  PROPERTY_STATUSES,
  SALE_BUDGET_PRESETS,
  filterAndSortProperties,
} from './catalogFilters';

interface CatalogFilterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  properties: Property[];
  filters: CatalogFilterState;
  onApplyFilters: (next: CatalogFilterState) => void;
  locationFacets: LocationFacets;
  catalogFacets: CatalogFacets;
  customAreas: CustomAreaEntry[];
  onAddCustomArea: (entry: CustomAreaEntry) => void;
  onRemoveCustomArea: (entry: CustomAreaEntry) => void;
}

export function CatalogFilterSheet({
  isOpen,
  onClose,
  properties,
  filters,
  onApplyFilters,
  locationFacets,
  catalogFacets,
  customAreas,
  onAddCustomArea,
  onRemoveCustomArea,
}: CatalogFilterSheetProps) {
  const [draft, setDraft] = useState<CatalogFilterState>(filters);
  const [newCity, setNewCity] = useState('');
  const [newArea, setNewArea] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => closeRef.current?.focus(), 0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const matchCount = useMemo(
    () => filterAndSortProperties(properties, draft).length,
    [properties, draft]
  );

  const areaOptions = useMemo(() => {
    if (draft.city === 'All') return locationFacets.allAreas;
    return locationFacets.areasByCity[draft.city] ?? [];
  }, [draft.city, locationFacets]);

  if (!isOpen) return null;

  const budgetPresets = isRecurringTransaction(draft.transactionType)
    ? LEASE_BUDGET_PRESETS
    : SALE_BUDGET_PRESETS;

  const toggleAmenity = (amenity: string) => {
    setDraft((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const handleAddLocation = () => {
    const city = newCity.trim();
    const area = newArea.trim();
    if (!city) return;
    onAddCustomArea({ city, area: area || undefined });
    setDraft((prev) => ({ ...prev, city, area: area || 'All' }));
    setNewCity('');
    setNewArea('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Detailed Property Filters"
    >
      <div
        className="w-full md:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-none border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 shadow-luxury-lg max-h-[90vh] md:max-h-full flex flex-col animate-fade-up md:animate-slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="md:hidden pt-2.5 flex justify-center">
          <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
            <SlidersHorizontal className="h-4 w-4 text-royal-600" />
            All Property Filters
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable filters body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
          {/* Sort */}
          <section className="space-y-2">
            <label htmlFor="filter-sort" className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Sort Results
            </label>
            <select
              id="filter-sort"
              value={draft.sortBy}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, sortBy: e.target.value as CatalogSortBy }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium"
            >
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="area_desc">Largest Area First</option>
            </select>
          </section>

          {/* Transaction Type */}
          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Transaction Type
            </p>
            <div className="flex flex-wrap gap-2">
              {['All', ...catalogFacets.transactionTypes].map((tx) => {
                const active = draft.transactionType === tx;
                return (
                  <button
                    key={tx}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, transactionType: tx }))
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-royal-600 border-royal-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {tx}
                  </button>
                );
              })}
            </div>
          </section>

          {/* City & Area */}
          <section className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              City &amp; Area
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="filter-city" className="text-xs font-semibold text-slate-500">
                  City
                </label>
                <select
                  id="filter-city"
                  value={draft.city}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, city: e.target.value, area: 'All' }))
                  }
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
                >
                  <option value="All">All Cities</option>
                  {locationFacets.cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="filter-area" className="text-xs font-semibold text-slate-500">
                  Area / Locality
                </label>
                <select
                  id="filter-area"
                  value={draft.area}
                  onChange={(e) => setDraft((prev) => ({ ...prev, area: e.target.value }))}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
                >
                  <option value="All">All Areas</option>
                  {areaOptions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Manage custom cities / areas */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2.5">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-royal-600" />
                Manage Cities &amp; Areas
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  placeholder="City (e.g. Surat)"
                  className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  placeholder="Area (e.g. Vesu)"
                  className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleAddLocation}
                disabled={!newCity.trim()}
                className="min-h-[36px] w-full rounded-lg bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300 border border-royal-200 dark:border-royal-800 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Location Option
              </button>

              {customAreas.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {customAreas.map((entry, idx) => (
                    <span
                      key={`${entry.city}-${entry.area ?? ''}-${idx}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                    >
                      <span>{entry.area ? `${entry.area}, ${entry.city}` : entry.city}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomArea(entry)}
                        aria-label={`Remove ${entry.city}`}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Category */}
          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Property Category
            </p>
            <div className="flex flex-wrap gap-2">
              {['All', ...catalogFacets.categories].map((cat) => {
                const active = draft.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, category: cat }))}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-royal-600 border-royal-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Configuration */}
          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Configuration / BHK
            </p>
            <div className="flex flex-wrap gap-2">
              {['All', ...catalogFacets.configurations].map((cfg) => {
                const active = draft.configuration === cfg;
                return (
                  <button
                    key={cfg}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, configuration: cfg }))}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-royal-600 border-royal-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {cfg}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Price Range */}
          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Price / Budget (₹)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {budgetPresets.map((preset) => {
                const active = draft.priceMin === preset.min && draft.priceMax === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        priceMin: preset.min,
                        priceMax: preset.max,
                      }))
                    }
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold tabular-nums transition ${
                      active
                        ? 'bg-royal-50 border-royal-600 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                inputMode="numeric"
                aria-label="Minimum price"
                value={draft.priceMin ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    priceMin: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                placeholder="Min ₹"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs tabular-nums"
              />
              <input
                type="number"
                inputMode="numeric"
                aria-label="Maximum price"
                value={draft.priceMax ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    priceMax: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                placeholder="Max ₹"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </section>

          {/* Areas */}
          <section className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Area Bounds (sq.ft)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="filter-sbu-min" className="text-[11px] font-semibold text-slate-500">
                  Super Built-up Min
                </label>
                <input
                  id="filter-sbu-min"
                  type="number"
                  inputMode="numeric"
                  value={draft.superAreaMin ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      superAreaMin: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Min sq.ft"
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="filter-sbu-max" className="text-[11px] font-semibold text-slate-500">
                  Super Built-up Max
                </label>
                <input
                  id="filter-sbu-max"
                  type="number"
                  inputMode="numeric"
                  value={draft.superAreaMax ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      superAreaMax: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Max sq.ft"
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="filter-carpet-min" className="text-[11px] font-semibold text-slate-500">
                  Carpet Area Min
                </label>
                <input
                  id="filter-carpet-min"
                  type="number"
                  inputMode="numeric"
                  value={draft.carpetAreaMin ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carpetAreaMin: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Min sq.ft"
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="filter-carpet-max" className="text-[11px] font-semibold text-slate-500">
                  Carpet Area Max
                </label>
                <input
                  id="filter-carpet-max"
                  type="number"
                  inputMode="numeric"
                  value={draft.carpetAreaMax ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carpetAreaMax: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Max sq.ft"
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* Status */}
          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Availability Status
            </p>
            <div className="flex flex-wrap gap-2">
              {(['All', ...PROPERTY_STATUSES] as Array<'All' | PropertyStatus>).map((st) => {
                const active = draft.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, status: st }))}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-royal-600 border-royal-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Amenities */}
          {catalogFacets.amenities.length > 0 && (
            <section className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Amenities
              </p>
              <div className="flex flex-wrap gap-2">
                {catalogFacets.amenities.map((amenity) => {
                  const active = draft.amenities.includes(amenity);
                  return (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition ${
                        active
                          ? 'bg-royal-600 border-royal-600 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {active && <Check className="h-3 w-3 shrink-0" />}
                      {amenity}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDraft(INITIAL_CATALOG_FILTERS)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyFilters(draft);
              onClose();
            }}
            className="magnetic-btn flex-1 min-h-[44px] rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-sm font-bold tabular-nums shadow-royal-glow"
          >
            Apply Filters ({matchCount})
          </button>
        </div>
      </div>
    </div>
  );
}
