import React, { useEffect, useState } from 'react';
import api from '../services/api.js';

const PLATFORMS = [
  { key: 'stripe', name: 'Stripe', desc: 'Payment processing & subscriptions', color: '#635BFF' },
  { key: 'chargebee', name: 'Chargebee', desc: 'Subscription billing & revenue ops', color: '#FF7A59' },
  { key: 'recurly', name: 'Recurly', desc: 'Subscription management platform', color: '#E01B5D' },
];

const STATUS_STYLES = {
  pending: 'bg-yellow-900/30 text-yellow-300 border-yellow-700/30',
  syncing: 'bg-blue-900/30 text-blue-300 border-blue-700/30',
  synced: 'bg-emerald-900/30 text-emerald-300 border-emerald-700/30',
  error: 'bg-red-900/30 text-red-300 border-red-700/30',
};

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState([]);
  const [connecting, setConnecting] = useState(null);
  const [form, setForm] = useState({ platform: '', apiKey: '', site: '' });
  const [showForm, setShowForm] = useState(null);

  const load = () => api.get('/integrations').then(r => setIntegrations(r.data.integrations || []));
  useEffect(() => { load(); }, []);

  const connect = async (e) => {
    e.preventDefault();
    setConnecting(form.platform);
    try {
      await api.post('/integrations/connect', form);
      setShowForm(null);
      setForm({ platform: '', apiKey: '', site: '' });
      await load();
    } catch (err) {
      alert(err.response?.data?.error || 'Connection failed');
    } finally {
      setConnecting(null);
    }
  };

  const sync = async (id) => {
    await api.post(`/integrations/${id}/sync`);
    alert('Manual sync triggered!');
    load();
  };

  const remove = async (id) => {
    if (!confirm('Disconnect this integration? All synced data will be removed.')) return;
    await api.delete(`/integrations/${id}`);
    load();
  };

  const connectedPlatforms = integrations.map(i => i.platform);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <div className="text-xs font-mono text-gold uppercase tracking-widest mb-1">Data Sources</div>
        <h1 className="font-display text-3xl font-bold text-white">Integrations</h1>
        <p className="text-slate-400 text-sm mt-1">Connect your billing platforms to start syncing data.</p>
      </div>

      {/* Platform cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {PLATFORMS.map(p => {
          const connected = integrations.find(i => i.platform === p.key);
          return (
            <div key={p.key} className={`card p-5 relative overflow-hidden transition-colors ${connected ? 'border-white/20' : 'hover:border-white/20'}`}>
              <div className="absolute top-0 left-0 right-0 h-0.5" style={{ background: `linear-gradient(90deg, ${p.color}60, transparent)` }} />
              <div className="flex items-start justify-between mb-3">
                <div className="w-9 h-9 rounded flex items-center justify-center text-sm font-bold text-white"
                     style={{ background: p.color + '25', border: `1px solid ${p.color}40`, color: p.color }}>
                  {p.name[0]}
                </div>
                {connected && (
                  <span className={`badge border text-xs ${STATUS_STYLES[connected.sync_status]}`}>
                    {connected.sync_status}
                  </span>
                )}
              </div>
              <div className="font-semibold text-white text-sm mb-1">{p.name}</div>
              <div className="text-slate-400 text-xs mb-4">{p.desc}</div>

              {connected ? (
                <div className="space-y-2">
                  <div className="text-xs font-mono text-slate-500">
                    Last sync: {connected.last_synced_at ? new Date(connected.last_synced_at).toLocaleString() : 'Never'}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => sync(connected.id)} className="flex-1 text-xs border border-white/15 hover:border-white/30 text-slate-300 py-1.5 rounded transition-colors">
                      Sync now
                    </button>
                    <button onClick={() => remove(connected.id)} className="text-xs text-red-500/60 hover:text-red-400 px-2 transition-colors">
                      ×
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowForm(p.key)}
                  className="w-full text-xs border py-1.5 rounded transition-colors"
                  style={{ borderColor: p.color + '40', color: p.color, background: p.color + '10' }}
                >
                  + Connect
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Connect form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-navy/80 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-white">
                Connect {PLATFORMS.find(p => p.key === showForm)?.name}
              </h3>
              <button onClick={() => setShowForm(null)} className="text-slate-500 hover:text-white text-xl leading-none">×</button>
            </div>
            <form onSubmit={connect} className="space-y-4">
              <div>
                <label className="label">API Key / Secret Key</label>
                <input className="input" type="password" placeholder="sk_live_..."
                  value={form.apiKey}
                  onChange={e => setForm(f => ({ ...f, apiKey: e.target.value, platform: showForm }))}
                  required />
                <p className="text-xs text-slate-500 mt-1">Read-only keys are recommended. Keys are encrypted at rest.</p>
              </div>
              {showForm === 'chargebee' && (
                <div>
                  <label className="label">Site Name</label>
                  <input className="input" placeholder="yoursite" value={form.site}
                    onChange={e => setForm(f => ({ ...f, site: e.target.value }))} required />
                </div>
              )}
              <div className="flex gap-3 mt-2">
                <button type="submit" disabled={connecting} className="btn-primary flex-1 disabled:opacity-50">
                  {connecting ? 'Connecting...' : 'Connect & sync'}
                </button>
                <button type="button" onClick={() => setShowForm(null)} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connected list */}
      {integrations.length > 0 && (
        <div className="card">
          <div className="px-5 py-4 border-b border-white/10 text-sm font-semibold text-white">
            Connected Sources
          </div>
          <div className="divide-y divide-white/5">
            {integrations.map(i => (
              <div key={i.id} className="px-5 py-3.5 flex items-center justify-between">
                <div>
                  <div className="text-sm text-white capitalize">{i.platform}</div>
                  <div className="text-xs font-mono text-slate-500">
                    ID: {i.id.slice(0, 8)}... · Connected {new Date(i.created_at).toLocaleDateString()}
                  </div>
                </div>
                <span className={`badge border text-xs ${STATUS_STYLES[i.sync_status]}`}>{i.sync_status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
