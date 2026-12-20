import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, ArrowLeft } from 'lucide-react';
import type { CustomerRecord, PaymentMethod } from '../types/billing';
import { formatPKR, formatShortDateTime } from '../utils/billing';
import { PAYMENT_METHODS } from '../utils/defaults';

interface MarkPaidModalProps {
  customer: CustomerRecord | null;
  onClose: () => void;
  onConfirm: (customer: CustomerRecord, method: PaymentMethod, dateTime: string) => void;
}

export function MarkPaidModal({ customer, onClose, onConfirm }: MarkPaidModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [method, setMethod] = useState<PaymentMethod>('Easypaisa');
  const [dateTime, setDateTime] = useState('');

  useEffect(() => {
    if (!customer) return;
    setStep(1);
    setMethod(customer.method ? customer.method : 'Easypaisa');
    setDateTime(formatShortDateTime());
  }, [customer]);

  if (!customer) return null;

  const pendingAmount = Math.max(0, Number(customer.pending) || 0);
  const newPaidTotal = Math.max(0, Number(customer.paid) || 0) + pendingAmount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-paid-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Step {step} of 2 · Confirm Payment
            </p>
            <h3 id="mark-paid-modal-title" className="text-base font-semibold text-slate-900 mt-0.5">
              {step === 1 ? 'Review Payment Details' : 'Final Confirmation'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment confirmation"
            className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Customer Summary */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 mb-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 truncate">{customer.name}</p>
            <span className="text-xs font-mono text-slate-500 shrink-0">{customer.connectionId}</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {customer.packageName || 'No package'}
            {customer.phone && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono">{customer.phone}</span>
              </>
            )}
          </p>
          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-200/70 text-xs">
            <span className="text-slate-600">Pending to move into Paid</span>
            <span className="text-base font-semibold font-mono tabular-nums text-amber-700">
              {formatPKR(pendingAmount)}
            </span>
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="mp-method" className="block text-xs font-medium text-slate-700 mb-1.5">
                Payment Method
              </label>
              <select
                id="mp-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mp-datetime" className="block text-xs font-medium text-slate-700 mb-1.5">
                Payment Date & Time
              </label>
              <input
                id="mp-datetime"
                type="text"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-900 leading-relaxed">
              Mark <span className="font-mono font-semibold">{formatPKR(pendingAmount)}</span> as received via{' '}
              <span className="font-semibold">{method}</span>?
              <p className="text-xs text-emerald-800 mt-1">
                New Paid total: <span className="font-mono font-semibold">{formatPKR(newPaidTotal)}</span> · Pending becomes Rs 0
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => onConfirm(customer, method, dateTime.trim() || formatShortDateTime())}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm Paid
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
