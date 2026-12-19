import React, { useEffect, useState } from 'react';
import { CalendarCheck2, X, ArrowRight, ArrowLeft } from 'lucide-react';
import type { DashboardSummary } from '../types/billing';
import { formatPKR } from '../utils/billing';
import { formatShortDate, type BillingCycleWindow } from '../utils/months';

export interface CloseMonthOptions {
  carryForwardCustomers: boolean;
  carryForwardPending: boolean;
  rollOverOpeningBalance: boolean;
}

interface CloseMonthModalProps {
  open: boolean;
  cycle: BillingCycleWindow;
  summary: DashboardSummary;
  customerCount: number;
  alreadyArchivedThisCycle: boolean;
  onClose: () => void;
  onConfirm: (options: CloseMonthOptions) => void;
}

export function CloseMonthModal({
  open,
  cycle,
  summary,
  customerCount,
  alreadyArchivedThisCycle,
  onClose,
  onConfirm,
}: CloseMonthModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [carryForwardCustomers, setCarryForwardCustomers] = useState(true);
  const [carryForwardPending, setCarryForwardPending] = useState(true);
  const [rollOverOpeningBalance, setRollOverOpeningBalance] = useState(true);

  useEffect(() => {
    if (open) {
      setStep(1);
      setCarryForwardCustomers(true);
      setCarryForwardPending(true);
      setRollOverOpeningBalance(true);
    }
  }, [open]);

  if (!open) return null;

  const nextOpening = rollOverOpeningBalance
    ? Math.max(0, summary.panel.currentBalance)
    : summary.panel.openingBalance;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-month-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Step {step} of 2 · Billing Cycle Close
            </p>
            <h2
              id="close-month-title"
              className="text-base font-semibold text-slate-900 mt-0.5 flex items-center gap-2"
            >
              <CalendarCheck2 className="w-4 h-4 text-slate-700" />
              Close {cycle.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {alreadyArchivedThisCycle && step === 1 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              A snapshot for <strong>{cycle.label}</strong> is already saved.
              Closing again will save an additional snapshot without deleting the previous record.
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <p className="text-xs font-medium text-slate-600">
              Cycle: {formatShortDate(cycle.startDate)} → {formatShortDate(cycle.expiryDate)}
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Total Paid</span>
                <span className="font-semibold font-mono tabular-nums text-emerald-700">
                  {formatPKR(summary.totalCollected)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Total Pending</span>
                <span className="font-semibold font-mono tabular-nums text-amber-700">
                  {formatPKR(summary.totalPending)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Used Buy Cost</span>
                <span className="font-semibold font-mono tabular-nums text-slate-800">
                  {formatPKR(summary.panel.usedBuyCost)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Closing Balance</span>
                <span className="font-semibold font-mono tabular-nums text-slate-900">
                  {formatPKR(summary.panel.currentBalance)}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
              {customerCount} total rows ({summary.totalUsers} active connections) will be saved permanently in Month History.
            </p>
          </div>

          {step === 1 ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-700">
                Next Month Options
              </p>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={carryForwardCustomers}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setCarryForwardCustomers(checked);
                    if (!checked) setCarryForwardPending(false);
                  }}
                  className="mt-0.5 h-4 w-4 accent-slate-900"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900 block">
                    Carry forward customer list
                  </strong>
                  Keeps IDs, names, packages, phones, and partner names for the new month. Resets Paid & Top-Up to 0.
                </span>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border border-slate-200 ${
                  carryForwardCustomers
                    ? 'cursor-pointer hover:bg-slate-50'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!carryForwardCustomers}
                  checked={carryForwardPending && carryForwardCustomers}
                  onChange={(e) => setCarryForwardPending(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-slate-900"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900 block">
                    Keep unpaid Pending dues
                  </strong>
                  Carries existing pending amounts into the new month so nothing unpaid is missed.
                </span>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={rollOverOpeningBalance}
                  onChange={(e) => setRollOverOpeningBalance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-slate-900"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900 block">
                    Set Opening Balance = Closing Balance
                  </strong>
                  Starts the next month with panel balance{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatPKR(nextOpening)}
                  </span>
                  .
                </span>
              </label>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 text-xs text-slate-700">
              <p className="text-sm font-semibold text-slate-900">
                Ready to save & start next month?
              </p>
              <ul className="list-disc list-inside space-y-1.5 text-slate-600">
                <li>
                  Full snapshot of <strong>{cycle.label}</strong> ({customerCount} rows) will be saved permanently in <strong>Month History</strong>.
                </li>
                <li>
                  {carryForwardCustomers
                    ? `Active customers will carry forward with Paid = Rs 0${carryForwardPending ? ' and existing Pending dues kept' : ' and Pending = Rs 0'}.`
                    : 'Your active customer list will start empty for the new month.'}
                </li>
                <li>
                  New Opening Panel Balance:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {formatPKR(nextOpening)}
                  </strong>
                  .
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between gap-2">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() =>
                  onConfirm({
                    carryForwardCustomers,
                    carryForwardPending: carryForwardCustomers && carryForwardPending,
                    rollOverOpeningBalance,
                  })
                }
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                Archive & Start New Month
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
