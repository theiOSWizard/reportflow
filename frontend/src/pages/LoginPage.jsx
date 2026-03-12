import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';

export default function LoginPage() {
  const [email, setEmail] = useState('demo@reportflow.io');
  const [password, setPassword] = useState('demo1234');
  const { login, isLoading, error } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await login(email, password);
    if (ok) navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center px-4"
         style={{ backgroundImage: 'radial-gradient(ellipse at 20% 50%, rgba(184,134,11,0.06) 0%, transparent 60%)' }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <h1 className="font-display font-black text-4xl text-white mb-1">
            Report<span className="text-gold">Flow</span>
          </h1>
          <p className="text-slate-400 text-sm">Subscription analytics for finance teams</p>
        </div>

        <div className="card p-8">
          <h2 className="font-display text-xl font-bold text-white mb-6">Sign in</h2>

          {error && (
            <div className="bg-red-900/30 border border-red-700/40 text-red-300 text-sm px-4 py-3 rounded mb-5">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" value={email}
                onChange={e => setEmail(e.target.value)} required autoFocus />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" value={password}
                onChange={e => setPassword(e.target.value)} required />
            </div>
            <button type="submit" disabled={isLoading}
              className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed">
              {isLoading ? 'Signing in...' : 'Sign in →'}
            </button>
          </form>

          <div className="mt-4 text-center text-sm text-slate-500">
            Don't have an account?{' '}
            <Link to="/register" className="text-gold hover:text-gold-light">Create one</Link>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6 font-mono">
          Demo: demo@reportflow.io / demo1234
        </p>
      </div>
    </div>
  );
}
