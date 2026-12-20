import React, { useEffect, useState } from 'react';
import { Check, QrCode, RotateCcw, Save, Trash2, Upload, Wallet } from 'lucide-react';
import type { ReceivingMethodAccount, ReceivingMethodsConfig } from '../types/billing';
import { createDefaultReceivingMethods } from '../utils/defaults';
import { compressImageFile } from '../utils/media';
import { ConfirmDialog } from './ConfirmDialog';

interface ReceivingMethodsSectionProps {
  value?: ReceivingMethodsConfig;
  readOnly?: boolean;
  onChange: (next: ReceivingMethodsConfig) => void;
}

type MethodKey = keyof ReceivingMethodsConfig;

const METHOD_META: Array<{
  key: MethodKey;
  label: string;
  badge: string;
  numberLabel: string;
  numberPlaceholder: string;
  includeBankName?: boolean;
}> = [
  {
    key: 'easypaisa',
    label: 'EasyPaisa',
    badge: 'EP',
    numberLabel: 'EasyPaisa Number',
    numberPlaceholder: '0345-1234567',
  },
  {
    key: 'jazzcash',
    label: 'JazzCash',
    badge: 'JC',
    numberLabel: 'JazzCash Number',
    numberPlaceholder: '0300-1234567',
  },
  {
    key: 'raast',
    label: 'Raast',
    badge: 'RS',
    numberLabel: 'Raast ID / IBAN',
    numberPlaceholder: '03001234567 or PK00...',
  },
  {
    key: 'bank',
    label: 'Bank Transfer',
    badge: 'BK',
    numberLabel: 'Account Number / IBAN',
    numberPlaceholder: 'PK00 XXXX 0000 0000 0000',
    includeBankName: true,
  },
];

function normalizeReceivingConfig(value?: ReceivingMethodsConfig): ReceivingMethodsConfig {
  const defaults = createDefaultReceivingMethods();
  return {
    easypaisa: { ...defaults.easypaisa, ...(value?.easypaisa ?? {}) },
    jazzcash: { ...defaults.jazzcash, ...(value?.jazzcash ?? {}) },
    raast: { ...defaults.raast, ...(value?.raast ?? {}) },
    bank: { ...defaults.bank, ...(value?.bank ?? {}) },
  };
}

export function ReceivingMethodsSection({
  value,
  readOnly = false,
  onChange,
}: ReceivingMethodsSectionProps) {
  const [draft, setDraft] = useState<ReceivingMethodsConfig>(() =>
    normalizeReceivingConfig(value)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<MethodKey | null>(null);

  const valueKey = JSON.stringify(normalizeReceivingConfig(value));

  useEffect(() => {
    if (!isDirty) {
      setDraft(normalizeReceivingConfig(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey]);

  const config = draft;

  const updateAccount = (key: MethodKey, patch: Partial<ReceivingMethodAccount>) => {
    if (readOnly) return;
    setSavedJustNow(false);
    setIsDirty(true);
    setDraft((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
  };

  const handleDiscard = () => {
    setDraft(normalizeReceivingConfig(value));
    setIsDirty(false);
    setUploadError(null);
  };

  const handleConfirmSave = () => {
    onChange(draft);
    setIsDirty(false);
    setSavedJustNow(true);
    setConfirmSaveOpen(false);
    window.setTimeout(() => setSavedJustNow(false), 2600);
  };

  const handleQrUpload = async (key: MethodKey, file: File | undefined) => {
    if (!file || readOnly) return;
    setUploadError(null);
    setUploadingKey(key);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 500,
        quality: 0.85,
      });
      updateAccount(key, { qrImage: compressed, enabled: true });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not attach QR image.');
    } finally {
      setUploadingKey(null);
    }
  };

  const enabledMethods = METHOD_META.filter((m) => config[m.key].enabled);
  const enabledCount = enabledMethods.length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Receiving Payment Methods
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Add your EasyPaisa, JazzCash, Raast, or Bank Transfer accounts and QR codes. Tap &ldquo;Save Payment Methods&rdquo; to apply changes to every bill.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              Unsaved changes
            </span>
          )}
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {enabledCount} active on bills
          </span>
        </div>
      </div>

      {uploadError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {uploadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {METHOD_META.map((meta) => {
          const account = config[meta.key];
          return (
            <div
              key={meta.key}
              className={`rounded-2xl border p-4 transition-colors space-y-3 ${
                account.enabled
                  ? 'border-slate-300 bg-slate-50/60'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {meta.badge}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {meta.label}
                    </div>
                    <div className="text-xs text-slate-500">
                      {account.enabled ? 'Shown on PDF bill' : 'Hidden on PDF bill'}
                    </div>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={account.enabled}
                    onChange={(e) => updateAccount(meta.key, { enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:bg-slate-900 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
                </label>
              </div>

              <div className="space-y-2.5">
                {meta.includeBankName && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={account.bankName ?? ''}
                      onChange={(e) => updateAccount(meta.key, { bankName: e.target.value })}
                      placeholder="e.g. Meezan Bank / HBL"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Account Title
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={account.accountTitle}
                    onChange={(e) => updateAccount(meta.key, { accountTitle: e.target.value })}
                    placeholder="e.g. Easy Business"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {meta.numberLabel}
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={account.accountNumber}
                    onChange={(e) => updateAccount(meta.key, { accountNumber: e.target.value })}
                    placeholder={meta.numberPlaceholder}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                {/* Optional QR Code Image */}
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
                      <QrCode className="w-3.5 h-3.5" />
                      QR Code (optional)
                    </span>
                    {account.qrImage && !readOnly && (
                      <button
                        type="button"
                        onClick={() => updateAccount(meta.key, { qrImage: '' })}
                        className="text-xs font-medium text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                  </div>

                  {account.qrImage ? (
                    <div className="flex items-center gap-3 p-2 bg-white border border-slate-200 rounded-xl">
                      <img
                        src={account.qrImage}
                        alt={`${meta.label} QR code`}
                        className="w-16 h-16 object-contain rounded-lg border border-slate-100 bg-white shrink-0"
                      />
                      <div className="text-xs text-slate-600 min-w-0">
                        <p className="font-medium text-slate-800">QR attached</p>
                        <p className="text-slate-500 mt-0.5">Printed inside PDF bill payment box.</p>
                      </div>
                    </div>
                  ) : !readOnly ? (
                    <label className="min-h-[40px] px-3 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-700 flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        {uploadingKey === meta.key
                          ? 'Compressing...'
                          : `Upload ${meta.label} QR Image`}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          void handleQrUpload(meta.key, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  ) : (
                    <p className="text-xs text-slate-400">No QR uploaded.</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!readOnly && (
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={!isDirty}
            onClick={() => setConfirmSaveOpen(true)}
            data-testid="save-payment-methods-btn"
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {savedJustNow ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedJustNow ? 'Saved' : 'Save Payment Methods'}</span>
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Save Payment Methods?"
        description={
          enabledMethods.length > 0
            ? `Save changes? These accounts will appear on every Bill (PDF & Image): ${enabledMethods.map((m) => m.label).join(', ')}.`
            : 'Save changes? No payment methods are currently enabled to show on bills.'
        }
        confirmLabel="Confirm Save"
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmSave}
      />
    </section>
  );
}
