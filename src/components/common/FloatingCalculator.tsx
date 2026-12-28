import { useEffect, useState } from 'react';
import { Calculator, Check, Copy, Delete, X } from 'lucide-react';
import { evaluateSafeExpression } from '../../services/workspaceExtrasStore';
import { formatINR } from '../../utils/formatters';

type CalcTab = 'standard' | 're';

export function FloatingCalculator() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CalcTab>('standard');

  // Standard calculator state
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState<string>('0');
  const [history, setHistory] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // RE Calc state
  const [areaValue, setAreaValue] = useState('1500');
  const [areaUnit, setAreaUnit] = useState<'sqft' | 'var'>('sqft');
  const [ratePerUnit, setRatePerUnit] = useState('6500');
  const [dealPrice, setDealPrice] = useState('15000000');
  const [commissionPct, setCommissionPct] = useState('2');
  const [loanAmt, setLoanAmt] = useState('10000000');
  const [loanRate, setLoanRate] = useState('8.75');
  const [loanYears, setLoanYears] = useState('20');

  const handleEval = () => {
    const val = evaluateSafeExpression(expr);
    if (val === null) {
      setResult('Error');
      return;
    }
    const formatted = Number.isInteger(val)
      ? val.toLocaleString('en-IN')
      : String(val);
    setHistory((prev) => [`${expr} = ${formatted}`, ...prev].slice(0, 3));
    setResult(formatted);
    setExpr(String(val));
  };

  const appendToken = (tok: string) => {
    setExpr((prev) => {
      if (tok === '±') {
        if (!prev) return '-';
        return prev.startsWith('-') ? prev.slice(1) : `-${prev}`;
      }
      return `${prev}${tok}`;
    });
  };

  const handleCopy = (val: string) => {
    void navigator.clipboard?.writeText(val.replaceAll(',', ''));
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  // Keyboard support when open on Standard tab
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (tab !== 'standard') return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (/^[0-9.()+\-*/%]$/.test(e.key)) {
        e.preventDefault();
        setExpr((prev) => `${prev}${e.key}`);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        const val = evaluateSafeExpression(expr);
        if (val === null) setResult('Error');
        else {
          const formatted = Number.isInteger(val) ? val.toLocaleString('en-IN') : String(val);
          setHistory((prev) => [`${expr} = ${formatted}`, ...prev].slice(0, 3));
          setResult(formatted);
          setExpr(String(val));
        }
      } else if (e.key === 'Backspace') {
        setExpr((prev) => prev.slice(0, -1));
      } else if (e.key.toLowerCase() === 'c') {
        setExpr('');
        setResult('0');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab, expr]);

  // Derived RE values
  const areaNum = Number(areaValue) || 0;
  const convertedArea = areaUnit === 'sqft' ? areaNum / 9 : areaNum * 9;
  const areaTotal = areaNum * (Number(ratePerUnit) || 0);
  const brokerageAmt = ((Number(dealPrice) || 0) * (Number(commissionPct) || 0)) / 100;

  const p = Number(loanAmt) || 0;
  const r = (Number(loanRate) || 0) / 12 / 100;
  const n = (Number(loanYears) || 0) * 12;
  const emi =
    p > 0 && r > 0 && n > 0
      ? (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)
      : n > 0
        ? p / n
        : 0;
  const totalInterest = emi * n > p ? emi * n - p : 0;

  const keypad = [
    ['C', '⌫', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['±', '0', '.', '='],
  ];

  return (
    <>
      {/* Floating Corner Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Calculator' : 'Open Calculator'}
        title="Quick Calculator"
        className="fixed bottom-20 right-4 md:bottom-5 md:right-5 z-40 h-12 w-12 rounded-2xl bg-royal-600 hover:bg-royal-700 text-white shadow-royal-glow border border-white/15 flex items-center justify-center press-scale transition"
      >
        {open ? <X className="h-5 w-5" /> : <Calculator className="h-5 w-5" />}
      </button>

      {/* Calculator Popover */}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Propex Calculator"
          className="fixed bottom-36 right-4 md:bottom-20 md:right-5 z-40 w-[316px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#15131E] border border-slate-200 dark:border-[#262335] shadow-luxury-lg overflow-hidden animate-pop-in"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setTab('standard')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  tab === 'standard' ? 'bg-royal-600 text-white' : 'text-slate-500'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => setTab('re')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  tab === 're' ? 'bg-royal-600 text-white' : 'text-slate-500'
                }`}
              >
                RE Calc
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Calculator"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {tab === 'standard' ? (
            <div className="p-3.5 space-y-2.5">
              {/* Display */}
              <div className="rounded-xl bg-slate-100/90 dark:bg-[#0B0912] border border-slate-200/80 dark:border-[#262335] p-3 text-right space-y-1">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate min-h-[16px]">
                  {expr || '0'}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(result)}
                    aria-label="Copy result"
                    title="Copy result"
                    className="p-1 rounded-md text-slate-400 hover:text-royal-600"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <p className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
                    {result}
                  </p>
                </div>
              </div>

              {history.length > 0 && (
                <div className="space-y-0.5 text-[10px] font-mono text-slate-400 text-right max-h-12 overflow-hidden">
                  {history.map((h, idx) => (
                    <p key={idx} className="truncate">
                      {h}
                    </p>
                  ))}
                </div>
              )}

              {/* Keypad */}
              <div className="grid grid-cols-4 gap-1.5">
                {keypad.flat().map((key) => {
                  const isOp = ['÷', '×', '−', '+'].includes(key);
                  const isEq = key === '=';
                  const isClear = key === 'C';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === 'C') {
                          setExpr('');
                          setResult('0');
                        } else if (key === '⌫') {
                          setExpr((prev) => prev.slice(0, -1));
                        } else if (key === '=') {
                          handleEval();
                        } else {
                          appendToken(key);
                        }
                      }}
                      className={`h-10 rounded-xl text-sm font-bold flex items-center justify-center press-scale transition ${
                        isEq
                          ? 'bg-royal-600 hover:bg-royal-700 text-white shadow-sm'
                          : isOp
                            ? 'bg-royal-50 dark:bg-royal-900/35 text-royal-700 dark:text-royal-300'
                            : isClear
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                              : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                      }`}
                    >
                      {key === '⌫' ? <Delete className="h-4 w-4" /> : key}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3.5 space-y-3 text-xs max-h-[370px] overflow-y-auto">
              {/* Area & Rate + Var Converter */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Area × Rate (Sq.ft ↔ Var)
                  </span>
                  <button
                    type="button"
                    onClick={() => setAreaUnit((u) => (u === 'sqft' ? 'var' : 'sqft'))}
                    className="px-2 py-0.5 rounded bg-royal-50 dark:bg-royal-900/40 text-royal-700 dark:text-royal-300 text-[10px] font-extrabold"
                  >
                    {areaUnit === 'sqft' ? 'Sq.ft' : 'Var'} ⇄
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={areaValue}
                    onChange={(e) => setAreaValue(e.target.value)}
                    placeholder="Area"
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                  <input
                    type="number"
                    value={ratePerUnit}
                    onChange={(e) => setRatePerUnit(e.target.value)}
                    placeholder={`Rate/${areaUnit}`}
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-slate-500">
                    ≈ {convertedArea.toFixed(1)} {areaUnit === 'sqft' ? 'Var' : 'Sq.ft'}
                  </span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatINR(areaTotal)}
                  </span>
                </div>
              </div>

              {/* Brokerage % */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-200 block">
                  Brokerage / Commission %
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    value={dealPrice}
                    onChange={(e) => setDealPrice(e.target.value)}
                    placeholder="Deal ₹"
                    className="col-span-2 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(e.target.value)}
                    placeholder="%"
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                </div>
                <p className="text-right text-[11px] font-extrabold text-royal-600 dark:text-royal-400 tabular-nums">
                  Commission: {formatINR(brokerageAmt)}
                </p>
              </div>

              {/* Loan EMI */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-200 block">
                  Home Loan EMI
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    value={loanAmt}
                    onChange={(e) => setLoanAmt(e.target.value)}
                    placeholder="Loan ₹"
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={loanRate}
                    onChange={(e) => setLoanRate(e.target.value)}
                    placeholder="% p.a."
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                  <input
                    type="number"
                    value={loanYears}
                    onChange={(e) => setLoanYears(e.target.value)}
                    placeholder="Yrs"
                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-bold tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-slate-500">Int: {formatINR(Math.round(totalInterest))}</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    EMI: {formatINR(Math.round(emi))}/mo
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
