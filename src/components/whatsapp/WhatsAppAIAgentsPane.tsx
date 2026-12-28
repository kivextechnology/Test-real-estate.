import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import type { WhatsAppAIAgentConfig } from '../../types/crm';
import { useCRM } from '../../context/CRMContext';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/formatters';
import { loadAIAgentForStaff, saveAIAgentForStaff } from '../../services/whatsappBridge';

interface WhatsAppAIAgentsPaneProps {
  activeStaffId: string;
  activeStaffName: string;
}

export function WhatsAppAIAgentsPane({ activeStaffId, activeStaffName }: WhatsAppAIAgentsPaneProps) {
  const { properties } = useCRM();
  const { celebrateDone } = useToast();

  const [config, setConfig] = useState<WhatsAppAIAgentConfig>(() =>
    loadAIAgentForStaff(activeStaffId)
  );
  const [testPrompt, setTestPrompt] = useState('Looking for 3BHK in Ahmedabad under 1.8 Cr');
  const [replyLog, setReplyLog] = useState<Array<{ q: string; a: string }>>([]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveAIAgentForStaff(activeStaffId, config);
    celebrateDone('AI Agent Saved!', `${config.name} updated for ${activeStaffName}`);
  };

  const handleTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    const q = testPrompt.toLowerCase();

    // Inventory-grounded deterministic local responder (works zero-cost out of the box)
    const matched = properties
      .filter((p) => p.status === 'Available')
      .filter(
        (p) =>
          q.includes(p.configuration.toLowerCase()) ||
          q.includes(p.locality.split(',')[0].trim().toLowerCase()) ||
          q.includes((p.locality.split(',')[1] || '').trim().toLowerCase()) ||
          q.includes(p.transactionType.toLowerCase())
      )
      .slice(0, 3);

    const showcaseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?page=catalog`
        : '';

    const greeting =
      config.tone === 'Hinglish'
        ? `Namaste! ${config.name} bol raha hoon.`
        : config.tone === 'Friendly'
          ? `Hi there! I'm ${config.name}, happy to help!`
          : `Hello. This is ${config.name}.`;

    const answer =
      config.usePropertyInventory && matched.length > 0
        ? [
            `${greeting} Here are matching available options:`,
            ...matched.map(
              (p) => `• ${p.title} (${p.locality}) — ${formatINR(p.price)} · ${p.configuration}`
            ),
            `Browse full details & photos: ${showcaseUrl}`,
          ].join('\n')
        : `${greeting} Please share your preferred city (e.g. Ahmedabad, Surat), BHK, and budget so I can shortlist options from our Showcase: ${showcaseUrl}`;

    setReplyLog((prev) => [{ q: testPrompt.trim(), a: answer }, ...prev]);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form onSubmit={handleSave} className="lg:col-span-6 card-luxury p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-royal-50 text-royal-600 flex items-center justify-center">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold">AI Agent Settings</h2>
              <p className="text-[11px] text-slate-500">Scoped to {activeStaffName}</p>
            </div>
          </div>

          <label className="inline-flex items-center gap-1.5 font-extrabold cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig((c) => ({ ...c, enabled: e.target.checked }))}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            {config.enabled ? 'ON' : 'OFF'}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-500">Agent Name</label>
            <input
              value={config.name}
              onChange={(e) => setConfig((c) => ({ ...c, name: e.target.value }))}
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-500">Reply Tone</label>
            <select
              value={config.tone}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  tone: e.target.value as WhatsAppAIAgentConfig['tone'],
                }))
              }
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            >
              <option value="Professional">Professional</option>
              <option value="Friendly">Friendly</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-500">Provider Engine</label>
            <select
              value={config.provider}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  provider: e.target.value as WhatsAppAIAgentConfig['provider'],
                }))
              }
              className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-semibold"
            >
              <option value="local_rag">Built-in Property Matcher (Free)</option>
              <option value="gemini">Gemini API (Optional Key)</option>
              <option value="openai">OpenAI API (Optional Key)</option>
            </select>
          </div>
          {config.provider !== 'local_rag' && (
            <div>
              <label className="font-bold text-slate-500">LLM API Key</label>
              <input
                type="password"
                value={config.externalApiKey || ''}
                onChange={(e) => setConfig((c) => ({ ...c, externalApiKey: e.target.value }))}
                placeholder="Paste provider key..."
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
          )}
        </div>

        <div>
          <label className="font-bold text-slate-500">System Instructions</label>
          <textarea
            rows={3}
            value={config.systemPrompt}
            onChange={(e) => setConfig((c) => ({ ...c, systemPrompt: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={config.usePropertyInventory}
              onChange={(e) =>
                setConfig((c) => ({ ...c, usePropertyInventory: e.target.checked }))
              }
              className="h-4 w-4 accent-royal-600 rounded"
            />
            Ground replies in live CRM Properties (never reveals owner phone/margin)
          </label>
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoDraftOnly}
              onChange={(e) => setConfig((c) => ({ ...c, autoDraftOnly: e.target.checked }))}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Safe Draft-Only Mode (require human review before sending)
          </label>
        </div>

        <button
          type="submit"
          className="magnetic-btn w-full min-h-[42px] rounded-xl bg-royal-600 text-white font-bold shadow-royal-glow"
        >
          Save AI Agent Config
        </button>
      </form>

      {/* Live Sandbox */}
      <div className="lg:col-span-6 card-luxury p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-gold-500" />
          <h3 className="font-display font-bold text-sm">Test Property-Grounded Reply</h3>
        </div>
        <form onSubmit={handleTest} className="flex gap-2">
          <input
            type="text"
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            placeholder="Ask like a buyer..."
            className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs sm:text-sm"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Send className="h-3.5 w-3.5" />
            Test
          </button>
        </form>

        <div className="space-y-3 max-h-[340px] overflow-y-auto">
          {replyLog.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Click Test to see how {config.name} replies using your {properties.length} live CRM properties.
            </p>
          ) : (
            replyLog.map((entry, idx) => (
              <div key={idx} className="space-y-1.5 text-xs">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-royal-600 text-white px-3 py-2">
                  {entry.q}
                </div>
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-slate-100 dark:bg-slate-800 px-3 py-2 whitespace-pre-wrap leading-relaxed">
                  {entry.a}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
