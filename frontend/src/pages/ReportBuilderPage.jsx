import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../services/api.js';

const METRICS = [
  { key: 'mrr', label: 'MRR', icon: '$', desc: 'Monthly Recurring Revenue' },
  { key: 'active_subscriptions', label: 'Active Subs', icon: '⊕', desc: 'Active subscription count' },
  { key: 'churn_rate', label: 'Churn Rate', icon: '%', desc: 'Monthly churn percentage' },
  { key: 'revenue', label: 'Revenue', icon: '◈', desc: 'Total collected revenue' },
  { key: 'invoice_count', label: 'Invoices', icon: '⊞', desc: 'Paid invoice count' },
];

const DATE_WINDOWS = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: '12m', label: 'Last 12 months' },
  { key: '24m', label: 'Last 24 months' },
];

const CHART_TYPES = [
  { key: 'line', label: 'Line' },
  { key: 'bar', label: 'Bar' },
  { key: 'table', label: 'Table' },
];

export default function ReportBuilderPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [config, setConfig] = useState({
    metrics: ['mrr'],
    dateRange: { type: 'rolling', window: '30d' },
    groupBy: 'month',
    chartType: 'line',
  });
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [savedId, setSavedId] = useState(id || null);

  useEffect(() => {
    if (isEditing) {
      api.get(`/reports/${id}`).then(r => {
        const report = r.data.report;
        setName(report.name);
        setDescription(report.description || '');
        setConfig(report.config);
      });
    }
  }, [id]);

  const toggleMetric = (key) => {
    setConfig(c => ({
      ...c,
      metrics: c.metrics.includes(key)
        ? c.metrics.filter(m => m !== key)
        : [...c.metrics, key],
    }));
  };

  const runReport = async () => {
    if (!savedId) {
      alert('Save the report first to run it.');
      return;
    }
    setRunning(true);
    try {
      const r = await api.post(`/reports/${savedId}/run`);
      setResults(r.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to run report');
    } finally {
      setRunning(false);
    }
  };

  const save = async () => {
    if (!name.trim()) { alert('Report name is required'); return; }
    setSaving(true);
    try {
      if (savedId) {
        await api.put(`/reports/${savedId}`, { name, description, config });
      } else {
        const r = await api.post('/reports', { name, description, config });
        setSavedId(r.data.report.id);
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const exportReport = async (format) => {
    if (!savedId) { alert('Save first'); return; }
    await api.post(`/reports/${savedId}/export`, { format });
    alert(`${format.toUpperCase()} export queued! You'll be notified when it's ready.`);
  };

  // Render chart from results
  const chartData = results?.rows?.map(r => ({
    period: r.period ? new Date(r.period).toLocaleDateString('en', { month: 'short', year: '2-digit' }) : r.period,
    ...config.metrics.reduce((acc, m) => ({ ...acc, [m]: parseFloat(r[m] || 0) }), {}),
  })) || [];

  const primaryMetric = config.metrics[0];

  return (
    <div className="flex h-full">
      {/* Builder panel */}
      <div className="w-72 bg-navy-mid border-r border-white/10 overflow-y-auto shrink-0 flex flex-col">
        <div className="px-5 py-4 border-b border-white/10">
          <div className="text-xs font-mono text-gold uppercase tracking-widest mb-3">
            {isEditing ? 'Edit Report' : 'New Report'}
          </div>
          <input
            className="input mb-2"
            placeholder="Report name..."
            value={name}
            onChange={e => setName(e.target.value)}
          />
          <input
            className="input text-xs"
            placeholder="Description (optional)"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>

        {/* Metrics */}
        <div className="px-5 py-4 border-b border-white/10">
          <div className="label">Metrics</div>
          <div className="space-y-1.5">
            {METRICS.map(m => (
              <button
                key={m.key}
                onClick={() => toggleMetric(m.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-sm text-left transition-colors ${
                  config.metrics.includes(m.key)
                    ? 'bg-gold/10 border border-gold/25 text-gold'
                    : 'border border-white/5 text-slate-400 hover:border-white/15 hover:text-white'
                }`}
              >
                <span className="text-base w-5 text-center">{m.icon}</span>
                <div>
                  <div className="font-medium text-xs">{m.label}</div>
                  <div className="text-xs text-slate-500">{m.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Date Range */}
        <div className="px-5 py-4 border-b border-white/10">
          <div className="label">Date Range</div>
          <select
            className="input text-sm"
            value={config.dateRange.window}
            onChange={e => setConfig(c => ({ ...c, dateRange: { ...c.dateRange, window: e.target.value } }))}
          >
            {DATE_WINDOWS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </div>

        {/* Group By */}
        <div className="px-5 py-4 border-b border-white/10">
          <div className="label">Group By</div>
          <div className="flex gap-2">
            {['day', 'week', 'month'].map(g => (
              <button key={g} onClick={() => setConfig(c => ({ ...c, groupBy: g }))}
                className={`flex-1 py-1.5 text-xs rounded border transition-colors capitalize ${
                  config.groupBy === g ? 'border-gold/40 text-gold bg-gold/10' : 'border-white/10 text-slate-400 hover:border-white/25'
                }`}>
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Type */}
        <div className="px-5 py-4 border-b border-white/10">
          <div className="label">Chart Type</div>
          <div className="flex gap-2">
            {CHART_TYPES.map(ct => (
              <button key={ct.key} onClick={() => setConfig(c => ({ ...c, chartType: ct.key }))}
                className={`flex-1 py-1.5 text-xs rounded border transition-colors ${
                  config.chartType === ct.key ? 'border-gold/40 text-gold bg-gold/10' : 'border-white/10 text-slate-400 hover:border-white/25'
                }`}>
                {ct.label}
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 space-y-2 mt-auto">
          <button onClick={save} disabled={saving} className="btn-primary w-full disabled:opacity-50">
            {saving ? 'Saving...' : savedId ? 'Save changes' : 'Save report'}
          </button>
          <button onClick={runReport} disabled={running} className="btn-secondary w-full disabled:opacity-50">
            {running ? 'Running...' : '▶ Run report'}
          </button>
          <div className="flex gap-2">
            <button onClick={() => exportReport('csv')} className="flex-1 text-xs text-slate-400 hover:text-white border border-white/10 hover:border-white/25 py-1.5 rounded transition-colors">CSV</button>
            <button onClick={() => exportReport('pdf')} className="flex-1 text-xs text-slate-400 hover:text-white border border-white/10 hover:border-white/25 py-1.5 rounded transition-colors">PDF</button>
          </div>
        </div>
      </div>

      {/* Preview panel */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{name || 'Untitled Report'}</h2>
              {description && <p className="text-slate-400 text-sm mt-1">{description}</p>}
            </div>
            <button onClick={() => navigate('/reports')} className="text-xs text-slate-500 hover:text-white font-mono">
              ← Back to reports
            </button>
          </div>

          {/* Summary cards */}
          {results?.summary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {Object.entries(results.summary).map(([key, val]) => (
                <div key={key} className="card p-4">
                  <div className="text-xs font-mono text-slate-400 mb-1">{val.label}</div>
                  <div className="font-display text-xl font-bold text-white">
                    {val.unit === '$' ? '$' : ''}{val.latest?.toLocaleString()}{val.unit === '%' ? '%' : ''}
                  </div>
                  <div className={`text-xs font-mono mt-0.5 ${val.trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {val.trend >= 0 ? '▲' : '▼'} {Math.abs(val.trend?.toFixed(2))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Chart */}
          <div className="card p-5 mb-4">
            {chartData.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
                {running ? 'Running report...' : 'Run the report to see data →'}
              </div>
            ) : config.chartType === 'table' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left text-xs font-mono text-slate-400 py-2 pr-4">Period</th>
                      {config.metrics.map(m => (
                        <th key={m} className="text-right text-xs font-mono text-slate-400 py-2 pr-4">{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((row, i) => (
                      <tr key={i} className="border-b border-white/5 hover:bg-white/3">
                        <td className="py-2.5 pr-4 text-slate-300 font-mono text-xs">{row.period}</td>
                        {config.metrics.map(m => (
                          <td key={m} className="py-2.5 pr-4 text-right text-white">{row[m]?.toLocaleString()}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : config.chartType === 'bar' ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="period" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0F2044', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6 }} labelStyle={{ color: '#fff' }} />
                  {config.metrics.map((m, i) => (
                    <Bar key={m} dataKey={m} fill={i === 0 ? '#B8860B' : '#1a2f5e'} radius={[3, 3, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="period" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0F2044', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6 }} labelStyle={{ color: '#fff' }} />
                  {config.metrics.map((m, i) => (
                    <Line key={m} type="monotone" dataKey={m} stroke={i === 0 ? '#B8860B' : '#1a2f5e'} strokeWidth={2} dot={{ r: 3 }} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {results && (
            <div className="text-xs font-mono text-slate-600 text-right">
              {results.fromCache ? '⚡ Cached' : '◈ Fresh'} · Generated {new Date(results.generatedAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
