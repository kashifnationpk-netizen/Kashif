import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  Phone,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, MonthlyArchiveRecord } from '../types/billing';
import {
  calculateBuyCost,
  formatPKR,
  generateCsv,
  getCallHref,
  getWhatsAppHref,
  isTopUpOnlyRecord,
} from '../utils/billing';
import { PAYMENT_METHODS } from '../utils/defaults';
import {
  formatDayMonth,
  formatShortDate,
  getAvailableArchiveYears,
  getCalendarYearGrid,
  getOrdinalDay,
  type BillingCycleWindow,
} from '../utils/months';
import { formatActivityTimestamp } from '../utils/activity';
import { downloadTextFile } from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface MonthlyHistoryViewProps {
  archives: MonthlyArchiveRecord[];
  currentCycle: BillingCycleWindow;
  settings: AppSettings;
  onBackToOverview: () => void;
  onOpenCloseMonth: () => void;
  onDeleteArchive: (archiveId: string) => void;
  onToast: (msg: string) => void;
}

export function MonthlyHistoryView({
  archives,
  currentCycle,
  settings,
  onBackToOverview,
  onOpenCloseMonth,
  onDeleteArchive,
  onToast,
}: MonthlyHistoryViewProps) {
  const [selectedYear, setSelectedYear] = useState(currentCycle.year);
  const [selectedArchiveId, setSelectedArchiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] =
    useState<MonthlyArchiveRecord | null>(null);

  const availableYears = useMemo(
    () => getAvailableArchiveYears(archives, currentCycle.year),
    [archives, currentCycle.year]
  );

  const yearGrid = useMemo(
    () => getCalendarYearGrid(archives, selectedYear, currentCycle),
    [archives, selectedYear, currentCycle]
  );

  const sortedArchives = useMemo(
    () => [...archives].sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    [archives]
  );

  const selectedArchive = useMemo(
    () => archives.find((a) => a.id === selectedArchiveId) ?? null,
    [archives, selectedArchiveId]
  );

  const filteredSnapshotCustomers = useMemo(() => {
    if (!selectedArchive) return [];
    const q = search.trim().toLowerCase();
    return selectedArchive.customers.filter((c) => {
      if (isTopUpOnlyRecord(c)) return false;
      if (!q) return true;
      return `${c.connectionId} ${c.name} ${c.phone} ${c.packageName} ${c.collectedBy}`
        .toLowerCase()
        .includes(q);
    });
  }, [selectedArchive, search]);

  const handleExportArchiveCsv = (archive: MonthlyArchiveRecord) => {
    const csv = generateCsv(archive.customers, {
      ...settings,
      mode: archive.mode,
    });
    const safeName = archive.label.toLowerCase().replace(/\s+/g, '-');
    downloadTextFile(
      `netbill-${safeName}-archive.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    onToast(`Downloaded ${archive.label} CSV backup.`);
  };

  if (selectedArchive) {
    const { summary } = selectedArchive;
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => {
                setSelectedArchiveId(null);
                setSearch('');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Month Calendar
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {selectedArchive.label} Archive
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatShortDate(selectedArchive.startDate)} →{' '}
              {formatShortDate(selectedArchive.expiryDate)}
              <span aria-hidden="true" className="mx-1.5">·</span>
              Closed by {selectedArchive.closedBy} on{' '}
              {formatActivityTimestamp(selectedArchive.closedAt)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExportArchiveCsv(selectedArchive)}
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteTarget(selectedArchive)}
              className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 text-rose-700 text-xs font-medium hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Total Paid</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
              {formatPKR(summary.totalCollected)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {summary.billing.paid.count} paid rows
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Total Pending</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-amber-700 mt-1">
              {formatPKR(summary.totalPending)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {summary.billing.pending.count} pending rows
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Used Buy Cost</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {formatPKR(summary.panel.usedBuyCost)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Top-Up +{formatPKR(summary.panel.totalTopUp)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Closing Panel Balance</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {formatPKR(selectedArchive.closingBalance)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Opened {formatPKR(selectedArchive.openingBalance)}
            </p>
          </div>
        </section>

        {/* Methods & Partner Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="bg-white border border-slate-200 rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Payment Methods
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {PAYMENT_METHODS.map((method) => (
                <div
                  key={method}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <p className="text-xs text-slate-500">{method}</p>
                  <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatPKR(summary.methods[method]?.amount ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {summary.methods[method]?.count ?? 0}{' '}
                    {(summary.methods[method]?.count ?? 0) === 1 ? 'user' : 'users'}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              {selectedArchive.mode === 'partnership'
                ? 'Partner Collection'
                : 'Total Collection'}
            </h2>
            {selectedArchive.mode === 'partnership' ? (
              <div className="space-y-2.5">
                {summary.partners.map((p) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {p.usersCount} users
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold font-mono tabular-nums text-emerald-700">
                        {formatPKR(p.collected)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-amber-700">
                        Pending {formatPKR(p.pending)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-500">Collected in cycle</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                  {formatPKR(summary.totalCollected)}
                </p>
                <p className="text-xs font-mono tabular-nums text-amber-700 mt-1">
                  Pending {formatPKR(summary.totalPending)}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Read-only Archived Customers */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Saved Customers ({filteredSnapshotCustomers.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Read-only snapshot preserved from {selectedArchive.label}.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, name, phone..."
                className="w-full min-h-[38px] pl-9 pr-8 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredSnapshotCustomers.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No saved customer rows match your search.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSnapshotCustomers.map((c) => {
                const cost = calculateBuyCost(c.packageName, c.type, settings.packages);
                const callHref = getCallHref(c.phone);
                const waHref = getWhatsAppHref(
                  c.phone,
                  c.pending > 0
                    ? `Assalam-o-Alaikum ${c.name}, your pending balance for ${selectedArchive.label} is ${formatPKR(c.pending)}.`
                    : undefined
                );
                return (
                  <div
                    key={c.uid}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {c.name}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          ({c.connectionId})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.packageName || '—'} · {c.type} · {c.method && !(c.paid === 0 && c.method === 'Cash') ? c.method : '—'}
                        {selectedArchive.mode === 'partnership' && c.collectedBy
                          ? ` · ${c.collectedBy}`
                          : ''}
                        {' · '}Buy Cost {formatPKR(cost)}
                      </p>
                      {c.phone && (
                        <div className="flex items-center gap-3 mt-1.5 text-xs">
                          <a
                            href={callHref}
                            className="inline-flex items-center gap-1 font-mono text-slate-600 hover:text-slate-900"
                          >
                            <Phone className="w-3 h-3" />
                            {c.phone}
                          </a>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp
                          </a>
                        </div>
                      )}
                    </div>
                    <div className="flex sm:flex-col sm:items-end gap-3 sm:gap-0.5 shrink-0 font-mono tabular-nums text-xs">
                      <span className="font-semibold text-emerald-700">
                        Paid {formatPKR(c.paid)}
                      </span>
                      <span
                        className={
                          c.pending > 0
                            ? 'font-semibold text-amber-700'
                            : 'text-slate-400'
                        }
                      >
                        Pending {formatPKR(c.pending)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <ConfirmDialog
          open={Boolean(confirmDeleteTarget)}
          title={`Delete ${confirmDeleteTarget?.label ?? ''} Archive?`}
          description="This permanently removes this saved month snapshot from history. Current active customers are not affected."
          confirmLabel="Delete Archive"
          destructive
          onCancel={() => setConfirmDeleteTarget(null)}
          onConfirm={() => {
            if (confirmDeleteTarget) {
              onDeleteArchive(confirmDeleteTarget.id);
              setSelectedArchiveId(null);
            }
            setConfirmDeleteTarget(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToOverview}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Overview
          </button>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Month History & Calendar
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Expiry rule: {getOrdinalDay(currentCycle.expiryDay)} of every month ·{' '}
            {archives.length} saved {archives.length === 1 ? 'month' : 'months'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCloseMonth}
          className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <Calendar className="w-4 h-4" />
          Close {currentCycle.label}
        </button>
      </div>

      {/* Year Calendar Grid */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {selectedYear} Billing Calendar
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedYear((y) => y - 1)}
              aria-label="Previous year"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              aria-label="Select year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-mono font-semibold text-slate-800 bg-white"
            >
              {Array.from(new Set([...availableYears, selectedYear]))
                .sort((a, b) => b - a)
                .map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() => setSelectedYear((y) => y + 1)}
              aria-label="Next year"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {yearGrid.map((cell) => {
            const isClosed = cell.status === 'closed' && cell.primaryArchive;
            const isCurrent = cell.status === 'current';
            return (
              <button
                key={cell.monthIndex}
                type="button"
                disabled={!isClosed && !isCurrent}
                onClick={() => {
                  if (cell.primaryArchive) {
                    setSelectedArchiveId(cell.primaryArchive.id);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  } else if (isCurrent) {
                    onBackToOverview();
                  }
                }}
                className={`text-left p-3 rounded-xl border transition-colors min-h-[82px] flex flex-col justify-between ${
                  isClosed
                    ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer'
                    : isCurrent
                      ? 'border-slate-900 bg-slate-50 hover:bg-slate-100 cursor-pointer'
                      : 'border-slate-100 bg-slate-50/50 text-slate-400 cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold text-slate-900">
                    {cell.shortName}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {formatDayMonth(cell.expiryDate)}
                  </span>
                </div>

                {isClosed && cell.primaryArchive ? (
                  <div className="mt-1.5">
                    <p className="text-[10px] font-medium text-emerald-700">
                      Closed{cell.archives.length > 1 ? ` (${cell.archives.length})` : ''}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums font-semibold text-slate-900 truncate">
                      {formatPKR(cell.primaryArchive.summary.totalCollected)}
                    </p>
                  </div>
                ) : isCurrent ? (
                  <div className="mt-1.5">
                    <p className="text-[10px] font-semibold text-slate-900">
                      Active
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {currentCycle.isDueToday
                        ? 'Due today'
                        : `${currentCycle.daysLeft}d left`}
                    </p>
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 mt-1.5">—</p>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Months List */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Saved Months List
        </h2>

        {sortedArchives.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              No closed months saved yet
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              When your billing cycle ends on the{' '}
              {getOrdinalDay(currentCycle.expiryDay)}, tap{' '}
              <strong className="text-slate-700">Close {currentCycle.label}</strong>{' '}
              to preserve every customer record and panel balance safely here.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {sortedArchives.map((archive) => (
              <div
                key={archive.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {archive.label}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      {formatDayMonth(archive.startDate)} →{' '}
                      {formatDayMonth(archive.expiryDate)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    Paid {formatPKR(archive.summary.totalCollected)} · Pending{' '}
                    {formatPKR(archive.summary.totalPending)} · Balance{' '}
                    {formatPKR(archive.closingBalance)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {archive.summary.totalUsers} connections · Closed by{' '}
                    {archive.closedBy} on{' '}
                    {formatActivityTimestamp(archive.closedAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleExportArchiveCsv(archive)}
                    aria-label={`Export ${archive.label} CSV`}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedArchiveId(archive.id);
                      window.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
