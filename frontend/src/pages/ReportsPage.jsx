import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(null);

  const load = () => {
    setLoading(true);
    api.get('/reports')
      .then(r => setReports(r.data.reports || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id) => {
    if (!confirm('Delete this report?')) return;
    setDeleting(id);
    await api.delete(`/reports/${id}`).catch(() => {});
    setDeleting(null);
    load();
  };

  const METRIC_LABELS = {
    mrr: 'MRR', active_subscriptions: 'Active Subs',
    churn_rate: 'Churn Rate', revenue: 'Revenue', invoice_count: 'Invoices',
  };

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="text-xs font-mono text-gold uppercase tracking-widest mb-1">Analytics</div>
          <h1 className="font-display text-3xl font-bold text-white">Reports</h1>
        </div>
        <Link to="/reports/new" className="btn-primary">+ New Report</Link>
      </div>

      {loading ? (
        <div className="text-slate-500 text-sm font-mono">Loading...</div>
      ) : reports.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="text-4xl mb-4">📊</div>
          <h3 className="font-display text-xl font-bold text-white mb-2">No reports yet</h3>
          <p className="text-slate-400 text-sm mb-6">Build your first custom report with the drag-and-drop builder.</p>
          <Link to="/reports/new" className="btn-primary inline-block">Create a report →</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map(r => {
            const metrics = r.config?.metrics || [];
            return (
              <div key={r.id} className="card px-5 py-4 flex items-center justify-between hover:border-white/20 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="text-white font-medium">{r.name}</span>
                    <div className="flex gap-1.5">
                      {metrics.slice(0, 3).map(m => (
                        <span key={m} className="badge bg-navy-light text-slate-400 border border-white/10">
                          {METRIC_LABELS[m] || m}
                        </span>
                      ))}
                    </div>
                  </div>
                  {r.description && <p className="text-slate-500 text-sm mt-0.5 truncate">{r.description}</p>}
                  <div className="text-xs font-mono text-slate-600 mt-1">
                    Updated {new Date(r.updated_at).toLocaleDateString()} · by {r.created_by_name}
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-4 shrink-0">
                  <Link to={`/reports/${r.id}/edit`}
                    className="text-xs text-slate-400 hover:text-white border border-white/10 hover:border-white/30 px-3 py-1.5 rounded transition-colors">
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDelete(r.id)}
                    disabled={deleting === r.id}
                    className="text-xs text-red-500/70 hover:text-red-400 px-2 py-1.5 transition-colors">
                    {deleting === r.id ? '...' : 'Delete'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
