import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}

interface DoneCelebration {
  title: string;
  subtitle?: string;
}

interface ToastContextValue {
  showToast: (title: string, type?: ToastType, description?: string) => void;
  celebrateDone: (title: string, subtitle?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [doneState, setDoneState] = useState<DoneCelebration | null>(null);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, type: ToastType = 'success', description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, type }]);
      setTimeout(() => dismiss(id), 3800);
    },
    [dismiss]
  );

  const celebrateDone = useCallback((title: string, subtitle?: string) => {
    setDoneState({ title, subtitle });
    setTimeout(() => {
      setDoneState(null);
    }, 1450);
  }, []);

  const iconMap: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />,
    error: <XCircle className="h-5 w-5 text-rose-500 shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-gold-500 shrink-0" />,
    info: <Info className="h-5 w-5 text-royal-600 shrink-0" />,
  };

  return (
    <ToastContext.Provider value={{ showToast, celebrateDone }}>
      {children}

      {/* Trending "Done!" Checkmark Celebration Overlay */}
      {doneState && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 backdrop-blur-[2px] p-4 pointer-events-none"
          role="status"
          aria-live="polite"
        >
          <div className="animate-pop-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl px-8 py-7 flex flex-col items-center text-center max-w-xs w-full">
            <div className="relative h-16 w-16 flex items-center justify-center">
              <span className="animate-ring-burst absolute inset-0 rounded-full bg-emerald-400/35" />
              <div className="h-16 w-16 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <svg
                  className="h-8 w-8 text-white"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path className="animate-check-draw" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mt-4">
              {doneState.title}
            </h3>
            {doneState.subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {doneState.subtitle}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-20 right-4 z-50 flex flex-col gap-2.5 md:bottom-6 md:right-6 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 shadow-luxury-lg transition-all duration-300"
          >
            {iconMap[t.type]}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
              {t.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded-lg"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
