import React, { useEffect, useState } from 'react';
import { X, Trash2, CheckCircle2, Clock } from 'lucide-react';
import type {
  AppSettings,
  CustomerRecord,
  CustomerType,
  PaymentMethod,
} from '../types/billing';
import {
  calculateBuyCost,
  cleanPhoneDisplay,
  formatPKR,
  formatShortDateTime,
} from '../utils/billing';
import { CUSTOMER_TYPES, PAYMENT_METHODS } from '../utils/defaults';
import { DeleteCustomerModal } from './DeleteCustomerModal';

interface CustomerFormSheetProps {
  open: boolean;
  customer: CustomerRecord | null;
  settings: AppSettings;
  onClose: () => void;
  onSave: (record: Omit<CustomerRecord, 'uid' | 'createdAt'>, existingUid?: string) => void;
  onDelete: (uid: string) => void;
  onRequestMarkPaid: (customer: CustomerRecord) => void;
}

export function CustomerFormSheet({
  open,
  customer,
  settings,
  onClose,
  onSave,
  onDelete,
  onRequestMarkPaid,
}: CustomerFormSheetProps) {
  const defaultPkg = settings.packages[0]?.name ?? 'Eco-10';
  const defaultPartner = settings.partners[0]?.name ?? '';

  const [connectionId, setConnectionId] = useState('');
  const [name, setName] = useState('');
  const [packageName, setPackageName] = useState(defaultPkg);
  const [paid, setPaid] = useState('0');
  const [pending, setPending] = useState('0');
  const [method, setMethod] = useState<PaymentMethod>('Easypaisa');
  const [collectedBy, setCollectedBy] = useState(defaultPartner);
  const [type, setType] = useState<CustomerType>('Regular');
  const [dateTime, setDateTime] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [topUp, setTopUp] = useState('0');
  const [error, setError] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setDeleteModalOpen(false);

    if (customer) {
      setConnectionId(customer.connectionId);
      setName(customer.name);
      setPackageName(customer.packageName || defaultPkg);
      setPaid(String(customer.paid ?? 0));
      setPending(String(customer.pending ?? 0));
      setMethod(customer.method || 'Easypaisa');
      setCollectedBy(customer.collectedBy || defaultPartner);
      setType(customer.type || 'Regular');
      setDateTime(customer.dateTime || '');
      setPhone(cleanPhoneDisplay(customer.phone));
      setNote(customer.note || '');
      setTopUp(String(customer.topUp ?? 0));
    } else {
      setConnectionId('');
      setName('');
      setPackageName(defaultPkg);
      setPaid('0');
      setPending('0');
      setMethod('Easypaisa');
      setCollectedBy(defaultPartner);
      setType('Regular');
      setDateTime(formatShortDateTime());
      setPhone('');
      setNote('');
      setTopUp('0');
    }
  }, [open, customer, defaultPkg, defaultPartner]);

  if (!open) return null;

  const autoBuyCost = calculateBuyCost(packageName, type, settings.packages);
  const pendingNum = Math.max(0, Number(pending) || 0);
  const paidNum = Math.max(0, Number(paid) || 0);

  const handleMarkPaidNow = () => {
    if (!customer || pendingNum <= 0) return;
    onClose();
    onRequestMarkPaid({
      ...customer,
      paid: paidNum,
      pending: pendingNum,
      method,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = connectionId.trim();
    const trimmedName = name.trim();
    const topUpNum = Math.max(0, Number(topUp) || 0);

    if (!trimmedId && !trimmedName && topUpNum === 0) {
      setError('Please enter at least a Connection ID and Name.');
      return;
    }

    if (!trimmedName) {
      setError('Customer Name is required.');
      return;
    }

    if (!trimmedId) {
      setError('Connection ID is required (e.g., 1-bl or kashif-home).');
      return;
    }

    onSave(
      {
        connectionId: trimmedId,
        name: trimmedName,
        packageName: packageName.trim(),
        paid: paidNum,
        pending: pendingNum,
        method,
        collectedBy: settings.mode === 'partnership' ? collectedBy : '',
        type,
        dateTime: dateTime.trim(),
        phone: cleanPhoneDisplay(phone),
        note: note.trim(),
        topUp: topUpNum,
      },
      customer?.uid
    );
    onClose();
  };

  // Ensure existing package stays selectable even if renamed later in settings
  const hasCurrentPkg = settings.packages.some(
    (p) => p.name.toLowerCase() === packageName.trim().toLowerCase()
  );

  // Ensure existing partner stays selectable in partnership mode
  const hasCurrentPartner = settings.partners.some(
    (p) => p.name.toLowerCase() === collectedBy.trim().toLowerCase()
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-form-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-3 pb-4 sm:py-4 border-b border-slate-100 shrink-0">
          <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="customer-form-title" className="text-lg font-semibold text-slate-900">
                {customer ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto Buy Cost: <span className="font-mono tabular-nums font-medium text-slate-800">{formatPKR(autoBuyCost)}</span>
                {type === 'Free' && ' (Free connection)'}
                {customer?.lastModifiedBy && (
                  <>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>Last edited by {customer.lastModifiedBy}</span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close form"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form id="customer-edit-form" onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4 flex-1">
          {/* Quick Mark Paid banner inside Edit mode when pending > 0 */}
          {customer && pendingNum > 0 && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200/80">
              <div>
                <p className="text-xs font-medium text-amber-800">Pending Payment Due</p>
                <p className="text-sm font-semibold text-amber-900 font-mono tabular-nums">
                  {formatPKR(pendingNum)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleMarkPaidNow}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                Move Pending to Paid
              </button>
            </div>
          )}

          {/* Row 1: ID + Name */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label htmlFor="cf-id" className="block text-xs font-medium text-slate-700 mb-1">
                ID
              </label>
              <input
                id="cf-id"
                type="text"
                value={connectionId}
                onChange={(e) => setConnectionId(e.target.value)}
                placeholder="e.g., 1-bl"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                required
              />
            </div>
            <div className="sm:col-span-8">
              <label htmlFor="cf-name" className="block text-xs font-medium text-slate-700 mb-1">
                Names (Customer Full Name)
              </label>
              <input
                id="cf-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Muhammad Bilal"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                required
              />
            </div>
          </div>

          {/* Row 2: Package + Type */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cf-package" className="block text-xs font-medium text-slate-700 mb-1">
                Package
              </label>
              <select
                id="cf-package"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              >
                {settings.packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.name}>
                    {pkg.name} ({pkg.buyCost})
                  </option>
                ))}
                {packageName && !hasCurrentPkg && (
                  <option value={packageName}>{packageName}</option>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="cf-type" className="block text-xs font-medium text-slate-700 mb-1">
                Type
              </label>
              <select
                id="cf-type"
                value={type}
                onChange={(e) => setType(e.target.value as CustomerType)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              >
                {CUSTOMER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Paid + Pending */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cf-paid" className="block text-xs font-medium text-slate-700 mb-1">
                Paid (PKR)
              </label>
              <input
                id="cf-paid"
                type="number"
                min="0"
                inputMode="numeric"
                value={paid}
                onChange={(e) => setPaid(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-emerald-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>

            <div>
              <label htmlFor="cf-pending" className="block text-xs font-medium text-slate-700 mb-1">
                Pending (PKR)
              </label>
              <input
                id="cf-pending"
                type="number"
                min="0"
                inputMode="numeric"
                value={pending}
                onChange={(e) => setPending(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-amber-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          </div>

          {/* Row 4: Method + Collected By (conditional on Partnership mode) */}
          <div className={`grid gap-3 ${settings.mode === 'partnership' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label htmlFor="cf-method" className="block text-xs font-medium text-slate-700 mb-1">
                Method
              </label>
              <select
                id="cf-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {settings.mode === 'partnership' && (
              <div>
                <label htmlFor="cf-partner" className="block text-xs font-medium text-slate-700 mb-1">
                  Collected By
                </label>
                <select
                  id="cf-partner"
                  value={collectedBy}
                  onChange={(e) => setCollectedBy(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                >
                  {settings.partners.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {collectedBy && !hasCurrentPartner && (
                    <option value={collectedBy}>{collectedBy}</option>
                  )}
                </select>
              </div>
            )}
          </div>

          {/* Row 5: Phone (text so leading 0 stays) + Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cf-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Numbers (Mobile — text format)
              </label>
              <input
                id="cf-phone"
                type="text"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03091756055"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>

            <div>
              <label htmlFor="cf-datetime" className="block text-xs font-medium text-slate-700 mb-1">
                Date & Time
              </label>
              <div className="flex gap-1.5">
                <input
                  id="cf-datetime"
                  type="text"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  placeholder="8/10.9am J"
                  className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setDateTime(formatShortDateTime())}
                  aria-label="Stamp current date and time"
                  title="Stamp current date & time"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <Clock className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Row 6: Auto Buy Cost Readout + Top-Up */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cf-buycost" className="block text-xs font-medium text-slate-700 mb-1">
                Buy Cost (Auto)
              </label>
              <input
                id="cf-buycost"
                type="text"
                readOnly
                value={formatPKR(autoBuyCost)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-100 bg-slate-50 text-sm font-mono tabular-nums text-slate-700"
              />
            </div>
            <div>
              <label htmlFor="cf-topup" className="block text-xs font-medium text-slate-700 mb-1">
                Top-Up (Panel PKR)
              </label>
              <input
                id="cf-topup"
                type="number"
                min="0"
                inputMode="numeric"
                value={topUp}
                onChange={(e) => setTopUp(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          </div>

          {/* Row 7: Note */}
          <div>
            <label htmlFor="cf-note" className="block text-xs font-medium text-slate-700 mb-1">
              Note
            </label>
            <textarea
              id="cf-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Extra details, landmark, promise date..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-rose-600 font-medium" role="alert">
              {error}
            </p>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 pb-safe">
          {customer ? (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              aria-label="Delete customer"
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            form="customer-edit-form"
            className="min-h-[44px] px-6 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {customer ? 'Save Changes' : 'Save Customer'}
          </button>
        </div>
      </div>

      <DeleteCustomerModal
        customer={deleteModalOpen ? customer : null}
        onClose={() => setDeleteModalOpen(false)}
        onConfirmDelete={(uid) => {
          setDeleteModalOpen(false);
          onDelete(uid);
          onClose();
        }}
      />
    </div>
  );
}
