import { useMemo, useState } from 'react';
import {
  Building2,
  ExternalLink,
  FileText,
  Images,
  Layers,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import type { Property, PropertyStatus } from '../../types/crm';
import { useCRM } from '../../context/CRMContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  isRecurringTransaction,
  usePropertyOptions,
} from '../../services/propertyOptionsStore';
import {
  formatINR,
  formatPricePerSqFt,
  maskPhone,
} from '../../utils/formatters';
import { fillWhatsAppTemplate } from '../../services/whatsappTemplates';
import { PropertyFormModal } from './PropertyFormModal';

interface PropertiesViewProps {
  globalSearch: string;
}

export function PropertiesView({ globalSearch }: PropertiesViewProps) {
  const { properties, templates, addProperty, updateProperty, deleteProperty } = useCRM();
  const {
    currentUser,
    canEditProperties,
    canDeleteProperties,
    canViewOwnerDetails,
    canViewBuilderMargin,
  } = useAuth();
  const { options } = usePropertyOptions();
  const { showToast, celebrateDone } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [txFilter, setTxFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [modalNonce, setModalNonce] = useState(0);

  const allCategories = useMemo(
    () =>
      Array.from(
        new Set([
          ...options.categories,
          ...properties.map((p) => p.category).filter(Boolean),
        ])
      ),
    [options.categories, properties]
  );

  const allTransactions = useMemo(
    () =>
      Array.from(
        new Set([
          ...options.transactionTypes,
          ...properties.map((p) => p.transactionType).filter(Boolean),
        ])
      ),
    [options.transactionTypes, properties]
  );

  const filtered = useMemo(() => {
    return properties.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (txFilter !== 'All' && p.transactionType !== txFilter) return false;
      if (!globalSearch.trim()) return true;
      const q = globalSearch.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.projectName.toLowerCase().includes(q) ||
        p.locality.toLowerCase().includes(q) ||
        p.configuration.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.transactionType.toLowerCase().includes(q)
      );
    });
  }, [properties, categoryFilter, txFilter, globalSearch]);

  const handleOpenAdd = () => {
    setEditingProperty(null);
    setModalNonce((n) => n + 1);
    setModalOpen(true);
  };

  const handleOpenEdit = (prop: Property) => {
    setEditingProperty(prop);
    setModalNonce((n) => n + 1);
    setModalOpen(true);
  };

  const handleSubmitProperty = (
    data: Omit<Property, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    if (editId) {
      updateProperty(editId, data);
      celebrateDone('Property Updated!', data.title);
    } else {
      addProperty(data);
      celebrateDone('Property Listed!', `${data.title} added to inventory`);
    }
  };

  const sharePropertyWhatsApp = (prop: Property) => {
    const brochureTpl = templates.find((t) => t.category === 'Brochure') ?? templates[0];
    const text = brochureTpl
      ? fillWhatsAppTemplate(brochureTpl.body, {
          property: prop,
          agentName: currentUser?.name,
          agentWhatsApp: currentUser?.phone,
        })
      : `${prop.title} (${formatINR(prop.price)})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Property Inventory
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {filtered.length} mandates · Multi-photo galleries &amp; custom categories synced with Showcase
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="?page=catalog"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-royal-200 dark:border-royal-800 bg-royal-50/70 dark:bg-royal-900/20 text-royal-700 dark:text-royal-300 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-royal-100/70 transition"
          >
            <ExternalLink className="h-4 w-4" />
            Showcase Page
          </a>

          {canEditProperties && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="magnetic-btn min-h-[40px] px-4 py-2 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs sm:text-sm font-bold shadow-royal-glow inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Add Property
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Filter Bar (Horizontally Scrollable on Phone) */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold outline-none shrink-0"
        >
          <option value="All">All Categories</option>
          {allCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 overflow-x-auto no-scrollbar max-w-full gap-1">
          {['All', ...allTransactions].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTxFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition shrink-0 ${
                txFilter === t ? 'bg-royal-600 text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Property Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((prop) => {
          const photoCount = prop.photoUrls?.length ?? 0;
          return (
            <div
              key={prop.id}
              className="card-luxury overflow-hidden flex flex-col hover:shadow-luxury-lg hover:-translate-y-0.5 transition-all duration-200"
            >
              <div className="relative h-48 bg-slate-200 dark:bg-slate-800">
                <img
                  src={prop.photoUrls[0]}
                  alt={prop.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-950/75 text-white backdrop-blur-sm">
                    {prop.transactionType}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-royal-600/90 text-white backdrop-blur-sm">
                    {prop.configuration}
                  </span>
                </div>
                <span
                  className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-sm ${
                    prop.status === 'Available'
                      ? 'bg-emerald-500/90 text-white'
                      : prop.status === 'On Hold'
                        ? 'bg-amber-500/90 text-slate-950'
                        : 'bg-gold-500 text-slate-950'
                  }`}
                >
                  {prop.status}
                </span>
                {photoCount > 1 && (
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-950/70 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-sm tabular-nums">
                    <Images className="h-3 w-3" />
                    {photoCount}
                  </span>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white leading-snug">
                    {prop.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-royal-600 shrink-0" />
                    {prop.projectName} • {prop.locality}
                  </p>

                  <div className="mt-3 flex items-baseline justify-between">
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

                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                    <div>
                      <span className="text-slate-400">Super Built-up</span>
                      <p className="font-bold tabular-nums">
                        {prop.superBuiltUpArea.toLocaleString('en-IN')} sq.ft
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Carpet Area</span>
                      <p className="font-bold tabular-nums">
                        {prop.carpetArea.toLocaleString('en-IN')} sq.ft
                      </p>
                    </div>
                  </div>

                  {prop.amenities?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {prop.amenities.slice(0, 3).map((a) => (
                        <span
                          key={a}
                          className="px-2 py-0.5 rounded-md bg-royal-50 dark:bg-royal-900/25 text-royal-700 dark:text-royal-300 text-[10px] font-bold"
                        >
                          {a}
                        </span>
                      ))}
                      {prop.amenities.length > 3 && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold tabular-nums">
                          +{prop.amenities.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  {/* RBAC Owner & Margin Box */}
                  <div className="mt-3 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Owner Contact:</span>
                      <span className="font-semibold inline-flex items-center gap-1 tabular-nums">
                        {!canViewOwnerDetails && <Lock className="h-3 w-3 text-amber-500" />}
                        {canViewOwnerDetails ? prop.ownerPhone : maskPhone(prop.ownerPhone)}
                      </span>
                    </div>
                    {canViewBuilderMargin && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Builder Margin:</span>
                        <span className="font-bold text-gold-600 dark:text-gold-400">
                          {prop.builderPayoutMargin}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {prop.brochureUrl?.trim() && (
                      <a
                        href={prop.brochureUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={prop.brochureUrl.startsWith('data:application/pdf') ? 'brochure.pdf' : undefined}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <FileText className="h-3.5 w-3.5 text-royal-600" />
                        Brochure
                      </a>
                    )}
                    {prop.floorPlanUrl?.trim() && (
                      <a
                        href={prop.floorPlanUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={prop.floorPlanUrl.startsWith('data:application/pdf') ? 'floor-plan.pdf' : undefined}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <Layers className="h-3.5 w-3.5 text-emerald-600" />
                        Plan
                      </a>
                    )}
                    {prop.mapUrl?.trim() && (
                      <a
                        href={prop.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        Map
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => sharePropertyWhatsApp(prop)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      WA
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Property status"
                      value={prop.status}
                      onChange={(e) => {
                        updateProperty(prop.id, { status: e.target.value as PropertyStatus });
                        showToast('Status Updated', 'info', `${prop.title} → ${e.target.value}`);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-semibold"
                    >
                      <option>Available</option>
                      <option>On Hold</option>
                      <option>Sold/Rented</option>
                    </select>
                    {canEditProperties && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(prop)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-royal-600"
                        title="Edit Property & Gallery"
                        aria-label={`Edit ${prop.title}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {canDeleteProperties && (
                      <button
                        type="button"
                        onClick={() => deleteProperty(prop.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete Property (Admin Only)"
                        aria-label={`Delete ${prop.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="card-luxury p-12 text-center text-slate-400">
          <Building2 className="h-10 w-10 mx-auto mb-2 opacity-60" />
          <p className="text-sm font-medium">No properties match your current filters.</p>
        </div>
      )}

      {/* Centered 3-Tab Add / Edit Property Modal (Portal) */}
      <PropertyFormModal
        key={modalNonce}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialProperty={editingProperty}
        onSubmitProperty={handleSubmitProperty}
      />
    </div>
  );
}
