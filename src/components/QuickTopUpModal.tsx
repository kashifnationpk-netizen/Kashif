import React, { useState } from 'react';
import { X } from 'lucide-react';
import { formatPKR, formatShortDateTime } from '../utils/billing';
import { ConfirmDialog } from './ConfirmDialog';

interface QuickTopUpModalProps {
  open: boolean;
  onClose: () => void;
  onAddTopUp: (amount: number, dateTime: string, note: string) => void;
}

export function QuickTopUpModal({ open, onClose, onAddTopUp }: QuickTopUpModalProps) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('Panel recharge');
  const [dateTime, setDateTime] = useState(formatShortDateTime());
  const [error, setError] = useState('');
  const [pendingTopUp, setPendingTopUp] = useState<{
    amount: number;
    dateTime: string;
    note: string;
  } | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid top-up amount greater than 0.');
      return;
    }
    setError('');
    setPendingTopUp({
      amount: num,
      dateTime: dateTime.trim() || formatShortDateTime(),
      note: note.trim(),
    });
  };

  const handleConfirmAdd = () => {
    if (!pendingTopUp) return;
    onAddTopUp(pendingTopUp.amount, pendingTopUp.dateTime, pendingTopUp.note);
    setPendingTopUp(null);
    setAmount('');
    setNote('Panel recharge');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-topup-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-6 shadow-lg">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h3 id="quick-topup-title" className="text-base font-semibold text-slate-900">
            Add Panel Top-Up
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close top-up modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="topup-amount" className="block text-sm font-medium text-slate-700 mb-1.5">
              Top-Up Amount (PKR)
            </label>
            <input
              id="topup-amount"
              type="number"
              min="1"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 50000"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              autoFocus
              required
            />
          </div>

          <div>
            <label htmlFor="topup-datetime" className="block text-sm font-medium text-slate-700 mb-1.5">
              Date & Time
            </label>
            <input
              id="topup-datetime"
              type="text"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              placeholder="e.g., 18/12.11am"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          <div>
            <label htmlFor="topup-note" className="block text-sm font-medium text-slate-700 mb-1.5">
              Note
            </label>
            <input
              id="topup-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Bank transfer to panel"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
            >
              Save Top-Up
            </button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(pendingTopUp)}
        title="Confirm Panel Top-Up?"
        description={
          pendingTopUp
            ? `Add ${formatPKR(pendingTopUp.amount)} to Panel Top-Up (${pendingTopUp.dateTime})${pendingTopUp.note ? ` · Note: ${pendingTopUp.note}` : ''}?`
            : ''
        }
        confirmLabel="Confirm & Add"
        onCancel={() => setPendingTopUp(null)}
        onConfirm={handleConfirmAdd}
      />
    </div>
  );
}
