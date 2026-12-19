import React, { useState } from 'react';
import { Plus, Trash2, User, Users, RotateCcw, ExternalLink } from 'lucide-react';
import type { AccountMode, AppSettings, PackageConfig } from '../types/billing';
import { createUid, formatPKR } from '../utils/billing';
import { DEFAULT_PACKAGES } from '../utils/defaults';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  customerCount: number;
  googleSyncSection: React.ReactNode;
  onUpdateSettings: (next: AppSettings, logReason?: { target: string; details: string; action?: 'update_settings' | 'update_packages' | 'update_partners' | 'update_opening_balance' }) => void;
  onLoadDemoData: () => void;
  onClearAllCustomers: () => void;
  onOpenSetupWizard: () => void;
  onOpenMonthHistory: () => void;
  onToast: (message: string) => void;
}

export function SettingsView({
  settings,
  customerCount,
  googleSyncSection,
  onUpdateSettings,
  onLoadDemoData,
  onClearAllCustomers,
  onOpenSetupWizard,
  onOpenMonthHistory,
  onToast,
}: SettingsViewProps) {
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgCost, setNewPkgCost] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);

  const setMode = (mode: AccountMode) => {
    onUpdateSettings(
      { ...settings, mode },
      {
        action: 'update_settings',
        target: 'Account Mode',
        details: `Switched to ${mode === 'solo' ? 'Single Owner (Solo)' : 'Partnership Mode'}`,
      }
    );
    onToast(
      mode === 'solo'
        ? 'Switched to Single Owner (Solo) mode.'
        : 'Switched to Partnership mode.'
    );
  };

  const handleAddPartner = () => {
    const trimmed = newPartnerName.trim();
    if (!trimmed) return;
    onUpdateSettings(
      {
        ...settings,
        partners: [...settings.partners, { id: createUid('partner'), name: trimmed }],
      },
      {
        action: 'update_partners',
        target: trimmed,
        details: `Added partner name "${trimmed}"`,
      }
    );
    setNewPartnerName('');
    onToast(`Added partner "${trimmed}".`);
  };

  const handleUpdatePartnerName = (id: string, name: string) => {
    onUpdateSettings({
      ...settings,
      partners: settings.partners.map((p) => (p.id === id ? { ...p, name } : p)),
    });
  };

  const handleRemovePartner = (id: string) => {
    if (settings.partners.length <= 1) return;
    const removed = settings.partners.find((p) => p.id === id);
    onUpdateSettings(
      {
        ...settings,
        partners: settings.partners.filter((p) => p.id !== id),
      },
      {
        action: 'update_partners',
        target: removed?.name || 'Partner',
        details: `Removed partner name "${removed?.name || ''}"`,
      }
    );
  };

  const handleAddPackage = () => {
    const trimmedName = newPkgName.trim();
    const costNum = Math.max(0, Number(newPkgCost) || 0);
    if (!trimmedName) return;
    onUpdateSettings(
      {
        ...settings,
        packages: [
          ...settings.packages,
          { id: createUid('pkg'), name: trimmedName, buyCost: costNum },
        ],
      },
      {
        action: 'update_packages',
        target: trimmedName,
        details: `Added package "${trimmedName}" (Buy Cost: Rs ${costNum.toLocaleString('en-PK')})`,
      }
    );
    setNewPkgName('');
    setNewPkgCost('');
    onToast(`Added package "${trimmedName}".`);
  };

  const handleUpdatePackage = (id: string, patch: Partial<PackageConfig>) => {
    onUpdateSettings({
      ...settings,
      packages: settings.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const handleRemovePackage = (id: string) => {
    if (settings.packages.length <= 1) return;
    const removed = settings.packages.find((p) => p.id === id);
    onUpdateSettings(
      {
        ...settings,
        packages: settings.packages.filter((p) => p.id !== id),
      },
      {
        action: 'update_packages',
        target: removed?.name || 'Package',
        details: `Removed package "${removed?.name || ''}"`,
      }
    );
  };

  const handleResetDefaultPackages = () => {
    onUpdateSettings(
      {
        ...settings,
        packages: DEFAULT_PACKAGES.map((p) => ({ ...p })),
      },
      {
        action: 'update_packages',
        target: 'Default Packages',
        details: 'Reset all packages and Buy Costs to defaults',
      }
    );
    onToast('Restored default packages and Buy Costs.');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Google Sync · Account Mode · Partners · Packages & Buy Cost
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
          Settings
        </h1>
      </div>

      {/* Google Drive Sync & Team Access */}
      {googleSyncSection}

      {/* Mode Selection */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Account Mode</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Switch between solo billing and partnership tracking at any time.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMode('solo')}
            aria-pressed={settings.mode === 'solo'}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              settings.mode === 'solo'
                ? 'border-slate-900 bg-slate-50'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <User className="w-4 h-4 text-slate-800" />
              <span className="text-sm font-semibold text-slate-900">
                Single Owner (Solo)
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Hides Partner Collection card, “Collected By” dropdown, table column, and partner filters. Shows Total Collection directly.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('partnership')}
            aria-pressed={settings.mode === 'partnership'}
            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              settings.mode === 'partnership'
                ? 'border-slate-900 bg-slate-50'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-4 h-4 text-slate-800" />
              <span className="text-sm font-semibold text-slate-900">
                Partnership Mode
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Shows Partner Collection card on Dashboard and “Collected By” dropdown & filter for 2 or more partners.
            </p>
          </button>
        </div>
      </section>

      {/* Business, Opening Balance & Monthly Expiry Rule */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="settings-business-name" className="block text-sm font-medium text-slate-700 mb-1.5">
            Business Name
          </label>
          <input
            id="settings-business-name"
            type="text"
            value={settings.businessName}
            onChange={(e) =>
              onUpdateSettings({ ...settings, businessName: e.target.value })
            }
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />
        </div>

        <div>
          <label htmlFor="settings-opening-balance" className="block text-sm font-medium text-slate-700 mb-1.5">
            Opening Panel Balance (PKR)
          </label>
          <input
            id="settings-opening-balance"
            type="number"
            min="0"
            inputMode="numeric"
            value={settings.openingBalance}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                openingBalance: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Current value: {formatPKR(settings.openingBalance)}
          </p>
        </div>

        <div>
          <label htmlFor="settings-expiry-day" className="block text-sm font-medium text-slate-700 mb-1.5">
            Month-End Expiry Day
          </label>
          <input
            id="settings-expiry-day"
            type="number"
            min="1"
            max="28"
            inputMode="numeric"
            value={settings.billingCycleExpiryDay ?? 9}
            onChange={(e) => {
              const raw = Math.round(Number(e.target.value) || 9);
              const clamped = Math.min(28, Math.max(1, raw));
              onUpdateSettings(
                { ...settings, billingCycleExpiryDay: clamped },
                {
                  action: 'update_settings',
                  target: 'Billing Cycle Expiry',
                  details: `Set monthly expiry day to ${clamped}`,
                }
              );
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />
          <button
            type="button"
            onClick={onOpenMonthHistory}
            className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 mt-1 cursor-pointer"
          >
            Open Month Calendar & Archive
          </button>
        </div>
      </section>

      {/* Custom Partners Manager */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Partner Names</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add, rename, or remove partners. Used in Partnership Mode for “Collected By” and summary cards.
          </p>
        </div>

        <div className="space-y-2.5">
          {settings.partners.map((partner, idx) => (
            <div key={partner.id} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`Partner ${idx + 1}`}
                value={partner.name}
                onChange={(e) => handleUpdatePartnerName(partner.id, e.target.value)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
              <button
                type="button"
                disabled={settings.partners.length <= 1}
                onClick={() => handleRemovePartner(partner.id)}
                aria-label={`Remove ${partner.name || `partner ${idx + 1}`}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={newPartnerName}
            onChange={(e) => setNewPartnerName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddPartner();
              }
            }}
            placeholder="New partner name"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          <button
            type="button"
            onClick={handleAddPartner}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
      </section>

      {/* Custom Packages & Buy Cost */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Packages & Buy Cost
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Used to auto-calculate Buy Cost for every non-Free customer. Changing a cost updates totals immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaultPackages}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-xs font-medium text-slate-500">
            <span className="col-span-6">Package Name</span>
            <span className="col-span-4">Buy Cost (PKR)</span>
            <span className="col-span-2 text-right">Remove</span>
          </div>
          {settings.packages.map((pkg) => (
            <div key={pkg.id} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                aria-label={`Package name ${pkg.name}`}
                value={pkg.name}
                onChange={(e) => handleUpdatePackage(pkg.id, { name: e.target.value })}
                className="col-span-6 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <input
                type="number"
                min="0"
                inputMode="numeric"
                aria-label={`Buy cost for ${pkg.name}`}
                value={pkg.buyCost}
                onChange={(e) =>
                  handleUpdatePackage(pkg.id, {
                    buyCost: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="col-span-4 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <div className="col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={settings.packages.length <= 1}
                  onClick={() => handleRemovePackage(pkg.id)}
                  aria-label={`Remove package ${pkg.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add new package row */}
        <div className="pt-2 border-t border-slate-100 grid grid-cols-12 gap-2 items-center">
          <input
            type="text"
            value={newPkgName}
            onChange={(e) => setNewPkgName(e.target.value)}
            placeholder="e.g., Fiber-100"
            className="col-span-6 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={newPkgCost}
            onChange={(e) => setNewPkgCost(e.target.value)}
            placeholder="Cost PKR"
            className="col-span-4 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          <button
            type="button"
            onClick={handleAddPackage}
            className="col-span-2 min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add</span>
          </button>
        </div>
      </section>

      {/* Data & Setup Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Data & Setup</h2>
        <p className="text-xs text-slate-500">
          All records are saved locally on this device ({customerCount} customer rows). Use Import & Export to keep regular backups.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Run Setup Wizard
          </button>
          <button
            type="button"
            onClick={() => setConfirmDemoOpen(true)}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Load Sample Data
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="min-h-[42px] px-4 rounded-xl border border-rose-200 text-sm font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            Clear All Customers
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <PWAInstallButton variant="card" />
          <a
            href="/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4"
          >
            Privacy Policy
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <ConfirmDialog
        open={confirmDemoOpen}
        title="Load Sample Data?"
        description="This replaces your current customer list with 8 sample internet connections using your configured partner names."
        confirmLabel="Load Samples"
        onCancel={() => setConfirmDemoOpen(false)}
        onConfirm={() => {
          onLoadDemoData();
          setConfirmDemoOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Customers?"
        description="This will remove all customer records from this device. Download a CSV or JSON backup first if you want to keep them."
        confirmLabel="Clear All"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearAllCustomers();
          setConfirmClearOpen(false);
        }}
      />
    </div>
  );
}
