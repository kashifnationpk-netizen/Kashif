import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Pencil,
  Phone,
  Plus,
  MessageCircle,
  Calendar,
} from 'lucide-react';
import type {
  AppSettings,
  CustomerRecord,
  DashboardSummary,
  PaymentMethod,
  StatusFilter,
} from '../types/billing';
import {
  calculateBuyCost,
  formatPKR,
  getCallHref,
  getWhatsAppHref,
  isTopUpOnlyRecord,
} from '../utils/billing';
import { PAYMENT_METHODS } from '../utils/defaults';

import {
  formatDayMonth,
  getOrdinalDay,
  type BillingCycleWindow,
} from '../utils/months';
import { ConfirmDialog } from './ConfirmDialog';

interface DashboardViewProps {
  summary: DashboardSummary;
  settings: AppSettings;
  customers: CustomerRecord[];
  currentCycle: BillingCycleWindow;
  archivedMonthsCount: number;
  onQuickFilter: (status: StatusFilter, method?: 'all' | PaymentMethod, partner?: string) => void;
  onUpdateOpeningBalance: (val: number) => void;
  onOpenTopUp: () => void;
  onOpenAddCustomer: () => void;
  onEditCustomer: (customer: CustomerRecord) => void;
  onMarkPaid: (customer: CustomerRecord) => void;
  onViewAllCustomers: () => void;
  onOpenMonthHistory: () => void;
  onOpenCloseMonth: () => void;
}

