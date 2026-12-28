import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Cloud,
  ExternalLink,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Property, PropertyStatus } from '../../types/crm';
import { usePropertyOptions } from '../../services/propertyOptionsStore';
import {
  deletePropertyPhotoIfR2,
  fetchMediaStatus,
  uploadPropertyDocument,
  uploadPropertyPhoto,
} from '../../services/mediaUpload';
import { formatPricePerSqFt } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { DialogShell } from '../ui/DialogShell';

type ModalTab = 'basics' | 'photos' | 'details';

interface PhotoEntry {
  url: string;
  storage: 'r2' | 'url' | 'local';
}

interface PropertyFormModalProps {
  open: boolean;
  onClose: () => void;
  initialProperty?: Property | null;
  onSubmitProperty: (data: Omit<Property, 'id' | 'createdAt'>, editId?: string) => void;
}

function TogglePill({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
        checked
          ? 'bg-emerald-500 border-emerald-500'
          : 'bg-slate-300 border-slate-300 dark:bg-slate-700 dark:border-slate-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

const DEFAULT_FALLBACK_PHOTO =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80';

export function PropertyFormModal({
  open,
  onClose,
  initialProperty,
  onSubmitProperty,
}: PropertyFormModalProps) {
  const { options, addOption } = usePropertyOptions();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ModalTab>('basics');
  const [r2Ready, setR2Ready] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');

  // Tab 1: Basics
  const [title, setTitle] = useState(initialProperty?.title ?? '');
  const [projectName, setProjectName] = useState(initialProperty?.projectName ?? '');
  const [category, setCategory] = useState(
    initialProperty?.category ?? options.categories[0] ?? 'Residential Apartment'
  );
  const [transactionType, setTransactionType] = useState(
    initialProperty?.transactionType ?? options.transactionTypes[0] ?? 'Sale'
  );
  const [configuration, setConfiguration] = useState(
    initialProperty?.configuration ?? options.configurations[2] ?? '3BHK'
  );
  const [customCatDraft, setCustomCatDraft] = useState('');
  const [customTxDraft, setCustomTxDraft] = useState('');
  const [customCfgDraft, setCustomCfgDraft] = useState('');
  const [price, setPrice] = useState(initialProperty ? String(initialProperty.price) : '15000000');
  const [superBuiltUpArea, setSuperBuiltUpArea] = useState(
    initialProperty ? String(initialProperty.superBuiltUpArea) : '2100'
  );
  const [carpetArea, setCarpetArea] = useState(
    initialProperty ? String(initialProperty.carpetArea) : '1450'
  );
  const [locality, setLocality] = useState(
    initialProperty?.locality ?? 'Sindhu Bhavan Road, Ahmedabad'
  );
  const [status, setStatus] = useState<PropertyStatus>(initialProperty?.status ?? 'Available');

  // Tab 2: Photos (index 0 = Cover Image)
  const [photos, setPhotos] = useState<PhotoEntry[]>(() => {
    const existing = initialProperty?.photoUrls ?? [];
    if (existing.length > 0) {
      return existing.map((url) => ({
        url,
        storage: url.startsWith('data:') ? 'local' : url.includes('.r2.') ? 'r2' : 'url',
      }));
    }
    return [];
  });
  const [urlInput, setUrlInput] = useState('');

  // Tab 3: Optional Docs, Amenities & Owner (ON/OFF per property)
  const [enableAmenities, setEnableAmenities] = useState(
    initialProperty ? (initialProperty.amenities?.length ?? 0) > 0 : true
  );
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(
    initialProperty?.amenities ?? ['Clubhouse', 'EV Charging', 'Garden Facing']
  );
  const [customAmenityDraft, setCustomAmenityDraft] = useState('');

  const [enableBrochure, setEnableBrochure] = useState(
    Boolean(initialProperty?.brochureUrl?.trim())
  );
  const [brochureUrl, setBrochureUrl] = useState(initialProperty?.brochureUrl ?? '');
  const [brochureUploading, setBrochureUploading] = useState(false);

  const [enableFloorPlan, setEnableFloorPlan] = useState(
    Boolean(initialProperty?.floorPlanUrl?.trim())
  );
  const [floorPlanUrl, setFloorPlanUrl] = useState(initialProperty?.floorPlanUrl ?? '');
  const [floorPlanUploading, setFloorPlanUploading] = useState(false);

  const [enableMap, setEnableMap] = useState(Boolean(initialProperty?.mapUrl?.trim()));
  const [mapUrl, setMapUrl] = useState(initialProperty?.mapUrl ?? '');

  const [description, setDescription] = useState(initialProperty?.description ?? '');
  const [ownerName, setOwnerName] = useState(initialProperty?.ownerName ?? '');
  const [ownerPhone, setOwnerPhone] = useState(initialProperty?.ownerPhone ?? '');
  const [builderPayoutMargin, setBuilderPayoutMargin] = useState(
    initialProperty?.builderPayoutMargin ?? '2.5% Direct'
  );

  const propKeyId = initialProperty?.id ?? 'new-listing';

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchMediaStatus().then((st) => {
      if (active) setR2Ready(Boolean(st?.configured));
    });
    return () => {
      active = false;
    };
  }, [open]);

  const handleFilesSelected = async (
    fileList: FileList | null,
    role: 'cover' | 'gallery'
  ) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    try {
      const uploaded: PhotoEntry[] = [];
      for (let i = 0; i < files.length; i++) {
        setUploadProgress(`Uploading ${i + 1}/${files.length}...`);
        const res = await uploadPropertyPhoto(files[i], propKeyId, role, (pct) => {
          setUploadProgress(`Uploading ${i + 1}/${files.length} (${pct}%)`);
        });
        uploaded.push({ url: res.url, storage: res.storage });
      }
      setPhotos((prev) => {
        if (role === 'cover' && uploaded.length > 0) {
          return [uploaded[0], ...uploaded.slice(1), ...prev];
        }
        return [...prev, ...uploaded];
      });
      const r2Count = uploaded.filter((u) => u.storage === 'r2').length;
      showToast(
        r2Count > 0 ? `${r2Count} Uploaded to Cloudflare R2` : `${uploaded.length} Photo(s) Added`,
        'success',
        r2Count === 0 ? 'Saved compressed locally (configure R2 in Settings → Data & Admin).' : undefined
      );
    } catch (err) {
      showToast('Upload Failed', 'error', err instanceof Error ? err.message : 'Check image files');
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
  };

  const handleAddUrls = () => {
    const rawLines = urlInput
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));
    if (rawLines.length === 0) {
      showToast('Paste valid http(s) image URLs', 'warning');
      return;
    }
    setPhotos((prev) => [
      ...prev,
      ...rawLines.map((url) => ({
        url,
        storage: (url.includes('.r2.') ? 'r2' : 'url') as PhotoEntry['storage'],
      })),
    ]);
    setUrlInput('');
    showToast(`${rawLines.length} Image URL(s) Added`, 'success');
  };

  const setAsCover = (index: number) => {
    if (index === 0) return;
    setPhotos((prev) => {
      const target = prev[index];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== index)];
    });
  };

  const movePhoto = (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    setPhotos((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[targetIdx]] = [copy[targetIdx], copy[index]];
      return copy;
    });
  };

  const removePhoto = (index: number) => {
    const removed = photos[index];
    if (removed?.storage === 'r2') {
      void deletePropertyPhotoIfR2(removed.url);
    }
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDocUpload = async (
    fileList: FileList | null,
    role: 'brochure' | 'floorplan'
  ) => {
    const file = fileList?.[0];
    if (!file) return;
    const setBusy = role === 'brochure' ? setBrochureUploading : setFloorPlanUploading;
    const setUrl = role === 'brochure' ? setBrochureUrl : setFloorPlanUrl;
    setBusy(true);
    try {
      const res = await uploadPropertyDocument(file, propKeyId, role);
      setUrl(res.url);
      showToast(
        res.storage === 'r2'
          ? `${role === 'brochure' ? 'Brochure' : 'Floor Plan'} uploaded to R2`
          : `${role === 'brochure' ? 'Brochure' : 'Floor Plan'} attached`,
        'success'
      );
    } catch (err) {
      showToast('Upload Failed', 'error', err instanceof Error ? err.message : 'Invalid file');
    } finally {
      setBusy(false);
    }
  };

  const toggleAmenity = (name: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]
    );
  };

  const handleAddCustomAmenity = () => {
    const clean = customAmenityDraft.trim();
    if (!clean) return;
    addOption('amenities', clean);
    setSelectedAmenities((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomAmenityDraft('');
    showToast('Amenity Added', 'success', clean);
  };

  const allAmenityChoices = Array.from(
    new Set([...options.amenities, ...selectedAmenities])
  );

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() || !projectName.trim() || Number(price) <= 0) {
      setTab('basics');
      showToast('Validation Error', 'error', 'Title, Project Name, and valid Price are required.');
      return;
    }

    const finalCategory = category === '__custom__' ? customCatDraft.trim() : category.trim();
    const finalTx = transactionType === '__custom__' ? customTxDraft.trim() : transactionType.trim();
    const finalCfg = configuration === '__custom__' ? customCfgDraft.trim() : configuration.trim();

    if (category === '__custom__' && finalCategory) addOption('categories', finalCategory);
    if (transactionType === '__custom__' && finalTx) addOption('transactionTypes', finalTx);
    if (configuration === '__custom__' && finalCfg) addOption('configurations', finalCfg);

    const photoUrls =
      photos.length > 0 ? photos.map((p) => p.url) : [DEFAULT_FALLBACK_PHOTO];

    onSubmitProperty(
      {
        title: title.trim(),
        projectName: projectName.trim(),
        category: finalCategory || options.categories[0] || 'Residential Apartment',
        transactionType: finalTx || options.transactionTypes[0] || 'Sale',
        price: Number(price),
        carpetArea: Number(carpetArea) || 1000,
        superBuiltUpArea: Number(superBuiltUpArea) || 1400,
        configuration: finalCfg || '3BHK',
        locality: locality.trim(),
        amenities: enableAmenities ? selectedAmenities : [],
        status,
        ownerName: ownerName.trim() || 'Direct Mandate',
        ownerPhone: ownerPhone.trim() || '+91 98250 00000',
        builderPayoutMargin: builderPayoutMargin.trim() || '2.0%',
        photoUrls,
        brochureUrl: enableBrochure ? brochureUrl.trim() : '',
        floorPlanUrl: enableFloorPlan ? floorPlanUrl.trim() : '',
        mapUrl: enableMap ? mapUrl.trim() : '',
        description: description.trim() || 'Curated property listing.',
      },
      initialProperty?.id
    );
    onClose();
  };

  const tabBar = (
    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 gap-1 w-full sm:w-auto overflow-x-auto no-scrollbar">
      {(
        [
          ['basics', '1. Basics & Pricing'],
          ['photos', `2. Photos (${photos.length})`],
          ['details', '3. Docs, Amenities & Owner'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setTab(id)}
          className={`flex-1 sm:flex-initial min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition ${
            tab === id
              ? 'bg-royal-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const footer = (
    <div className="flex items-center justify-between gap-2">
      <div className="text-[11px] font-semibold text-slate-500 hidden sm:flex items-center gap-1.5">
        <Cloud className={`h-3.5 w-3.5 ${r2Ready ? 'text-emerald-500' : 'text-amber-500'}`} />
        {r2Ready ? 'Cloudflare R2 Ready' : 'Local / URL Photo Fallback'}
      </div>
      <div className="flex items-center gap-2 ml-auto">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
        >
          Cancel
        </button>
        {tab !== 'details' && (
          <button
            type="button"
            onClick={() => setTab(tab === 'basics' ? 'photos' : 'details')}
            className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            Next →
          </button>
        )}
        <button
          type="button"
          disabled={uploading}
          onClick={() => handleSubmit()}
          className="magnetic-btn min-h-[40px] px-5 rounded-xl bg-royal-600 hover:bg-royal-700 disabled:opacity-60 text-white text-xs font-bold shadow-royal-glow"
        >
          {initialProperty ? 'Save Changes' : 'Save Property'}
        </button>
      </div>
    </div>
  );

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      title={initialProperty ? 'Edit Property Listing' : 'Add Property Listing'}
      subtitle="Cover + Cloudflare R2 multi-photo gallery, custom categories & pricing"
      icon={<Building2 className="h-5 w-5" />}
      maxWidthClass="max-w-2xl"
      headerExtra={tabBar}
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {tab === 'basics' && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Property Title *
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-medium"
                  placeholder="e.g. Celestial 3BHK Sky Deck"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Project / Society *
                </label>
                <input
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-medium"
                  placeholder="e.g. Aurelia Towers"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold"
                >
                  {Array.from(new Set([...options.categories, initialProperty?.category || ''].filter(Boolean))).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                  <option value="__custom__">+ Add Custom Category...</option>
                </select>
                {category === '__custom__' && (
                  <input
                    value={customCatDraft}
                    onChange={(e) => setCustomCatDraft(e.target.value)}
                    placeholder="New category"
                    className="mt-1.5 w-full min-h-[36px] rounded-lg border border-royal-400 bg-royal-50/40 dark:bg-royal-900/20 px-2.5 text-xs font-semibold"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Transaction</label>
                <select
                  value={transactionType}
                  onChange={(e) => setTransactionType(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold"
                >
                  {Array.from(
                    new Set([...options.transactionTypes, initialProperty?.transactionType || ''].filter(Boolean))
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="__custom__">+ Add Custom Type...</option>
                </select>
                {transactionType === '__custom__' && (
                  <input
                    value={customTxDraft}
                    onChange={(e) => setCustomTxDraft(e.target.value)}
                    placeholder="e.g. Joint Venture"
                    className="mt-1.5 w-full min-h-[36px] rounded-lg border border-royal-400 bg-royal-50/40 dark:bg-royal-900/20 px-2.5 text-xs font-semibold"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Configuration</label>
                <select
                  value={configuration}
                  onChange={(e) => setConfiguration(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-semibold"
                >
                  {Array.from(
                    new Set([...options.configurations, initialProperty?.configuration || ''].filter(Boolean))
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Add Custom Config...</option>
                </select>
                {configuration === '__custom__' && (
                  <input
                    value={customCfgDraft}
                    onChange={(e) => setCustomCfgDraft(e.target.value)}
                    placeholder="e.g. 6BHK Villa"
                    className="mt-1.5 w-full min-h-[36px] rounded-lg border border-royal-400 bg-royal-50/40 dark:bg-royal-900/20 px-2.5 text-xs font-semibold"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Price (₹) *</label>
                <input
                  type="number"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Super Built-up (sq.ft)
                </label>
                <input
                  type="number"
                  value={superBuiltUpArea}
                  onChange={(e) => setSuperBuiltUpArea(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Carpet (sq.ft)
                </label>
                <input
                  type="number"
                  value={carpetArea}
                  onChange={(e) => setCarpetArea(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-semibold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Locality / Area, City
                </label>
                <input
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  placeholder="e.g. Vesu, Surat"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PropertyStatus)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold"
                >
                  <option value="Available">Available</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Sold/Rented">Sold/Rented</option>
                </select>
              </div>
            </div>

            <p className="text-xs font-bold text-royal-600 dark:text-royal-400 tabular-nums">
              Auto Rate Preview: {formatPricePerSqFt(Number(price), Number(superBuiltUpArea))}
            </p>
          </div>
        )}

        {tab === 'photos' && (
          <div className="space-y-4">
            {/* Upload Zones: Cover + Multi-Photo Gallery */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="cursor-pointer p-4 rounded-2xl border-2 border-dashed border-royal-300 dark:border-royal-700 bg-royal-50/40 dark:bg-royal-900/15 hover:border-royal-500 transition flex flex-col items-center justify-center text-center gap-1.5 min-h-[112px]">
                <Upload className="h-6 w-6 text-royal-600" />
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Upload Cover Image
                </span>
                <span className="text-[11px] text-slate-500">
                  {r2Ready ? 'Direct to Cloudflare R2 (WebP)' : 'Auto-compressed image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files, 'cover');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <label className="cursor-pointer p-4 rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 hover:border-emerald-500 transition flex flex-col items-center justify-center text-center gap-1.5 min-h-[112px]">
                <ImagePlus className="h-6 w-6 text-emerald-600" />
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Add Multiple Gallery Photos
                </span>
                <span className="text-[11px] text-slate-500">
                  Select 2, 5, 10+ photos at once
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files, 'gallery');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {uploading && (
              <div className="p-3 rounded-xl bg-royal-50 dark:bg-royal-900/30 border border-royal-200 dark:border-royal-800 flex items-center gap-2 text-xs font-bold text-royal-700 dark:text-royal-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{uploadProgress || 'Compressing & uploading...'}</span>
              </div>
            )}

            {/* Bulk / Single Image URL Input */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
              <label className="block text-[11px] font-bold text-slate-500">
                Or Paste Image URLs / Cloudflare R2 Public Links (1 per line or comma-separated)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://cdn.youragency.com/properties/living.webp"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddUrls}
                  className="min-h-[40px] px-4 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add URLs
                </button>
              </div>
            </div>

            {/* Thumbnail Preview Grid */}
            {photos.length === 0 ? (
              <p className="text-center py-6 text-xs text-slate-400">
                No photos added yet. Upload a Cover Image and gallery photos above (default placeholder used if skipped).
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photos.map((photo, idx) => (
                  <div
                    key={`${photo.url.slice(0, 48)}-${idx}`}
                    className={`group relative rounded-xl overflow-hidden border bg-slate-100 dark:bg-slate-800 ${
                      idx === 0
                        ? 'border-royal-600 ring-2 ring-royal-600/25'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={idx === 0 ? 'Cover image' : `Gallery photo ${idx + 1}`}
                      className="h-28 w-full object-cover"
                    />
                    <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                      {idx === 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-royal-600 text-white text-[9px] font-extrabold uppercase">
                          Cover
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-slate-950/70 text-white text-[9px] font-bold uppercase">
                        {photo.storage === 'r2' ? 'R2' : photo.storage === 'local' ? 'Local' : 'URL'}
                      </span>
                    </div>
                    <div className="p-1.5 flex items-center justify-between gap-1 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePhoto(idx, -1)}
                          aria-label="Move photo left"
                          className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === photos.length - 1}
                          onClick={() => movePhoto(idx, 1)}
                          aria-label="Move photo right"
                          className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {idx !== 0 && (
                          <button
                            type="button"
                            onClick={() => setAsCover(idx)}
                            title="Set as Cover"
                            aria-label="Set as Cover"
                            className="p-1 rounded text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          title="Delete photo"
                          aria-label="Delete photo"
                          className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'details' && (
          <div className="space-y-4">
            {/* Amenities & Highlights (ON / OFF) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sparkles className="h-4 w-4 text-gold-500 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      Amenities &amp; Highlights
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {enableAmenities
                        ? `${selectedAmenities.length} selected`
                        : 'Hidden on inventory & Showcase'}
                    </p>
                  </div>
                </div>
                <TogglePill
                  checked={enableAmenities}
                  onChange={setEnableAmenities}
                  label="Toggle Amenities & Highlights"
                />
              </div>

              {enableAmenities && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-wrap gap-1.5">
                    {allAmenityChoices.map((amenity) => {
                      const active = selectedAmenities.includes(amenity);
                      return (
                        <button
                          key={amenity}
                          type="button"
                          onClick={() => toggleAmenity(amenity)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition ${
                            active
                              ? 'bg-royal-600 border-royal-600 text-white'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-royal-400'
                          }`}
                        >
                          {active && <Check className="h-3 w-3 shrink-0" />}
                          {amenity}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={customAmenityDraft}
                      onChange={(e) => setCustomAmenityDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomAmenity();
                        }
                      }}
                      placeholder="Add custom amenity (e.g. Private Jacuzzi)..."
                      className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
                    />
                    <button
                      type="button"
                      disabled={!customAmenityDraft.trim()}
                      onClick={handleAddCustomAmenity}
                      className="min-h-[36px] px-3 rounded-xl bg-royal-600 hover:bg-royal-700 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Brochure (ON / OFF + PDF/Image Upload or URL) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-4 w-4 text-royal-600 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      Brochure (PDF / Image)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {enableBrochure ? 'Shown on card & Showcase' : 'Optional — currently OFF'}
                    </p>
                  </div>
                </div>
                <TogglePill
                  checked={enableBrochure}
                  onChange={setEnableBrochure}
                  label="Toggle Brochure"
                />
              </div>

              {enableBrochure && (
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={brochureUrl}
                      onChange={(e) => setBrochureUrl(e.target.value)}
                      placeholder="https://... brochure.pdf or upload →"
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono"
                    />
                    <label className="cursor-pointer min-h-[38px] px-3.5 rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0">
                      {brochureUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload PDF/Img
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        disabled={brochureUploading}
                        onChange={(e) => {
                          void handleDocUpload(e.target.files, 'brochure');
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {brochureUrl.trim() && (
                    <div className="flex items-center justify-between text-[11px]">
                      <a
                        href={brochureUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={brochureUrl.startsWith('data:application/pdf') ? 'brochure.pdf' : undefined}
                        className="text-royal-600 font-bold inline-flex items-center gap-1 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" /> Preview Brochure
                      </a>
                      <button
                        type="button"
                        onClick={() => setBrochureUrl('')}
                        className="text-rose-500 font-semibold hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Floor Plan (ON / OFF + PDF/Image Upload or URL) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Layers className="h-4 w-4 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      Floor Plan (PDF / Image)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {enableFloorPlan ? 'Shown on card & Showcase' : 'Optional — currently OFF'}
                    </p>
                  </div>
                </div>
                <TogglePill
                  checked={enableFloorPlan}
                  onChange={setEnableFloorPlan}
                  label="Toggle Floor Plan"
                />
              </div>

              {enableFloorPlan && (
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={floorPlanUrl}
                      onChange={(e) => setFloorPlanUrl(e.target.value)}
                      placeholder="https://... floor-plan.pdf or upload →"
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono"
                    />
                    <label className="cursor-pointer min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0">
                      {floorPlanUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload PDF/Img
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        disabled={floorPlanUploading}
                        onChange={(e) => {
                          void handleDocUpload(e.target.files, 'floorplan');
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {floorPlanUrl.trim() && (
                    <div className="flex items-center justify-between text-[11px]">
                      <a
                        href={floorPlanUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={floorPlanUrl.startsWith('data:application/pdf') ? 'floor-plan.pdf' : undefined}
                        className="text-emerald-600 font-bold inline-flex items-center gap-1 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" /> Preview Floor Plan
                      </a>
                      <button
                        type="button"
                        onClick={() => setFloorPlanUrl('')}
                        className="text-rose-500 font-semibold hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Open Maps / Location Pin (ON / OFF) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="h-4 w-4 text-rose-500 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                      Open Maps (Google Maps Pin)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {enableMap ? 'Shown on card & Showcase' : 'Optional — currently OFF'}
                    </p>
                  </div>
                </div>
                <TogglePill
                  checked={enableMap}
                  onChange={setEnableMap}
                  label="Toggle Open Maps"
                />
              </div>

              {enableMap && (
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={mapUrl}
                      onChange={(e) => setMapUrl(e.target.value)}
                      placeholder="https://maps.google.com/?q=..."
                      className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const q = `${projectName.trim()} ${locality.trim()}`.trim() || locality.trim();
                        if (!q) return;
                        setMapUrl(`https://maps.google.com/?q=${encodeURIComponent(q)}`);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl border border-royal-300 dark:border-royal-700 bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      Auto-fill from Locality
                    </button>
                  </div>
                  {mapUrl.trim() && (
                    <div className="flex items-center justify-between text-[11px]">
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-royal-600 font-bold inline-flex items-center gap-1 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" /> Test Map Link
                      </a>
                      <button
                        type="button"
                        onClick={() => setMapUrl('')}
                        className="text-rose-500 font-semibold hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Highlights, view, possession timeline, parking..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Owner Name</label>
                <input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Owner Phone</label>
                <input
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Payout Margin</label>
                <input
                  value={builderPayoutMargin}
                  onChange={(e) => setBuilderPayoutMargin(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold"
                />
              </div>
            </div>
          </div>
        )}
      </form>
    </DialogShell>
  );
}
