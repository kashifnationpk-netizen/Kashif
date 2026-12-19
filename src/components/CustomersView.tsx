import React from 'react';
import {
  Search,
  Plus,
  Phone,
  MessageCircle,
  X,
  RotateCcw,
} from 'lucide-react';
import type {
  AppSettings,
  CustomerFilterState,
  CustomerRecord,
  PaymentMethod,
  StatusFilter,
} from '../types/billing';
import {
  calculateBuyCost,
  cleanPhoneDisplay,
  formatPKR,
  getCallHref,
  getWhatsAppHref,
} from '../utils/billing';
import { PAYMENT_METHODS } from '../utils/defaults';

interface CustomersViewProps {
  customers: CustomerRecord[];
  totalCount: number;
  settings: AppSettings;
  filters: CustomerFilterState;
  onFiltersChange: (next: CustomerFilterState) => void;
  onResetFilters: () => void;
  onOpenAdd: () => void;
  onEditCustomer: (customer: CustomerRecord) => void;
  onMarkPaid: (customer: CustomerRecord) => void;
}

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Pending', label: 'Pending' },
  { value: 'New', label: 'New' },
  { value: 'Change', label: 'Change' },
  { value: 'Free', label: 'Free' },
];

export function CustomersView({
  customers,
  totalCount,
  settings,
  filters,
  onFiltersChange,
  onResetFilters,
  onOpenAdd,
  onEditCustomer,
  onMarkPaid,
}: CustomersViewProps) {
  const isPartnership = settings.mode === 'partnership';
  const hasActiveFilter =
    Boolean(filters.search.trim()) ||
    filters.status !== 'all' ||
    filters.method !== 'all' ||
    (isPartnership && filters.partner !== 'all');

  const filteredPaidTotal = customers.reduce((sum, c) => sum + (c.paid || 0), 0);
  const filteredPendingTotal = customers.reduce((sum, c) => sum + (c.pending || 0), 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="whitespace-nowrap">Showing {customers.length} of {totalCount}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700 whitespace-nowrap">
              Paid {formatPKR(filteredPaidTotal)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-amber-700 whitespace-nowrap">
              Pending {formatPKR(filteredPendingTotal)}
            </span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Customers
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenAdd}
          className="hidden sm:inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search by ID, name, or mobile number"
              value={filters.search}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder="Search by ID, Name, or Mobile (e.g. 0309)..."
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, search: '' })}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Method + Partner (Partnership only) + Sort */}
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <select
              aria-label="Filter by payment method"
              value={filters.method}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  method: e.target.value as 'all' | PaymentMethod,
                })
              }
              className="flex-1 sm:flex-none min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              <option value="all">All Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            {isPartnership && (
              <select
                aria-label="Filter by partner"
                data-testid="partner-filter-select"
                value={filters.partner}
                onChange={(e) =>
                  onFiltersChange({ ...filters, partner: e.target.value })
                }
                className="flex-1 sm:flex-none min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="all">All Partners</option>
                {settings.partners.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Sort customers"
              value={filters.sortBy}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  sortBy: e.target.value as CustomerFilterState['sortBy'],
                })
              }
              className="flex-1 sm:flex-none min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              <option value="default">Sheet Order</option>
              <option value="pending-desc">Highest Pending</option>
              <option value="paid-desc">Highest Paid</option>
              <option value="name">Name (A–Z)</option>
              <option value="id">ID</option>
            </select>
          </div>
        </div>

        {/* Interactive Status Segmented Filter Tabs */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-6 sm:flex sm:items-center gap-0.5 sm:gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
            {STATUS_TABS.map((tab) => {
              const active = filters.status === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, status: tab.value })}
                  className={`min-h-[36px] px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {customers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-base font-medium text-slate-900">
            {hasActiveFilter ? 'No matching customers' : 'No customers yet'}
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {hasActiveFilter
              ? 'Try clearing your search or changing the active filters.'
              : 'Add your first internet connection customer or import from Google Sheets.'}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Clear Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdd}
              className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
            >
              Add First Customer
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Card List View (< md) */}
          <div className="md:hidden space-y-2.5">
            {customers.map((c) => {
              const buyCost = calculateBuyCost(c.packageName, c.type, settings.packages);
              const phoneStr = cleanPhoneDisplay(c.phone);
              const waMsg =
                c.pending > 0
                  ? `Assalam o Alaikum ${c.name}, aapka internet package (${c.packageName}) ka bill ${formatPKR(c.pending)} pending hai. Shukriya — ${settings.businessName}`
                  : `Assalam o Alaikum ${c.name}, ${settings.businessName} se rabta kar rahe hain.`;

              return (
                <article
                  key={c.uid}
                  className="bg-white border border-slate-200 rounded-2xl p-4"
                >
                  <button
                    type="button"
                    onClick={() => onEditCustomer(c)}
                    className="w-full text-left cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {c.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono text-slate-600">{c.connectionId}</span>
                          {c.packageName && (
                            <>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span>{c.packageName}</span>
                            </>
                          )}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{c.type}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {c.pending > 0 ? (
                          <p className="text-sm font-semibold font-mono tabular-nums text-amber-700">
                            Pending {formatPKR(c.pending)}
                          </p>
                        ) : c.type === 'Free' && c.paid === 0 ? (
                          <p className="text-sm font-medium font-mono tabular-nums text-slate-500">
                            Free · Rs 0
                          </p>
                        ) : (
                          <p className="text-sm font-semibold font-mono tabular-nums text-emerald-700">
                            Paid {formatPKR(c.paid)}
                          </p>
                        )}
                        {c.pending > 0 && c.paid > 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-emerald-700">
                            Paid {formatPKR(c.paid)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span>{c.method}</span>
                      {isPartnership && c.collectedBy && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{c.collectedBy}</span>
                        </>
                      )}
                      {c.dateTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{c.dateTime}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Cost {formatPKR(buyCost)}</span>
                      {c.topUp > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-emerald-700">
                            Top-Up {formatPKR(c.topUp)}
                          </span>
                        </>
                      )}
                    </div>

                    {c.note && (
                      <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                        {c.note}
                      </p>
                    )}

                    {c.lastModifiedBy && (
                      <p className="text-[11px] text-slate-400 mt-1">
                        Updated by {c.lastModifiedBy}
                      </p>
                    )}
                  </button>

                  {/* Action row: Phone Call, WhatsApp, Mark Paid / Edit */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {phoneStr ? (
                        <>
                          <a
                            href={getCallHref(phoneStr)}
                            aria-label={`Call ${c.name} at ${phoneStr}`}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-mono tabular-nums text-slate-700 hover:bg-slate-50"
                          >
                            <Phone className="w-3.5 h-3.5 text-slate-500" />
                            <span>{phoneStr}</span>
                          </a>
                          <a
                            href={getWhatsAppHref(phoneStr, waMsg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${c.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-emerald-700 hover:bg-emerald-50 shrink-0"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">No phone</span>
                      )}
                    </div>

                    {c.pending > 0 ? (
                      <button
                        type="button"
                        onClick={() => onMarkPaid(c)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEditCustomer(c)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Spreadsheet Table View (md+) */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                    <th className="py-2.5 px-2.5">ID</th>
                    <th className="py-2.5 px-2.5">Names</th>
                    <th className="py-2.5 px-2.5">Package</th>
                    <th className="py-2.5 px-2 text-right">Paid</th>
                    <th className="py-2.5 px-2 text-right">Pending</th>
                    <th className="py-2.5 px-2">Method</th>
                    {isPartnership && <th className="py-2.5 px-2">By</th>}
                    <th className="py-2.5 px-2">Type</th>
                    <th className="py-2.5 px-2">Date</th>
                    <th className="py-2.5 px-2.5">Numbers</th>
                    <th className="py-2.5 px-2 text-right">Cost</th>
                    <th className="py-2.5 px-2">Note</th>
                    <th className="py-2.5 px-2 text-right">Top-Up</th>
                    <th className="py-2.5 px-2.5 text-right sticky right-0 bg-slate-50/95 border-l border-slate-200/70">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {customers.map((c) => {
                    const buyCost = calculateBuyCost(c.packageName, c.type, settings.packages);
                    const phoneStr = cleanPhoneDisplay(c.phone);
                    const waMsg =
                      c.pending > 0
                        ? `Assalam o Alaikum ${c.name}, aapka internet package (${c.packageName}) ka bill ${formatPKR(c.pending)} pending hai. Shukriya — ${settings.businessName}`
                        : `Assalam o Alaikum ${c.name}, ${settings.businessName} se rabta kar rahe hain.`;

                    return (
                      <tr
                        key={c.uid}
                        onClick={() => onEditCustomer(c)}
                        className="group hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap max-w-[96px] truncate" title={c.connectionId}>
                          {c.connectionId}
                        </td>
                        <td className="py-2.5 px-2.5 font-medium text-slate-900 whitespace-nowrap max-w-[140px] truncate" title={c.name}>
                          {c.name}
                        </td>
                        <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">
                          {c.packageName || '—'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700 font-medium whitespace-nowrap">
                          {c.paid > 0 ? c.paid.toLocaleString('en-PK') : '0'}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            c.pending > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'
                          }`}
                        >
                          {c.pending > 0 ? c.pending.toLocaleString('en-PK') : '0'}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">
                          {c.method}
                        </td>
                        {isPartnership && (
                          <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">
                            {c.collectedBy || '—'}
                          </td>
                        )}
                        <td
                          className={`py-2.5 px-2 whitespace-nowrap font-medium ${
                            c.type === 'New'
                              ? 'text-sky-700'
                              : c.type === 'Free'
                                ? 'text-slate-400'
                                : 'text-slate-700'
                          }`}
                        >
                          {c.type}
                        </td>
                        <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap text-[11px]">
                          {c.dateTime || '—'}
                        </td>
                        <td
                          className="py-2.5 px-2.5 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {phoneStr ? (
                            <div className="flex items-center gap-1">
                              <a
                                href={getCallHref(phoneStr)}
                                className="font-mono tabular-nums text-[11px] text-slate-700 hover:text-slate-900 hover:underline"
                                title={`Call ${phoneStr}`}
                              >
                                {phoneStr}
                              </a>
                              <a
                                href={getWhatsAppHref(phoneStr, waMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp ${c.name}`}
                                className="p-1 rounded-md text-emerald-700 hover:bg-emerald-50"
                                title="Open WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {buyCost.toLocaleString('en-PK')}
                        </td>
                        <td className="py-2.5 px-2 text-slate-500 max-w-[110px] truncate" title={c.note}>
                          {c.note || '—'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {c.topUp > 0 ? c.topUp.toLocaleString('en-PK') : '0'}
                        </td>
                        <td
                          className="py-2.5 px-2.5 text-right whitespace-nowrap sticky right-0 bg-white group-hover:bg-slate-50 border-l border-slate-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {c.pending > 0 ? (
                            <button
                              type="button"
                              onClick={() => onMarkPaid(c)}
                              className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEditCustomer(c)}
                              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 text-slate-600 text-[11px] font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
