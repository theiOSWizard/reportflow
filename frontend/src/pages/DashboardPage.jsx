import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuthStore } from '../store/authStore.js';
import api from '../services/api.js';
import { useWebSocket } from '../hooks/useWebSocket.js';

const DEMO_MRR = [
  { period: 'Sep', mrr: 18200 }, { period: 'Oct', mrr: 21000 },
  { period: 'Nov', mrr: 23500 }, { period: 'Dec', mrr: 25100 },
  { period: 'Jan', mrr: 27400 }, { period: 'Feb', mrr: 29800 },
];

const DEMO_REVENUE = [
  { period: 'Sep', revenue: 19100 }, { period: 'Oct', revenue: 22300 },
  { period: 'Nov', revenue: 24800 }, { period: 'Dec', revenue: 26200 },
  { period: 'Jan', revenue: 28900 }, { period: 'Feb', revenue: 31200 },
];

function StatCard({ label, value, change, unit = '' }) {
  const isPositive = change >= 0;
  return (
    <div className="card p-5 relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-gold/60 to-transparent" />
      <div className="text-xs font-mono text-slate-400 uppercase tracking-wider mb-2">{label}</div>
      <div className="font-display text-3xl font-bold text-white">{unit}{value.toLocaleString()}</div>
      <div className={`text-xs font-mono mt-1.5 ${isPositive ? 'text-emerald-400' : 'text-red-400'}`}>
        {isPositive ? '▲' : '▼'} {Math.abs(change)}% vs last month
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [reports, setReports] = useState([]);
  const [syncStatus, setSyncStatus] = useState(null);

  useWebSocket({
    'sync:complete': (data) => setSyncStatus({ type: 'success', msg: `${data.platform} sync complete` }),
    'sync:error': (data) => setSyncStatus({ type: 'error', msg: `${data.platform} sync failed` }),
  });

  useEffect(() => {
    api.get('/reports').then(r => setReports(r.data.reports?.slice(0, 3) || [])).catch(() => {});
  }, []);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <div className="text-xs font-mono text-gold uppercase tracking-widest mb-1">Overview</div>
          <h1 className="font-display text-3xl font-bold text-white">
            Good morning, {user?.fullName?.split(' ')[0] || 'there'} 👋
          </h1>
          <p className="text-slate-400 text-sm mt-1">Here's how your subscription business is performing.</p>
        </div>
        <Link to="/reports/new" className="btn-primary text-sm">+ New Report</Link>
      </div>

      {syncStatus && (
        <div className={`mb-6 text-sm px-4 py-3 rounded border ${syncStatus.type === 'success' ? 'bg-emerald-900/30 border-emerald-700/40 text-emerald-300' : 'bg-red-900/30 border-red-700/40 text-red-300'}`}>
          {syncStatus.msg}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="MRR" value={29800} change={8.7} unit="$" />
        <StatCard label="Active Subs" value={312} change={5.1} />
        <StatCard label="Churn Rate" value={2.3} change={-0.4} unit="" />
        <StatCard label="LTV" value={1840} change={3.2} unit="$" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="card p-5">
          <div className="text-xs font-mono text-slate-400 uppercase tracking-wider mb-4">MRR Growth</div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={DEMO_MRR}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="period" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ background: '#0F2044', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6 }} labelStyle={{ color: '#fff' }} formatter={v => [`$${v.toLocaleString()}`, 'MRR']} />
              <Line type="monotone" dataKey="mrr" stroke="#B8860B" strokeWidth={2} dot={{ fill: '#B8860B', r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-5">
          <div className="text-xs font-mono text-slate-400 uppercase tracking-wider mb-4">Monthly Revenue</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={DEMO_REVENUE}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="period" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ background: '#0F2044', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6 }} labelStyle={{ color: '#fff' }} formatter={v => [`$${v.toLocaleString()}`, 'Revenue']} />
              <Bar dataKey="revenue" fill="#1a2f5e" radius={[3, 3, 0, 0]}>
                {DEMO_REVENUE.map((_, i) => <rect key={i} fill={i === DEMO_REVENUE.length - 1 ? '#B8860B' : '#1a2f5e'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Reports */}
      <div className="card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="text-sm font-semibold text-white">Recent Reports</div>
          <Link to="/reports" className="text-xs text-gold hover:text-gold-light font-mono">View all →</Link>
        </div>
        {reports.length === 0 ? (
          <div className="px-5 py-8 text-center text-slate-500 text-sm">
            No reports yet.{' '}
            <Link to="/reports/new" className="text-gold hover:underline">Create your first report</Link>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {reports.map(r => (
              <div key={r.id} className="px-5 py-3.5 flex items-center justify-between hover:bg-white/3 transition-colors">
                <div>
                  <div className="text-sm text-white">{r.name}</div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">{new Date(r.updated_at).toLocaleDateString()}</div>
                </div>
                <Link to={`/reports/${r.id}/edit`} className="text-xs text-slate-400 hover:text-gold">Edit →</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
