import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Layers,
  MapPin,
  MessageCircle,
  X,
} from 'lucide-react';
import type { Property } from '../../types/crm';
import { isRecurringTransaction } from '../../services/propertyOptionsStore';
import {
  buildWhatsAppUrl,
  formatINR,
  formatPricePerSqFt,
} from '../../utils/formatters';

interface CatalogDetailModalProps {
  property: Property | null;
  onClose: () => void;
  agencyName: string;
  agentPhone?: string;
}

export function CatalogDetailModal({
  property,
  onClose,
  agencyName,
  agentPhone,
}: CatalogDetailModalProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (property) {
      setTimeout(() => closeRef.current?.focus(), 0);
    }
  }, [property]);

  useEffect(() => {
    if (!property) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [property, onClose]);

  if (!property) return null;

  const photos = property.photoUrls?.length ? property.photoUrls : [];
  const activePhoto = photos[photoIdx] ?? photos[0];

  const inquiryMessage = [
    `Hi ${agencyName}, I am interested in:`,
    `*${property.title}*`,
    `Project: ${property.projectName}`,
    `Location: ${property.locality}`,
    `Price: ${formatINR(property.price)} (${property.transactionType})`,
    `Config: ${property.configuration} • ${property.superBuiltUpArea.toLocaleString('en-IN')} sq.ft`,
    '',
    'Please share availability and site visit timings.',
  ].join('\n');

  const whatsappHref = agentPhone
    ? buildWhatsAppUrl(agentPhone, inquiryMessage)
    : `https://wa.me/?text=${encodeURIComponent(inquiryMessage)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={property.title}
    >
      <div
        className="w-full sm:max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-luxury-lg max-h-[92vh] flex flex-col overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Photo Header */}
        <div className="relative h-60 sm:h-72 bg-slate-200 dark:bg-slate-800 shrink-0">
          {activePhoto && (
            <img
              src={activePhoto}
              alt={property.title}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between bg-gradient-to-b from-slate-950/60 to-transparent">
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-950/75 text-white backdrop-blur-sm">
                {property.transactionType}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-royal-600 text-white">
                {property.configuration}
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  property.status === 'Available'
                    ? 'bg-emerald-500 text-white'
                    : property.status === 'On Hold'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-gold-500 text-slate-950'
                }`}
              >
                {property.status}
              </span>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close property details"
              className="min-h-[40px] min-w-[40px] rounded-full bg-slate-950/65 text-white flex items-center justify-center hover:bg-slate-950/85"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {photos.length > 1 && (
            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                className="min-h-[38px] min-w-[38px] rounded-full bg-slate-950/65 text-white flex items-center justify-center hover:bg-slate-950/85"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="px-2.5 py-1 rounded-full bg-slate-950/65 text-white text-[11px] font-semibold tabular-nums">
                {photoIdx + 1} / {photos.length}
              </span>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                className="min-h-[38px] min-w-[38px] rounded-full bg-slate-950/65 text-white flex items-center justify-center hover:bg-slate-950/85"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Details Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {photos.map((url, idx) => (
                <button
                  key={`${url.slice(0, 32)}-${idx}`}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`relative h-14 w-20 rounded-lg overflow-hidden shrink-0 border-2 transition ${
                    idx === photoIdx
                      ? 'border-royal-600 ring-1 ring-royal-600/30'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  {idx === 0 && (
                    <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-slate-950/70 text-[8px] font-bold text-white uppercase">
                      Cover
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-600 dark:text-gold-400">
              {property.category}
            </p>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white mt-0.5 leading-tight">
              {property.title}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-royal-600 shrink-0" />
              <span>
                {property.projectName} • {property.locality}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Price ({property.transactionType})
              </p>
              <p className="font-display text-2xl font-extrabold text-royal-600 dark:text-royal-400 tabular-nums">
                {formatINR(property.price)}
                {isRecurringTransaction(property.transactionType) && (
                  <span className="text-xs font-medium text-slate-500">/mo</span>
                )}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Approx. Rate
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                {formatPricePerSqFt(property.price, property.superBuiltUpArea)}
              </p>
            </div>
          </div>

          {/* Core Specs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-slate-400 block">Super Built-up</span>
              <span className="font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {property.superBuiltUpArea.toLocaleString('en-IN')} sq.ft
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-slate-400 block">Carpet Area</span>
              <span className="font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {property.carpetArea.toLocaleString('en-IN')} sq.ft
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 col-span-2 sm:col-span-1">
              <span className="text-slate-400 block">Configuration</span>
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {property.configuration}
              </span>
            </div>
          </div>

          {property.description && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Overview
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {property.description}
              </p>
            </div>
          )}

          {property.amenities?.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Amenities &amp; Highlights
              </h3>
              <div className="flex flex-wrap gap-2">
                {property.amenities.map((a) => (
                  <span
                    key={a}
                    className="px-3 py-1 rounded-lg bg-royal-50 dark:bg-royal-900/25 text-royal-700 dark:text-royal-300 text-xs font-semibold"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Resources (shown strictly when enabled & non-empty) */}
          {(property.floorPlanUrl?.trim() ||
            property.brochureUrl?.trim() ||
            property.mapUrl?.trim()) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {property.floorPlanUrl?.trim() && (
                <a
                  href={property.floorPlanUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={
                    property.floorPlanUrl.startsWith('data:application/pdf')
                      ? 'floor-plan.pdf'
                      : undefined
                  }
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Layers className="h-4 w-4 text-royal-600" />
                  Floor Plan
                </a>
              )}
              {property.brochureUrl?.trim() && (
                <a
                  href={property.brochureUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={
                    property.brochureUrl.startsWith('data:application/pdf')
                      ? 'brochure.pdf'
                      : undefined
                  }
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileText className="h-4 w-4 text-royal-600" />
                  Brochure
                </a>
              )}
              {property.mapUrl?.trim() && (
                <a
                  href={property.mapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="h-4 w-4 text-royal-600" />
                  Open Map
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Close
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="magnetic-btn flex-1 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <MessageCircle className="h-4 w-4" />
            Enquire on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
