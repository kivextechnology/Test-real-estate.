import { useState } from 'react';
import { Bot, Play, Plus, Power, ShieldCheck, Trash2, Zap } from 'lucide-react';
import type { AutomationMatchType, WhatsAppAutomationRule } from '../../types/crm';
import { matchAutomationRule } from '../../services/whatsappBridge';
import { useToast } from '../../context/ToastContext';

interface WhatsAppAutomationPaneProps {
  activeStaffId: string;
  activeStaffName: string;
  rules: WhatsAppAutomationRule[];
  onSaveRules: (next: WhatsAppAutomationRule[]) => void;
  onRuleTested?: (rule: WhatsAppAutomationRule, sampleInput: string, reply: string) => void;
}

export function WhatsAppAutomationPane({
  activeStaffId,
  activeStaffName,
  rules,
  onSaveRules,
  onRuleTested,
}: WhatsAppAutomationPaneProps) {
  const { showToast, celebrateDone } = useToast();

  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('');
  const [matchType, setMatchType] = useState<AutomationMatchType>('contains');
  const [replyText, setReplyText] = useState('');
  const [cooldownMinutes, setCooldownMinutes] = useState(60);
  const [includeShowcaseLink, setIncludeShowcaseLink] = useState(true);

  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState<{ ruleName: string; reply: string } | null>(null);

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !replyText.trim()) {
      showToast('Missing Fields', 'error', 'Name, trigger keyword, and reply text are required.');
      return;
    }
    const nextRule: WhatsAppAutomationRule = {
      id: `rule-${Date.now()}`,
      staffId: activeStaffId,
      name: name.trim(),
      trigger: trigger.trim(),
      matchType,
      replyText: replyText.trim(),
      active: true,
      cooldownMinutes: Math.max(0, Number(cooldownMinutes) || 0),
      includeShowcaseLink,
      hits: 0,
      createdAt: new Date().toISOString(),
    };
    onSaveRules([nextRule, ...rules]);
    setName('');
    setTrigger('');
    setReplyText('');
    celebrateDone('Trigger Saved!', `${activeStaffName} · "${nextRule.trigger}"`);
  };

  const handleToggle = (id: string) => {
    onSaveRules(rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const handleDelete = (id: string) => {
    onSaveRules(rules.filter((r) => r.id !== id));
    showToast('Trigger Deleted', 'info');
  };

  const handleTest = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = matchAutomationRule(testInput, rules);
    if (!matched) {
      setTestResult(null);
      showToast('No Match', 'info', 'No active keyword trigger matched that message.');
      return;
    }
    const showcaseUrl = `${window.location.origin}${window.location.pathname}?page=catalog`;
    const reply = matched.includeShowcaseLink
      ? `${matched.replyText} ${showcaseUrl}`
      : matched.replyText;
    setTestResult({ ruleName: matched.name, reply });
    onSaveRules(rules.map((r) => (r.id === matched.id ? { ...r, hits: (r.hits || 0) + 1 } : r)));
    onRuleTested?.(matched, testInput, reply);
  };

  return (
    <div className="space-y-4">
      <div className="px-4 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Keyword Triggers for {activeStaffName} (Personal QR &amp; Business API)
        </span>
        <span className="text-emerald-700/90 dark:text-emerald-300/90">
          Instant keyword → auto-reply with Anti-Ban typing delay, cooldown &amp; hourly cap.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Create Rule Form */}
        <form onSubmit={handleAddRule} className="lg:col-span-5 card-luxury p-5 space-y-3.5 h-fit">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">New Keyword Trigger</h2>
              <p className="text-[11px] text-slate-500">
                Scoped only to <strong>{activeStaffName}</strong>
              </p>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">Trigger Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Surat 3BHK Price Trigger"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-500">Trigger Keyword</label>
              <input
                required
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="e.g. price"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500">Match Mode</label>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as AutomationMatchType)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
              >
                <option value="contains">Contains</option>
                <option value="exact">Exact Match</option>
                <option value="starts_with">Starts With</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">Automated Reply Message</label>
            <textarea
              required
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Message sent automatically when the trigger matches..."
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-center">
            <div>
              <label className="text-xs font-semibold text-slate-500">Cooldown (minutes)</label>
              <input
                type="number"
                min={0}
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium mt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeShowcaseLink}
                onChange={(e) => setIncludeShowcaseLink(e.target.checked)}
                className="h-4 w-4 accent-royal-600 rounded"
              />
              Append Showcase Link
            </label>
          </div>

          <button
            type="submit"
            className="magnetic-btn w-full min-h-[42px] rounded-xl bg-royal-600 hover:bg-royal-700 text-white text-xs font-bold shadow-royal-glow"
          >
            Save Trigger for {activeStaffName}
          </button>
        </form>

        {/* Right: Test Sandbox + Rules List */}
        <div className="lg:col-span-7 space-y-4">
          <form onSubmit={handleTest} className="card-luxury p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-gold-500" />
              <h3 className="font-display font-bold text-sm">Test Trigger Sandbox</h3>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                placeholder='Type sample incoming message (e.g. "what is the price?")'
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                Test
              </button>
            </div>
            {testResult && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  Matched Trigger: {testResult.ruleName}
                </p>
                <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {testResult.reply}
                </p>
              </div>
            )}
          </form>

          <div className="space-y-2.5">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`card-luxury p-4 flex items-start justify-between gap-3 transition ${
                  rule.active ? '' : 'opacity-60'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Bot className="h-4 w-4 text-royal-600 shrink-0" />
                    <p className="font-display font-bold text-sm">{rule.name}</p>
                    <span className="px-2 py-0.5 rounded-full bg-royal-50 dark:bg-royal-900/30 text-royal-700 dark:text-royal-300 text-[10px] font-bold">
                      {rule.matchType.replace('_', ' ')}: &ldquo;{rule.trigger}&rdquo;
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-semibold tabular-nums">
                      {rule.cooldownMinutes}m cooldown
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold tabular-nums">
                      {rule.hits || 0} hits
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rule.replyText}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggle(rule.id)}
                    title={rule.active ? 'Disable trigger' : 'Enable trigger'}
                    className={`p-2 rounded-lg transition ${
                      rule.active
                        ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                        : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rule.id)}
                    title="Delete trigger"
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
