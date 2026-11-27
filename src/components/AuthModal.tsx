import React, { useState } from 'react';
import { KeyRound, Lock, Mail, User, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    loginWithApi,
    registerWithApi,
    language,
  } = useStudio();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const isRegister = authModalMode === 'register';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      if (isRegister) {
        await registerWithApi({
          name: name.trim(),
          email: email.trim(),
          password,
        });
      } else {
        await loginWithApi({
          email: email.trim(),
          password,
        });
      }
      setName('');
      setPassword('');
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kiri-auth-modal-title"
    >
      <div className="w-full max-w-md bg-[#161A23] border border-[#262C3D] rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 id="kiri-auth-modal-title" className="text-base font-semibold text-white">
                {isRegister
                  ? language === 'km'
                    ? 'ចុះឈ្មោះគណនី Kiri AI'
                    : 'Create Kiri AI Account'
                  : language === 'km'
                  ? 'ចូលប្រើគណនី Kiri AI'
                  : 'Sign In to Kiri AI'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {language === 'km'
                  ? 'ភ្ជាប់ផ្ទាល់ជាមួយ Kiri Modular REST API (/api/v1/auth)'
                  : 'Connected to Kiri Modular REST API (/api/v1/auth)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1E2433]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0F1219] border border-[#262C3D]">
          <button
            type="button"
            onClick={() => {
              setError(null);
              openAuthModal('login');
            }}
            className={`py-2 rounded-md text-xs font-medium transition-colors ${
              !isRegister ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {language === 'km' ? 'ចូលគណនី (Login)' : 'Login'}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              openAuthModal('register');
            }}
            className={`py-2 rounded-md text-xs font-medium transition-colors ${
              isRegister ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {language === 'km' ? 'ចុះឈ្មោះ (Register)' : 'Register'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isRegister && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">
                {language === 'km' ? 'ឈ្មោះពេញ' : 'Full Name'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={language === 'km' ? 'ឧ. សុខ តារា' : 'e.g. Sok Dara'}
                  className="w-full bg-[#0B0D12] border border-[#262C3D] focus:border-indigo-500 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white outline-none"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {language === 'km' ? 'អ៊ីមែល' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full bg-[#0B0D12] border border-[#262C3D] focus:border-indigo-500 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              {language === 'km' ? 'ពាក្យសម្ងាត់' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={isRegister ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  isRegister
                    ? language === 'km'
                      ? 'យ៉ាងតិច ៨ តួអក្សរ'
                      : 'Minimum 8 characters'
                    : '••••••••'
                }
                className="w-full bg-[#0B0D12] border border-[#262C3D] focus:border-indigo-500 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            {busy
              ? language === 'km'
                ? 'កំពុងដំណើរការ...'
                : 'Please wait...'
              : isRegister
              ? language === 'km'
                ? 'ចុះឈ្មោះឥឡូវនេះ (ទទួលបាន 250 Credits)'
                : 'Create Account (250 Starter Credits)'
              : language === 'km'
              ? 'ចូលប្រើប្រាស់'
              : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
