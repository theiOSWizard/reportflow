import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';

export default function RegisterPage() {
  const [form, setForm] = useState({ email: '', password: '', fullName: '', orgName: '' });
  const { register, isLoading, error } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await register(form);
    if (ok) navigate('/dashboard');
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center px-4"
         style={{ backgroundImage: 'radial-gradient(ellipse at 80% 50%, rgba(184,134,11,0.06) 0%, transparent 60%)' }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <h1 className="font-display font-black text-4xl text-white mb-1">
            Report<span className="text-gold">Flow</span>
          </h1>
          <p className="text-slate-400 text-sm">Create your workspace</p>
        </div>

        <div className="card p-8">
          <h2 className="font-display text-xl font-bold text-white mb-6">Get started</h2>

          {error && (
            <div className="bg-red-900/30 border border-red-700/40 text-red-300 text-sm px-4 py-3 rounded mb-5">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Company name</label>
              <input className="input" type="text" placeholder="Acme Inc." value={form.orgName} onChange={set('orgName')} required />
            </div>
            <div>
              <label className="label">Your name</label>
              <input className="input" type="text" placeholder="Jane Smith" value={form.fullName} onChange={set('fullName')} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" placeholder="jane@acme.com" value={form.email} onChange={set('email')} required />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" placeholder="8+ characters" value={form.password} onChange={set('password')} required minLength={8} />
            </div>
            <button type="submit" disabled={isLoading}
              className="btn-primary w-full mt-2 disabled:opacity-50">
              {isLoading ? 'Creating workspace...' : 'Create workspace →'}
            </button>
          </form>

          <div className="mt-4 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="text-gold hover:text-gold-light">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
