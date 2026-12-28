import { useEffect, useState } from 'react';
import { Check, MapPin, MessageCircle } from 'lucide-react';

/**
 * Clean, restrained Stageshow product preview:
 * No macOS traffic lights, no overlapping popups, no AI sparkles —
 * just a calm, cropped pipeline view showing Smart Match & WhatsApp confirmation.
 */
export function KivexStageShow() {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setConfirmed((prev) => !prev);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mt-8 rounded-2xl bg-white text-slate-900 border border-slate-200/80 shadow-xl overflow-hidden select-none">
      {/* Subtle Top Bar */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>Active Pipeline</span>
        <span className="text-slate-400 tabular-nums">Today</span>
      </div>

      {/* Clean Lead + Match Rows */}
      <div className="divide-y divide-slate-100">
        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">Rajeshbhai Patel</p>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              3BHK • ₹1.25 Cr – ₹1.40 Cr
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-500 shrink-0 ${
              confirmed
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {confirmed ? 'Visit Confirmed' : 'Qualified'}
          </span>
        </div>

        <div className="px-4 py-3.5 bg-slate-50/50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 truncate">
              Emerald Crest 3BHK
            </p>
            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
              <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
              Nikol, Ahmedabad • ₹1.25 Cr
            </p>
          </div>
          <span className="text-xs font-bold text-royal-600 tabular-nums shrink-0">
            96% Match
          </span>
        </div>

        {/* Quiet WhatsApp Action Strip */}
        <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
          <span className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
            {confirmed ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700 font-medium">WhatsApp logged to timeline</span>
              </>
            ) : (
              <span>1-click client update</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold">
            <MessageCircle className="h-3.5 w-3.5" />
            Send via WhatsApp
          </span>
        </div>
      </div>
    </div>
  );
}
