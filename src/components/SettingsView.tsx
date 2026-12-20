import React, { useEffect, useState } from 'react';
import { Plus, Trash2, User, Users, RotateCcw, ExternalLink, Save } from 'lucide-react';
import type { AccountMode, AppSettings, PackageConfig } from '../types/billing';
import { createUid, formatPKR } from '../utils/billing';
import { DEFAULT_PACKAGES } from '../utils/defaults';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';
import { ReceivingMethodsSection } from './ReceivingMethodsSection';

interface SettingsViewProps {
  settings: AppSettings;
  customerCount: number;
  teamWorkspaceSection: React.ReactNode;
  readOnly?: boolean;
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
  teamWorkspaceSection,
  readOnly = false,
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
  const [confirmResetPkgsOpen, setConfirmResetPkgsOpen] = useState(false);
  const [pendingMode, setPendingMode] = useState<AccountMode | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => void;
  } | null>(null);

  // Draft state for Business Settings (avoids saving on every keystroke)
  const [businessNameDraft, setBusinessNameDraft] = useState(settings.businessName);
  const [openingBalanceDraft, setOpeningBalanceDraft] = useState(String(settings.openingBalance));
  const [expiryDayDraft, setExpiryDayDraft] = useState(String(settings.billingCycleExpiryDay ?? 9));

  useEffect(() => {
    setBusinessNameDraft(settings.businessName);
    setOpeningBalanceDraft(String(settings.openingBalance));
    setExpiryDayDraft(String(settings.billingCycleExpiryDay ?? 9));
  }, [settings.businessName, settings.openingBalance, settings.billingCycleExpiryDay]);

  const businessSettingsDirty =
    businessNameDraft !== settings.businessName ||
    String(settings.openingBalance) !== openingBalanceDraft ||
    String(settings.billingCycleExpiryDay ?? 9) !== expiryDayDraft;

  const requestSaveBusinessSettings = () => {
    if (readOnly) return;
    const cleanName = businessNameDraft.trim() || 'Easy Business';
    const nextOpening = Math.max(0, Number(openingBalanceDraft) || 0);
    const rawDay = Math.round(Number(expiryDayDraft) || 9);
    const clampedDay = Math.min(28, Math.max(1, rawDay));

    setPendingAction({
      title: 'Save Business Settings?',
      description: `Business: ${cleanName} · Opening Balance: ${formatPKR(nextOpening)} · Monthly Expiry Day: ${clampedDay}.`,
      confirmLabel: 'Confirm Save',
      run: () => {
        onUpdateSettings(
          {
            ...settings,
            businessName: cleanName,
            openingBalance: nextOpening,
            billingCycleExpiryDay: clampedDay,
          },
          {
            action: 'update_settings',
            target: 'Business Settings',
            details: `${cleanName} · Opening ${formatPKR(nextOpening)} · Expiry day ${clampedDay}`,
          }
        );
        onToast('Business settings saved.');
      },
    });
  };

  const setMode = (mode: AccountMode) => {
    if (mode === settings.mode || readOnly) return;
    setPendingMode(mode);
  };

  const confirmSwitchMode = () => {
    if (!pendingMode) return;
    const mode = pendingMode;
    setPendingMode(null);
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
    if (readOnly) return;
    const trimmed = newPartnerName.trim();
    if (!trimmed) return;
    setPendingAction({
      title: 'Add Partner Name?',
      description: `Add "${trimmed}" to your partner list for Partnership Mode?`,
      confirmLabel: 'Confirm Add',
      run: () => {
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
      },
    });
  };

  const handleUpdatePartnerName = (id: string, name: string) => {
    onUpdateSettings({
      ...settings,
      partners: settings.partners.map((p) => (p.id === id ? { ...p, name } : p)),
    });
  };

  const handleRemovePartner = (id: string) => {
    if (readOnly || settings.partners.length <= 1) return;
    const removed = settings.partners.find((p) => p.id === id);
    setPendingAction({
      title: 'Remove Partner Name?',
      description: `Remove "${removed?.name || 'Partner'}" from your partner list?`,
      confirmLabel: 'Remove',
      destructive: true,
      run: () => {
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
      },
    });
  };

  const handleAddPackage = () => {
    if (readOnly) return;
    const trimmedName = newPkgName.trim();
    const costNum = Math.max(0, Number(newPkgCost) || 0);
    if (!trimmedName) return;
    setPendingAction({
      title: 'Add Package?',
      description: `Add package "${trimmedName}" with Buy Cost ${formatPKR(costNum)}?`,
      confirmLabel: 'Confirm Add',
      run: () => {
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
      },
    });
  };

  const handleUpdatePackage = (id: string, patch: Partial<PackageConfig>) => {
    onUpdateSettings({
      ...settings,
      packages: settings.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const handleRemovePackage = (id: string) => {
    if (readOnly || settings.packages.length <= 1) return;
    const removed = settings.packages.find((p) => p.id === id);
    setPendingAction({
      title: 'Remove Package?',
      description: `Remove package "${removed?.name || 'Package'}" from your package list?`,
      confirmLabel: 'Remove',
      destructive: true,
      run: () => {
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
      },
    });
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
          Account &amp; Partners · Receiving Payment Methods · Mode · Packages
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
          Settings
        </h1>
      </div>

      {/* Account, Cloud Sync & Partners / Team Access */}
      {teamWorkspaceSection}

      {/* Receiving Payment Methods (Separate Section with QR codes for PDF Bills) */}
      <ReceivingMethodsSection
        value={settings.receivingMethods}
        readOnly={readOnly}
        onChange={(nextReceiving) => {
          onUpdateSettings(
            { ...settings, receivingMethods: nextReceiving },
            {
              action: 'update_settings',
              target: 'Receiving Payment Methods',
              details: 'Updated receiving accounts and QR codes for bills',
            }
          );
          onToast('Payment methods saved.');
        }}
      />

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
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="settings-business-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Business Name
            </label>
            <input
              id="settings-business-name"
              type="text"
              disabled={readOnly}
              value={businessNameDraft}
              onChange={(e) => setBusinessNameDraft(e.target.value)}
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
              disabled={readOnly}
              inputMode="numeric"
              value={openingBalanceDraft}
              onChange={(e) => setOpeningBalanceDraft(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Saved value: {formatPKR(settings.openingBalance)}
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
              disabled={readOnly}
              inputMode="numeric"
              value={expiryDayDraft}
              onChange={(e) => setExpiryDayDraft(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
            <button
              type="button"
              onClick={onOpenMonthHistory}
              className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 mt-1 cursor-pointer"
            >
              Open Month Calendar &amp; Archive
            </button>
          </div>
        </div>

        {!readOnly && (
          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              disabled={!businessSettingsDirty}
              onClick={requestSaveBusinessSettings}
              className="min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Business Settings
            </button>
          </div>
        )}
      </section>

      {/* Custom Partners Manager */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Partner Names</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Labels only for “Collected By” and summary cards. To give a partner login access by email, use <strong>Invite Partner / Team Member</strong> at the top of Settings (after signing in).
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
            onClick={() => setConfirmResetPkgsOpen(true)}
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

      <ConfirmDialog
        open={confirmResetPkgsOpen}
        title="Reset Default Packages?"
        description="Replace your current packages and Buy Costs with the default package list?"
        confirmLabel="Reset Defaults"
        onCancel={() => setConfirmResetPkgsOpen(false)}
        onConfirm={() => {
          handleResetDefaultPackages();
          setConfirmResetPkgsOpen(false);
        }}
      />

      <ConfirmDialog
        open={pendingMode !== null}
        title="Switch Account Mode?"
        description={
          pendingMode === 'partnership'
            ? 'Switch to Partnership Mode? This shows partner collection cards and Collected By fields.'
            : 'Switch to Single Owner (Solo) Mode? This hides partner collection filters and shows Total Collection directly.'
        }
        confirmLabel="Confirm Switch"
        onCancel={() => setPendingMode(null)}
        onConfirm={confirmSwitchMode}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirm'}
        destructive={pendingAction?.destructive}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          action?.run();
        }}
      />
    </div>
  );
}