export function DashboardView({
  summary,
  settings,
  customers,
  currentCycle,
  archivedMonthsCount,
  onQuickFilter,
  onUpdateOpeningBalance,
  onOpenTopUp,
  onOpenAddCustomer,
  onEditCustomer,
  onMarkPaid,
  onViewAllCustomers,
  onOpenMonthHistory,
  onOpenCloseMonth,
}: DashboardViewProps) {
  const [editingOpening, setEditingOpening] = useState(false);
  const [openingDraft, setOpeningDraft] = useState(String(summary.panel.openingBalance));
  const [pendingOpening, setPendingOpening] = useState<number | null>(null);

  const saveOpening = () => {
    const val = Number(openingDraft.replace(/,/g, ''));
    if (Number.isFinite(val) && val >= 0) {
      if (val !== summary.panel.openingBalance) {
        setPendingOpening(val);
      } else {
        setEditingOpening(false);
      }
    } else {
      setEditingOpening(false);
    }
  };

  const confirmOpeningBalance = () => {
    if (pendingOpening !== null) {
      onUpdateOpeningBalance(pendingOpening);
      setPendingOpening(null);
    }
    setEditingOpening(false);
  };

  const pendingCustomers = customers
    .filter((c) => !isTopUpOnlyRecord(c) && c.pending > 0)
    .sort((a, b) => b.pending - a.pending)
    .slice(0, 5);

  const totalBilled = summary.totalCollected + summary.totalPending;
  const collectionPercent =
    totalBilled > 0 ? Math.round((summary.totalCollected / totalBilled) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Page Intro Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {settings.mode === 'partnership' ? 'Partnership Mode' : 'Single Owner Mode'}
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{summary.totalUsers} active connections</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            {settings.businessName} Overview
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenAddCustomer}
          className="hidden sm:inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Billing Cycle & Month-End Bar */}
      <section
        aria-label="Current billing cycle"
        className={`border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          currentCycle.isDueSoon
            ? 'bg-amber-50/70 border-amber-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
            <Calendar className="w-4 h-4 text-slate-700" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {currentCycle.label} Cycle
              <span aria-hidden="true" className="mx-1.5 text-slate-300 font-normal">·</span>
              <span className="font-mono font-medium text-slate-600 text-xs">
                {formatDayMonth(currentCycle.startDate)} → {formatDayMonth(currentCycle.expiryDate)}
              </span>
            </p>
            <p
              className={`text-xs mt-0.5 ${
                currentCycle.isDueSoon ? 'text-amber-800 font-medium' : 'text-slate-500'
              }`}
            >
              {currentCycle.isDueToday
                ? `Expires today (${getOrdinalDay(currentCycle.expiryDay)}) — close month to save archive`
                : `Expires ${getOrdinalDay(currentCycle.expiryDay)} · ${currentCycle.daysLeft} ${currentCycle.daysLeft === 1 ? 'day' : 'days'} left`}
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              <span>
                {archivedMonthsCount} saved {archivedMonthsCount === 1 ? 'month' : 'months'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMonthHistory}
            className="flex-1 sm:flex-none min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Month History
          </button>
          <button
            type="button"
            onClick={onOpenCloseMonth}
            className="flex-1 sm:flex-none min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Close Month
          </button>
        </div>
      </section>

      {/* Top Focal Row: Panel Balance + Collection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Panel Balance Summary */}
        <section
          aria-labelledby="panel-balance-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2
                  id="panel-balance-heading"
                  className="text-xs font-medium text-slate-500"
                >
                  Mojoda Balance (Panel)
                </h2>
                <p
                  data-testid="panel-current-balance"
                  className={`text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums font-mono mt-1 ${
                    summary.panel.currentBalance < 0 ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {formatPKR(summary.panel.currentBalance)}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTopUp}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Top-Up
              </button>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              Opening Balance + Panel Top-Up − Used Buy Cost
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            {/* Opening Balance (Editable) */}
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <span>Opening Balance</span>
                {!editingOpening && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpeningDraft(String(summary.panel.openingBalance));
                      setEditingOpening(true);
                    }}
                    aria-label="Edit opening balance"
                    className="text-slate-400 hover:text-slate-800 p-0.5 rounded cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
              {editingOpening ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    aria-label="Opening balance amount"
                    value={openingDraft}
                    onChange={(e) => setOpeningDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveOpening();
                      if (e.key === 'Escape') setEditingOpening(false);
                    }}
                    className="w-28 min-h-[34px] px-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={saveOpening}
                    aria-label="Save opening balance"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <p className="text-base font-semibold text-slate-900 font-mono tabular-nums">
                  {formatPKR(summary.panel.openingBalance)}
                </p>
              )}
            </div>

            {/* Panel Top-Up */}
            <div>
              <p className="text-xs text-slate-500 mb-1">Panel Top-Up</p>
              <p className="text-base font-semibold text-emerald-700 font-mono tabular-nums">
                + {formatPKR(summary.panel.totalTopUp)}
              </p>
            </div>

            {/* Used Buy Cost */}
            <div>
              <p className="text-xs text-slate-500 mb-1">Used Buy Cost</p>
              <p className="text-base font-semibold text-slate-700 font-mono tabular-nums">
                − {formatPKR(summary.panel.usedBuyCost)}
              </p>
            </div>
          </div>
        </section>

        {/* Solo Total Collection Card OR Partnership Collection Card */}
        {settings.mode === 'solo' ? (
          <section
            aria-labelledby="solo-collection-heading"
            data-testid="solo-collection-card"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between"
          >
            <div>
              <h2
                id="solo-collection-heading"
                className="text-xs font-medium text-slate-500"
              >
                Total Collection
              </h2>
              <p
                data-testid="total-collection-amount"
                className="text-3xl font-semibold tracking-tight text-emerald-700 font-mono tabular-nums mt-1"
              >
                {formatPKR(summary.totalCollected)}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                {summary.billing.paid.count} paid · {summary.billing.pending.count} pending
              </p>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                <span>Collection Progress</span>
                <span className="font-mono tabular-nums font-medium">{collectionPercent}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-slate-900 rounded-full transition-all duration-300"
                  style={{ width: `${collectionPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between mt-3 text-xs">
                <span className="text-slate-500">Remaining Pending</span>
                <span className="font-mono tabular-nums font-semibold text-amber-700">
                  {formatPKR(summary.totalPending)}
                </span>
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-labelledby="partner-collection-heading"
            data-testid="partner-collection-card"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col"
          >
            <div className="flex items-center justify-between mb-3">
              <h2
                id="partner-collection-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Partner Collection
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {formatPKR(summary.totalCollected)} total
              </span>
            </div>

            <div className="divide-y divide-slate-100 flex-1">
              {summary.partners.map((partner) => (
                <button
                  key={partner.name}
                  type="button"
                  onClick={() => onQuickFilter('all', 'all', partner.name)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {partner.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {partner.usersCount} {partner.usersCount === 1 ? 'user' : 'users'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-emerald-700 font-mono tabular-nums">
                      {formatPKR(partner.collected)}
                    </p>
                    <p className="text-xs text-amber-700 font-mono tabular-nums">
                      Pending {formatPKR(partner.pending)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Billing Summary Grid (Paid, Pending, New, Change, Free) */}
      <section aria-labelledby="billing-summary-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="billing-summary-heading" className="text-sm font-semibold text-slate-900">
            Billing Summary
          </h2>
          <span className="text-xs text-slate-500">Tap any box to filter customers</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              label: 'Paid' as const,
              count: summary.billing.paid.count,
              amount: summary.billing.paid.amount,
              tone: 'text-emerald-700',
              sub: 'Received',
            },
            {
              label: 'Pending' as const,
              count: summary.billing.pending.count,
              amount: summary.billing.pending.amount,
              tone: 'text-amber-700',
              sub: 'Remaining due',
            },
            {
              label: 'New' as const,
              count: summary.billing.new.count,
              amount: summary.billing.new.amount,
              tone: 'text-sky-700',
              sub: 'Billed total',
            },
            {
              label: 'Change' as const,
              count: summary.billing.change.count,
              amount: summary.billing.change.amount,
              tone: 'text-slate-800',
              sub: 'Package updated',
            },
            {
              label: 'Free' as const,
              count: summary.billing.free.count,
              amount: summary.billing.free.amount,
              tone: 'text-slate-500',
              sub: 'Buy Cost: 0',
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onQuickFilter(item.label, 'all', 'all')}
              className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer min-h-[96px] flex flex-col justify-between"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{item.label}</span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {item.count} {item.count === 1 ? 'user' : 'users'}
                </span>
              </div>
              <div className="mt-2.5">
                <p className={`text-lg font-semibold font-mono tabular-nums ${item.tone}`}>
                  {formatPKR(item.amount)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Payment Methods Summary */}
      <section aria-labelledby="methods-summary-heading">
        <h2 id="methods-summary-heading" className="text-sm font-semibold text-slate-900 mb-3">
          Payment Methods Summary
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PAYMENT_METHODS.map((method) => {
            const bucket = summary.methods[method];
            return (
              <button
                key={method}
                type="button"
                onClick={() => onQuickFilter('Paid', method, 'all')}
                className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 transition-colors cursor-pointer min-h-[88px] flex flex-col justify-between"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800">{method}</span>
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {bucket.count} {bucket.count === 1 ? 'user' : 'users'}
                  </span>
                </div>
                <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-2">
                  {formatPKR(bucket.amount)}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Pending Dues Action List */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Pending Follow-Ups</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Quickly call, message on WhatsApp, or mark pending payments received
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllCustomers}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 min-h-[36px] px-2.5 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            All Customers
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {pendingCustomers.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-slate-700">All payments are cleared</p>
            <p className="text-xs text-slate-500 mt-1">
              No customers currently have a pending balance.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingCustomers.map((c) => {
              const buyCost = calculateBuyCost(c.packageName, c.type, settings.packages);
              const waMsg = `Assalam o Alaikum ${c.name}, aapka internet package (${c.packageName}) ka bill ${formatPKR(c.pending)} pending hai. Meharbani farma kar payment clear kar dein. Shukriya — ${settings.businessName}`;
              return (
                <div
                  key={c.uid}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onEditCustomer(c)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-slate-900 group-hover:underline">
                        {c.name}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">{c.connectionId}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.packageName || 'No package'}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono">{c.phone || 'No phone'}</span>
                      {settings.mode === 'partnership' && c.collectedBy && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{c.collectedBy}</span>
                        </>
                      )}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono">Cost {formatPKR(buyCost)}</span>
                    </p>
                  </button>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <span className="text-sm font-semibold text-amber-700 font-mono tabular-nums mr-1">
                      {formatPKR(c.pending)}
                    </span>

                    {c.phone && (
                      <>
                        <a
                          href={getCallHref(c.phone)}
                          aria-label={`Call ${c.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <a
                          href={getWhatsAppHref(c.phone, waMsg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${c.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-emerald-700 hover:bg-emerald-50 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onMarkPaid(c)}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Mark Paid
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingOpening !== null}
        title="Update Opening Balance?"
        description={
          pendingOpening !== null
            ? `Change Opening Panel Balance from ${formatPKR(summary.panel.openingBalance)} to ${formatPKR(pendingOpening)}?`
            : ''
        }
        confirmLabel="Confirm Save"
        onCancel={() => {
          setPendingOpening(null);
        }}
        onConfirm={confirmOpeningBalance}
      />
    </div>
  );
}
