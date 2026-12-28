import { useState } from 'react';
import {
  ArrowDown,
  Compass,
  GitBranch,
  MessageSquare,
  Play,
  Plus,
  Power,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { FlowNodeType, WhatsAppFlow, WhatsAppFlowNode } from '../../types/crm';
import { loadFlowsForStaff, saveFlowsForStaff } from '../../services/whatsappBridge';
import { useToast } from '../../context/ToastContext';

interface WhatsAppFlowsPaneProps {
  activeStaffId: string;
  activeStaffName: string;
}

function nodeIcon(type: FlowNodeType) {
  switch (type) {
    case 'showcase':
      return <Compass className="h-4 w-4 text-royal-600" />;
    case 'assign_agent':
      return <UserCheck className="h-4 w-4 text-emerald-600" />;
    case 'question':
      return <MessageSquare className="h-4 w-4 text-amber-600" />;
    default:
      return <GitBranch className="h-4 w-4 text-royal-600" />;
  }
}

export function WhatsAppFlowsPane({ activeStaffId, activeStaffName }: WhatsAppFlowsPaneProps) {
  const { showToast, celebrateDone } = useToast();
  const [flows, setFlows] = useState<WhatsAppFlow[]>(() => loadFlowsForStaff(activeStaffId));
  const [selectedFlowId, setSelectedFlowId] = useState<string>(flows[0]?.id ?? '');
  const [previewStep, setPreviewStep] = useState<number>(0);

  const [newNodeType, setNewNodeType] = useState<FlowNodeType>('question');
  const [newNodeTitle, setNewNodeTitle] = useState('');
  const [newNodeMessage, setNewNodeMessage] = useState('');

  const persist = (next: WhatsAppFlow[]) => {
    setFlows(next);
    saveFlowsForStaff(activeStaffId, next);
  };

  const activeFlow = flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null;
  const showcaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?page=catalog`
      : '';

  const handleCreateFlow = () => {
    const created: WhatsAppFlow = {
      id: `flow-${Date.now()}`,
      staffId: activeStaffId,
      name: `New Flow ${flows.length + 1}`,
      trigger: 'info',
      active: true,
      updatedAt: new Date().toISOString(),
      nodes: [
        {
          id: `n-${Date.now()}`,
          type: 'greeting',
          title: 'Welcome Message',
          message: 'Hi! Thanks for reaching out. How can I help you today?',
        },
      ],
    };
    persist([created, ...flows]);
    setSelectedFlowId(created.id);
    setPreviewStep(0);
    showToast('Flow Created', 'success');
  };

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFlow || !newNodeTitle.trim() || !newNodeMessage.trim()) return;
    const node: WhatsAppFlowNode = {
      id: `n-${Date.now()}`,
      type: newNodeType,
      title: newNodeTitle.trim(),
      message: newNodeMessage.trim(),
    };
    const next = flows.map((f) =>
      f.id === activeFlow.id
        ? { ...f, nodes: [...f.nodes, node], updatedAt: new Date().toISOString() }
        : f
    );
    persist(next);
    setNewNodeTitle('');
    setNewNodeMessage('');
    celebrateDone('Step Added!', node.title);
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!activeFlow) return;
    const next = flows.map((f) =>
      f.id === activeFlow.id
        ? { ...f, nodes: f.nodes.filter((n) => n.id !== nodeId), updatedAt: new Date().toISOString() }
        : f
    );
    persist(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-extrabold">Flows</h2>
          <span className="px-2 py-0.5 rounded-full bg-gold-100 text-gold-700 border border-gold-300 text-[10px] font-extrabold tracking-wider">
            BETA
          </span>
          <span className="text-xs text-slate-500">· Guided sequences for {activeStaffName}</span>
        </div>

        <button
          type="button"
          onClick={handleCreateFlow}
          className="magnetic-btn min-h-[38px] px-3.5 rounded-xl bg-royal-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          New Flow
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Flow List + Step Chain */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap gap-2">
            {flows.map((flow) => {
              const active = flow.id === activeFlow?.id;
              return (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => {
                    setSelectedFlowId(flow.id);
                    setPreviewStep(0);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition ${
                    active
                      ? 'bg-royal-600 border-royal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span>{flow.name}</span>
                  <span className="text-[10px] opacity-80">/{flow.trigger}</span>
                </button>
              );
            })}
          </div>

          {activeFlow && (
            <div className="card-luxury p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-slate-500">Trigger:</span>
                  <input
                    type="text"
                    value={activeFlow.trigger}
                    onChange={(e) =>
                      persist(
                        flows.map((f) =>
                          f.id === activeFlow.id ? { ...f, trigger: e.target.value } : f
                        )
                      )
                    }
                    className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 font-mono font-bold text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    persist(
                      flows.map((f) =>
                        f.id === activeFlow.id ? { ...f, active: !f.active } : f
                      )
                    )
                  }
                  className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                    activeFlow.active
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {activeFlow.active ? 'Active' : 'Paused'}
                </button>
              </div>

              <div className="space-y-1">
                {activeFlow.nodes.map((node, idx) => (
                  <div key={node.id}>
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="h-6 w-6 rounded-full bg-royal-600 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            {nodeIcon(node.type)}
                            <p className="text-xs font-extrabold">{node.title}</p>
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              {node.type.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                            {node.message}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNode(node.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 shrink-0"
                        aria-label={`Remove ${node.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {idx < activeFlow.nodes.length - 1 && (
                      <div className="flex justify-center py-1">
                        <ArrowDown className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Node Form */}
              <form
                onSubmit={handleAddNode}
                className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs"
              >
                <p className="font-extrabold text-slate-600 dark:text-slate-300">Add Flow Step</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={newNodeType}
                    onChange={(e) => setNewNodeType(e.target.value as FlowNodeType)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-semibold"
                  >
                    <option value="greeting">Greeting</option>
                    <option value="question">Question</option>
                    <option value="showcase">Showcase Link</option>
                    <option value="assign_agent">Assign Advisor</option>
                  </select>
                  <input
                    required
                    value={newNodeTitle}
                    onChange={(e) => setNewNodeTitle(e.target.value)}
                    placeholder="Step title (e.g. Ask Budget)"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={newNodeMessage}
                  onChange={(e) => setNewNodeMessage(e.target.value)}
                  placeholder="Message sent at this step (supports {Showcase_Link})..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Step
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right: Interactive Simulator */}
        <div className="lg:col-span-5 card-luxury p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
              <Play className="h-4 w-4 text-emerald-600" />
              Flow Preview Simulator
            </h3>
            <button
              type="button"
              onClick={() => setPreviewStep(0)}
              className="text-xs font-bold text-royal-600 hover:underline"
            >
              Restart
            </button>
          </div>
          <div className="rounded-xl bg-slate-100 dark:bg-[#0d1117] p-3.5 space-y-2.5 min-h-[240px]">
            {(activeFlow?.nodes ?? []).slice(0, previewStep + 1).map((n) => (
              <div
                key={n.id}
                className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs shadow-sm"
              >
                <p className="text-[10px] font-bold text-royal-600 mb-0.5">{n.title}</p>
                <p className="whitespace-pre-wrap">
                  {n.message.replaceAll('{Showcase_Link}', showcaseUrl)}
                </p>
              </div>
            ))}
          </div>
          {activeFlow && previewStep < activeFlow.nodes.length - 1 && (
            <button
              type="button"
              onClick={() => setPreviewStep((s) => s + 1)}
              className="w-full min-h-[40px] rounded-xl bg-royal-600 text-white text-xs font-bold"
            >
              Simulate Next Step ({previewStep + 2} / {activeFlow.nodes.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
