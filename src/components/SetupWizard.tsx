import React, { useState } from 'react';
import { Plus, Trash2, Users, User, ArrowRight } from 'lucide-react';
import type { AccountMode, PartnerConfig } from '../types/billing';
import { createUid } from '../utils/billing';
import { DEFAULT_OPENING_BALANCE } from '../utils/defaults';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SetupWizardProps {
  initialBusinessName: string;
  initialMode: AccountMode;
  initialPartners: PartnerConfig[];
  initialOpeningBalance: number;
  isGoogleSigningIn?: boolean;
  onGoogleSignIn?: () => void;
  onComplete: (config: {
    businessName: string;
    mode: AccountMode;
    partners: PartnerConfig[];
    openingBalance: number;
    loadDemoData: boolean;
  }) => void;
}

export function SetupWizard({
  initialBusinessName,
  initialMode,
  initialPartners,
  initialOpeningBalance,
  isGoogleSigningIn = false,
  onGoogleSignIn,
  onComplete,
}: SetupWizardProps) {
  const [businessName, setBusinessName] = useState(initialBusinessName || 'My ISP Network');
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [partners, setPartners] = useState<PartnerConfig[]>(
    initialPartners.length > 0
      ? initialPartners
      : [
          { id: 'p-1', name: 'Kashif' },
          { id: 'p-2', name: 'Mazhar' },
        ]
  );
  const [openingBalance, setOpeningBalance] = useState(
    String(initialOpeningBalance || DEFAULT_OPENING_BALANCE)
  );
  const [loadDemoData, setLoadDemoData] = useState(true);
  const [error, setError] = useState('');

  const addPartner = () => {
    setPartners((prev) => [...prev, { id: createUid('partner'), name: '' }]);
  };

  const updatePartner = (id: string, name: string) => {
    setPartners((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const removePartner = (id: string) => {
    setPartners((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedBiz = businessName.trim();
    if (!trimmedBiz) {
      setError('Please enter your business name.');
      return;
    }

    const cleanPartners = partners
      .map((p) => ({ ...p, name: p.name.trim() }))
      .filter((p) => p.name.length > 0);

    if (mode === 'partnership' && cleanPartners.length < 1) {
      setError('Please add at least one partner name.');
      return;
    }

    const balNum = Number(openingBalance.replace(/,/g, ''));
    if (!Number.isFinite(balNum) || balNum < 0) {
      setError('Please enter a valid opening balance.');
      return;
    }

    setError('');
    onComplete({
      businessName: trimmedBiz,
      mode,
      partners:
        mode === 'partnership'
          ? cleanPartners
          : cleanPartners.length > 0
            ? cleanPartners
            : [{ id: createUid('partner'), name: 'Owner' }],
      openingBalance: balNum,
      loadDemoData,
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center px-4 py-6">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-5 md:p-7 shadow-xs">
        <div className="mb-5">
          <p className="text-xs font-medium text-slate-500 mb-1">First-Time Setup</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Set up your billing ledger
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            Choose whether you manage connections solo or with partners. You can change any of these later in Settings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Business Name */}
          <div>
            <label
              htmlFor="setup-business-name"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Business Name
            </label>
            <input
              id="setup-business-name"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g., Kashif Net, FastLink ISP"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 transition-colors"
              required
            />
          </div>

          {/* Account Mode */}
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">
              Account Mode
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('solo')}
                aria-pressed={mode === 'solo'}
                className={`text-left p-4 rounded-xl border transition-colors min-h-[44px] cursor-pointer ${
                  mode === 'solo'
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 mb-1">
                  <User className="w-4 h-4 text-slate-800 shrink-0" />
                  <span className="text-sm font-semibold text-slate-900">
                    Single Owner (Solo)
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Hides partner cards and “Collected By” fields. Shows total collection directly.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('partnership')}
                aria-pressed={mode === 'partnership'}
                className={`text-left p-4 rounded-xl border transition-colors min-h-[44px] cursor-pointer ${
                  mode === 'partnership'
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 mb-1">
                  <Users className="w-4 h-4 text-slate-800 shrink-0" />
                  <span className="text-sm font-semibold text-slate-900">
                    Partnership Mode
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Track collections and pending dues separately for 2 or more partners.
                </p>
              </button>
            </div>
          </div>

          {/* Partner Names (only in Partnership Mode) */}
          {mode === 'partnership' && (
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-slate-700">
                  Partner Names
                </label>
                <button
                  type="button"
                  onClick={addPartner}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 min-h-[36px] px-2.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add partner
                </button>
              </div>
              <div className="space-y-2.5">
                {partners.map((partner, idx) => (
                  <div key={partner.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Partner ${idx + 1} name`}
                      value={partner.name}
                      onChange={(e) => updatePartner(partner.id, e.target.value)}
                      placeholder={`Partner ${idx + 1} name`}
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                    />
                    {partners.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePartner(partner.id)}
                        aria-label={`Remove partner ${idx + 1}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Opening Balance */}
          <div>
            <label
              htmlFor="setup-opening-balance"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Opening Panel Balance (PKR)
            </label>
            <input
              id="setup-opening-balance"
              type="number"
              min="0"
              inputMode="numeric"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          {/* Starter Sample Data */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
            <input
              type="checkbox"
              checked={loadDemoData}
              onChange={(e) => setLoadDemoData(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <div>
              <span className="block text-sm font-medium text-slate-800">
                Include sample customer rows
              </span>
              <span className="block text-xs text-slate-500 mt-0.5">
                Start with 8 example connections so you can test summaries immediately (you can clear them anytime).
              </span>
            </div>
          </label>

          {error && (
            <p className="text-sm text-rose-600 font-medium" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] px-5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            Start Using {businessName.trim() || 'NetBill'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {onGoogleSignIn && (
          <div className="mt-5 pt-5 border-t border-slate-100 text-center space-y-2.5">
            <p className="text-xs text-slate-500">
              Already syncing with Google Drive or invited by a partner?
            </p>
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              disabled={isGoogleSigningIn}
              label={isGoogleSigningIn ? 'Connecting...' : 'Sign in with Google'}
              className="w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
}
