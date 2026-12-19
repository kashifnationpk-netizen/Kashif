import React, { useEffect, useState } from 'react';
import { X, ArrowLeft, Trash2 } from 'lucide-react';
import type { CustomerRecord } from '../types/billing';
import { formatPKR } from '../utils/billing';

interface DeleteCustomerModalProps {
  customer: CustomerRecord | null;
  onClose: () => void;
  onConfirmDelete: (uid: string) => void;
}

export function DeleteCustomerModal({
  customer,
  onClose,
  onConfirmDelete,
}: DeleteCustomerModalProps) {
  const [step, setStep] = useState<1 | 2>(1);

  useEffect(() => {
    if (customer) setStep(1);
  }, [customer]);

  if (!customer) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-customer-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-medium text-rose-600">
              Step {step} of 2 · Delete Record
            </p>
            <h3
              id="delete-customer-modal-title"
              className="text-base font-semibold text-slate-900 mt-0.5"
            >
              {step === 1 ? 'Delete this customer?' : 'Final Delete Confirmation'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delete dialog"
            className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 mb-4 text-xs space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 truncate">{customer.name}</p>
            <span className="font-mono text-slate-500 shrink-0">{customer.connectionId}</span>
          </div>
          <p className="text-slate-500">
            {customer.packageName || 'No package'}
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono text-emerald-700">Paid {formatPKR(customer.paid)}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono text-amber-700">Pending {formatPKR(customer.pending)}</span>
          </p>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Deleting will remove this customer from your list and recalculate all dashboard totals immediately.
            </p>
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
                Continue to Delete
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900 leading-relaxed">
              This action cannot be undone. Are you sure you want to permanently delete{' '}
              <span className="font-semibold">{customer.name}</span>?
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
                onClick={() => onConfirmDelete(customer.uid)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete Permanently
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
