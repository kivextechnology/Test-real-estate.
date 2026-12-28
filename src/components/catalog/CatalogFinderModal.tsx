import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { Property, PropertyStatus } from '../../types/crm';
import { isRecurringTransaction } from '../../services/propertyOptionsStore';
import {
  type CatalogFacets,
  type CatalogFilterState,
  INITIAL_CATALOG_FILTERS,
  LEASE_BUDGET_PRESETS,
  type LocationFacets,
  PROPERTY_STATUSES,
  SALE_BUDGET_PRESETS,
  filterAndSortProperties,
} from './catalogFilters';

interface CatalogFinderModalProps {
  isOpen: boolean;
  onClose: () => void;
  properties: Property[];
  filters: CatalogFilterState;
  onApplyFilters: (next: CatalogFilterState) => void;
  locationFacets: LocationFacets;
  catalogFacets: CatalogFacets;
  agencyName: string;
}

export function CatalogFinderModal({
  isOpen,
  onClose,
  properties,
  filters,
  onApplyFilters,
  locationFacets,
  catalogFacets,
  agencyName,
}: CatalogFinderModalProps) {
  const [draft, setDraft] = useState<CatalogFilterState>(filters);
  const [detailedMode, setDetailedMode] = useState(false);
  const [step, setStep] = useState(0);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => closeBtnRef.current?.focus(), 0);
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

  const totalSteps = detailedMode ? 6 : 4;
  const matchedCount = useMemo(
    () => filterAndSortProperties(properties, draft).length,
    [properties, draft]
  );

  const cityAreas = useMemo(() => {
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

  const handleFinish = () => {
    onApplyFilters(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Property Finder Questions"
    >
      <div
        className="w-full sm:max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-luxury-lg max-h-[90vh] flex flex-col overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-lg bg-royal-50 text-royal-600 flex items-center justify-center shrink-0">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                {agencyName} Property Finder
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Answer a few quick questions to narrow down matching listings.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close finder"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode toggle + progress */}
        <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => {
                setDetailedMode(false);
                if (step > 3) setStep(3);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                !detailedMode ? 'bg-royal-600 text-white' : 'text-slate-500'
              }`}
            >
              Quick (4 Steps)
            </button>
            <button
              type="button"
              onClick={() => setDetailedMode(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                detailedMode ? 'bg-royal-600 text-white' : 'text-slate-500'
              }`}
            >
              Detailed (6 Steps)
            </button>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            Step {step + 1} / {totalSteps}
          </span>
        </div>

        <div className="h-1 bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-royal-600 transition-all duration-300"
            style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
          />
        </div>

        {/* Step body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Are you looking to buy or lease?
              </h3>
              <p className="text-xs text-slate-500">
                Choose transaction type to see relevant properties and budget ranges.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {['All', ...catalogFacets.transactionTypes].map((tx) => {
                  const active = draft.transactionType === tx;
                  return (
                    <button
                      key={tx}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          transactionType: tx,
                          priceMin: null,
                          priceMax: null,
                        }))
                      }
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-left transition inline-flex items-center gap-2 ${
                        active
                          ? 'border-royal-600 bg-royal-50 text-royal-700 dark:bg-royal-900/20 dark:text-royal-300 font-bold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {tx === 'All' ? 'Any Type' : tx}
                      </span>
                      {active && <Check className="h-4 w-4 text-royal-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Which city and area do you prefer?
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a city like Ahmedabad, Surat, or Gandhinagar, then optionally narrow down an area.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  City
                </label>
                <div className="flex flex-wrap gap-2">
                  {['All', ...locationFacets.cities].map((city) => {
                    const active = draft.city === city;
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, city, area: 'All' }))
                        }
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                          active
                            ? 'bg-royal-600 border-royal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {city === 'All' ? 'All Cities' : city}
                      </button>
                    );
                  })}
                </div>
              </div>

              {cityAreas.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-2">
                    Specific Area / Locality (Optional)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['All', ...cityAreas].map((area) => {
                      const active = draft.area === area;
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, area }))}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                            active
                              ? 'bg-royal-50 border-royal-600 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {area === 'All' ? 'Any Area' : area}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                What type of property are you looking for?
              </h3>
              <p className="text-xs text-slate-500">
                Matches the exact categories used in your property inventory.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {['All', ...catalogFacets.categories].map((cat) => {
                    const active = draft.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, category: cat }))}
                        className={`min-h-[52px] px-4 py-3 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                          active
                            ? 'border-royal-600 bg-royal-50 text-royal-700 dark:bg-royal-900/20 dark:text-royal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className="text-sm font-semibold inline-flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-royal-600 shrink-0" />
                          {cat === 'All' ? 'All Categories' : cat}
                        </span>
                        {active && <Check className="h-4 w-4 text-royal-600 shrink-0" />}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Preferred configuration &amp; budget?
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select BHK/furnishing and a comfortable INR budget bracket.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  Configuration
                </label>
                <div className="flex flex-wrap gap-2">
                  {['All', ...catalogFacets.configurations].map((cfg) => {
                    const active = draft.configuration === cfg;
                    return (
                      <button
                        key={cfg}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, configuration: cfg }))}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                          active
                            ? 'bg-royal-600 border-royal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cfg === 'All' ? 'Any' : cfg}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  Budget Range (₹)
                </label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {budgetPresets.map((preset) => {
                    const active =
                      draft.priceMin === preset.min && draft.priceMax === preset.max;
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
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition ${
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
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="finder-min-price" className="text-[11px] font-semibold text-slate-500">
                      Min Price (₹)
                    </label>
                    <input
                      id="finder-min-price"
                      type="number"
                      inputMode="numeric"
                      value={draft.priceMin ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          priceMin: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      placeholder="No min"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="finder-max-price" className="text-[11px] font-semibold text-slate-500">
                      Max Price (₹)
                    </label>
                    <input
                      id="finder-max-price"
                      type="number"
                      inputMode="numeric"
                      value={draft.priceMax ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          priceMax: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      placeholder="No max"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {detailedMode && step === 4 && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Preferred area size &amp; availability status?
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Optional size bounds in sq.ft and listing status filter.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="finder-sbu-min" className="text-xs font-semibold text-slate-500">
                    Min Super Built-up (sq.ft)
                  </label>
                  <input
                    id="finder-sbu-min"
                    type="number"
                    inputMode="numeric"
                    value={draft.superAreaMin ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        superAreaMin: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="e.g. 1500"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="finder-carpet-min" className="text-xs font-semibold text-slate-500">
                    Min Carpet Area (sq.ft)
                  </label>
                  <input
                    id="finder-carpet-min"
                    type="number"
                    inputMode="numeric"
                    value={draft.carpetAreaMin ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        carpetAreaMin: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="e.g. 1200"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  Listing Status
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['All', ...PROPERTY_STATUSES] as Array<'All' | PropertyStatus>).map((st) => {
                    const active = draft.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, status: st }))}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                          active
                            ? 'bg-royal-600 border-royal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {st === 'All' ? 'All Statuses' : st}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {detailedMode && step === 5 && (
            <div className="space-y-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Any must-have amenities?
              </h3>
              <p className="text-xs text-slate-500">
                Select one or more amenities to match properties that include them all.
              </p>
              {catalogFacets.amenities.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {catalogFacets.amenities.map((amenity) => {
                    const active = draft.amenities.includes(amenity);
                    return (
                      <button
                        key={amenity}
                        type="button"
                        onClick={() => toggleAmenity(amenity)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                          active
                            ? 'bg-royal-600 border-royal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        {amenity}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No amenities listed in current properties yet.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sticky footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDraft(INITIAL_CATALOG_FILTERS)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < totalSteps - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                className="magnetic-btn min-h-[44px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-royal-glow"
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleFinish}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold tabular-nums transition ${
                step === totalSteps - 1
                  ? 'bg-royal-600 hover:bg-royal-700 text-white shadow-royal-glow'
                  : 'bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300 border border-royal-200 dark:border-royal-800'
              }`}
            >
              Show {matchedCount} {matchedCount === 1 ? 'Match' : 'Matches'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
