import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Images,
  MapPin,
  Moon,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { Property } from '../../types/crm';
import {
  isRecurringTransaction,
  usePropertyOptions,
} from '../../services/propertyOptionsStore';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import { PropexLogoMark } from '../brand/PropexLogoMark';
import { formatINR, formatPricePerSqFt } from '../../utils/formatters';
import {
  type CatalogFilterState,
  type CustomAreaEntry,
  INITIAL_CATALOG_FILTERS,
  countActiveFilters,
  extractCatalogFacets,
  extractLocationFacets,
  filterAndSortProperties,
  loadCustomAreas,
  saveCustomAreas,
} from './catalogFilters';
import { CatalogFinderModal } from './CatalogFinderModal';
import { CatalogFilterSheet } from './CatalogFilterSheet';
import { CatalogDetailModal } from './CatalogDetailModal';

interface PropertyCatalogPageProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToCRM?: () => void;
  isStandaloneView?: boolean;
  agentPhone?: string;
}

export function PropertyCatalogPage({
  darkMode,
  onToggleDarkMode,
  onBackToCRM,
  isStandaloneView = false,
  agentPhone,
}: PropertyCatalogPageProps) {
  const { agency, properties, staff } = useCRM();
  const { options: propertyOptions } = usePropertyOptions();
  const { showToast } = useToast();

  const agencyName = agency?.name?.trim() || 'Property Showcase';
  const contactPhone =
    agentPhone || staff.find((s) => s.active && s.phone)?.phone || undefined;

  const [filters, setFilters] = useState<CatalogFilterState>(INITIAL_CATALOG_FILTERS);
  const [customAreas, setCustomAreas] = useState<CustomAreaEntry[]>(() => loadCustomAreas());
  const [showFinder, setShowFinder] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);

  useEffect(() => {
    document.title = `${agencyName} — Property Showcase`;
  }, [agencyName]);

  const locationFacets = useMemo(
    () => extractLocationFacets(properties, customAreas),
    [properties, customAreas]
  );
  const catalogFacets = useMemo(
    () => extractCatalogFacets(properties, propertyOptions),
    [properties, propertyOptions]
  );
  const filteredProperties = useMemo(
    () => filterAndSortProperties(properties, filters),
    [properties, filters]
  );
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  const handleAddCustomArea = (entry: CustomAreaEntry) => {
    setCustomAreas((prev) => {
      const exists = prev.some(
        (p) =>
          p.city.toLowerCase() === entry.city.toLowerCase() &&
          (p.area ?? '').toLowerCase() === (entry.area ?? '').toLowerCase()
      );
      if (exists) return prev;
      const next = [...prev, entry];
      saveCustomAreas(next);
      return next;
    });
    showToast('Location Added', 'success', entry.area ? `${entry.area}, ${entry.city}` : entry.city);
  };

  const handleRemoveCustomArea = (entry: CustomAreaEntry) => {
    setCustomAreas((prev) => {
      const next = prev.filter(
        (p) =>
          !(
            p.city.toLowerCase() === entry.city.toLowerCase() &&
            (p.area ?? '').toLowerCase() === (entry.area ?? '').toLowerCase()
          )
      );
      saveCustomAreas(next);
      return next;
    });
  };

  const handleShareLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?page=catalog`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Catalog Link Copied', 'success', shareUrl);
      } else {
        showToast('Share URL', 'info', shareUrl);
      }
    } catch {
      showToast('Share URL', 'info', shareUrl);
    }
  };

  const activeCityAreas =
    filters.city === 'All' ? [] : locationFacets.areasByCity[filters.city] ?? [];

  return (
    <div className="min-h-screen bg-alabaster dark:bg-obsidian text-slate-900 dark:text-slate-100 flex flex-col">
      {/* White-Label Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToCRM && (
              <button
                type="button"
                onClick={onBackToCRM}
                aria-label="Back to CRM"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <PropexLogoMark size="md" />
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate leading-tight">
                {agencyName}
              </h1>
              <p className="text-[11px] font-medium text-gold-600 dark:text-gold-400 truncate leading-tight">
                Property Showcase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFinder(true)}
              className="magnetic-btn min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-royal-glow"
            >
              <Sparkles className="h-3.5 w-3.5 text-gold-300 shrink-0" />
              <span className="hidden xs:inline sm:inline">Find</span>
              <span className="hidden sm:inline">Property</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareLink()}
              aria-label="Copy catalog link"
              title="Copy shareable catalog link"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Share2 className="h-4 w-4" />
            </button>

            {isStandaloneView && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Toggle dark mode"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {darkMode ? <Sun className="h-4 w-4 text-gold-400" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Mobile-first Search & Filter Controls */}
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 pb-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search properties"
                value={filters.query}
                onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                placeholder="Search project, area, BHK, amenities..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 text-sm outline-none focus:border-royal-600 focus:ring-2 focus:ring-royal-600/20"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilterSheet(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 hover:border-royal-500 transition"
            >
              <SlidersHorizontal className="h-4 w-4 text-royal-600" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-royal-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Horizontally Scrollable City Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {['All', ...locationFacets.cities].map((city) => {
              const active = filters.city === city;
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, city, area: 'All' }))}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 border transition shrink-0 ${
                    active
                      ? 'bg-royal-600 border-royal-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <MapPin className="h-3 w-3 shrink-0" />
                  {city === 'All' ? 'All Cities' : city}
                </button>
              );
            })}
          </div>

          {/* Contextual Area Chips when City is picked */}
          {activeCityAreas.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {['All', ...activeCityAreas].map((area) => {
                const active = filters.area === area;
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, area }))}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition shrink-0 ${
                      active
                        ? 'bg-royal-50 border-royal-600 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {area === 'All' ? `All in ${filters.city}` : area}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Transaction & Category strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0">
              {['All', ...catalogFacets.transactionTypes].map((tx) => (
                <button
                  key={tx}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, transactionType: tx }))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition ${
                    filters.transactionType === tx
                      ? 'bg-royal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tx}
                </button>
              ))}
            </div>

            {['All', ...catalogFacets.categories].map((cat) => {
              const active = filters.category === cat;
              const shortLabel =
                cat === 'All'
                  ? 'All Types'
                  : cat === 'Residential Apartment'
                    ? 'Apartment'
                    : cat === 'Commercial Office/Shop'
                      ? 'Commercial'
                      : cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, category: cat }))}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition shrink-0 ${
                    active
                      ? 'border-royal-600 bg-royal-50 text-royal-700 dark:bg-royal-900/30 dark:text-royal-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Listings Grid */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3.5 sm:px-6 py-5 space-y-4">
        {/* Count & Active Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            Showing <span className="text-slate-900 dark:text-white font-bold">{filteredProperties.length}</span>{' '}
            of {properties.length} properties
          </p>

          {(activeFilterCount > 0 || filters.query.trim()) && (
            <button
              type="button"
              onClick={() => setFilters(INITIAL_CATALOG_FILTERS)}
              className="text-xs font-semibold text-royal-600 dark:text-royal-400 inline-flex items-center gap-1 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          )}
        </div>

        {/* Removable pills for non-default detailed filters */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {filters.city !== 'All' && (
              <FilterPill
                label={`City: ${filters.city}`}
                onRemove={() => setFilters((p) => ({ ...p, city: 'All', area: 'All' }))}
              />
            )}
            {filters.area !== 'All' && (
              <FilterPill
                label={`Area: ${filters.area}`}
                onRemove={() => setFilters((p) => ({ ...p, area: 'All' }))}
              />
            )}
            {filters.configuration !== 'All' && (
              <FilterPill
                label={filters.configuration}
                onRemove={() => setFilters((p) => ({ ...p, configuration: 'All' }))}
              />
            )}
            {filters.status !== 'All' && (
              <FilterPill
                label={`Status: ${filters.status}`}
                onRemove={() => setFilters((p) => ({ ...p, status: 'All' }))}
              />
            )}
            {(filters.priceMin !== null || filters.priceMax !== null) && (
              <FilterPill
                label={`Budget: ${filters.priceMin ? formatINR(filters.priceMin) : 'Any'} – ${filters.priceMax ? formatINR(filters.priceMax) : 'Any'}`}
                onRemove={() => setFilters((p) => ({ ...p, priceMin: null, priceMax: null }))}
              />
            )}
            {filters.amenities.map((amenity) => (
              <FilterPill
                key={amenity}
                label={amenity}
                onRemove={() =>
                  setFilters((p) => ({
                    ...p,
                    amenities: p.amenities.filter((a) => a !== amenity),
                  }))
                }
              />
            ))}
          </div>
        )}

        {/* Property Cards */}
        {filteredProperties.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {filteredProperties.map((prop) => (
              <article
                key={prop.id}
                onClick={() => setSelectedProperty(prop)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedProperty(prop);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`View details for ${prop.title}`}
                className="card-luxury overflow-hidden flex flex-col cursor-pointer hover:shadow-luxury-lg hover:-translate-y-0.5 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-royal-600/40"
              >
                <div className="relative h-48 sm:h-52 bg-slate-200 dark:bg-slate-800">
                  {prop.photoUrls[0] ? (
                    <img
                      src={prop.photoUrls[0]}
                      alt={prop.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-slate-400">
                      <Building2 className="h-10 w-10" />
                    </div>
                  )}
                  <div className="absolute top-3 left-3 flex gap-1.5">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-950/75 text-white backdrop-blur-sm">
                      {prop.transactionType}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-royal-600/95 text-white">
                      {prop.configuration}
                    </span>
                  </div>
                  <span
                    className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      prop.status === 'Available'
                        ? 'bg-emerald-500/95 text-white'
                        : prop.status === 'On Hold'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-gold-500 text-slate-950'
                    }`}
                  >
                    {prop.status}
                  </span>
                  {(prop.photoUrls?.length ?? 0) > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-950/70 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-sm tabular-nums">
                      <Images className="h-3 w-3" />
                      {prop.photoUrls.length}
                    </span>
                  )}
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {prop.category}
                    </p>
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white mt-0.5 leading-snug">
                      {prop.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-royal-600 shrink-0" />
                      <span className="truncate">
                        {prop.projectName} • {prop.locality}
                      </span>
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-display text-xl font-extrabold text-royal-600 dark:text-royal-400 tabular-nums">
                        {formatINR(prop.price)}
                        {isRecurringTransaction(prop.transactionType) && (
                          <span className="text-xs font-medium text-slate-400">/mo</span>
                        )}
                      </p>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        {formatPricePerSqFt(prop.price, prop.superBuiltUpArea)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Super Built-up</span>
                        <span className="font-bold tabular-nums">
                          {prop.superBuiltUpArea.toLocaleString('en-IN')} sq.ft
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Carpet Area</span>
                        <span className="font-bold tabular-nums">
                          {prop.carpetArea.toLocaleString('en-IN')} sq.ft
                        </span>
                      </div>
                    </div>

                    {prop.amenities?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {prop.amenities.slice(0, 3).map((amenity) => (
                          <span
                            key={amenity}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            {amenity}
                          </span>
                        ))}
                        {prop.amenities.length > 3 && (
                          <span className="px-2 py-0.5 rounded-md bg-royal-50 dark:bg-royal-900/30 text-[11px] font-semibold text-royal-700 dark:text-royal-300 tabular-nums">
                            +{prop.amenities.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="card-luxury p-10 sm:p-14 text-center space-y-3" role="status">
            <Building2 className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600" />
            <h2 className="font-display font-bold text-base text-slate-800 dark:text-slate-200">
              No matching properties found
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
              Try changing your city/area, relaxing budget limits, or answering the quick property finder questions.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFinder(true)}
                className="min-h-[42px] px-4 rounded-xl bg-royal-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 text-gold-300" />
                Ask Finder Questions
              </button>
              <button
                type="button"
                onClick={() => setFilters(INITIAL_CATALOG_FILTERS)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Reset All Filters
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Guided Q&A Finder Modal */}
      {showFinder && (
        <CatalogFinderModal
          isOpen={showFinder}
          onClose={() => setShowFinder(false)}
          properties={properties}
          filters={filters}
          onApplyFilters={setFilters}
          locationFacets={locationFacets}
          catalogFacets={catalogFacets}
          agencyName={agencyName}
        />
      )}

      {/* All Filters Bottom Sheet / Drawer */}
      {showFilterSheet && (
        <CatalogFilterSheet
          isOpen={showFilterSheet}
          onClose={() => setShowFilterSheet(false)}
          properties={properties}
          filters={filters}
          onApplyFilters={setFilters}
          locationFacets={locationFacets}
          catalogFacets={catalogFacets}
          customAreas={customAreas}
          onAddCustomArea={handleAddCustomArea}
          onRemoveCustomArea={handleRemoveCustomArea}
        />
      )}

      {/* Property Detail Modal */}
      {selectedProperty && (
        <CatalogDetailModal
          key={selectedProperty.id}
          property={selectedProperty}
          onClose={() => setSelectedProperty(null)}
          agencyName={agencyName}
          agentPhone={contactPhone}
        />
      )}
    </div>
  );
}

function FilterPill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-royal-50 dark:bg-royal-900/30 border border-royal-200 dark:border-royal-800 text-[11px] font-semibold text-royal-700 dark:text-royal-300">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="h-4 w-4 rounded-full hover:bg-royal-200/70 dark:hover:bg-royal-800 flex items-center justify-center"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
