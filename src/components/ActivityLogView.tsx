import React, { useMemo, useState } from 'react';
import { Search, X, RotateCcw } from 'lucide-react';
import type { ActivityAction, ActivityLogEntry, ActorInfo, AppSettings } from '../types/billing';
import {
  formatActivityActionLabel,
  formatActivityTimestamp,
} from '../utils/activity';

type ActivityCategory = 'all' | 'payments' | 'customers' | 'deletes' | 'team';

interface ActivityLogViewProps {
  entries: ActivityLogEntry[];
  settings: AppSettings;
  currentActor: ActorInfo;
  isGoogleSignedIn: boolean;
  onChangeLocalActor: (name: string) => void;
}

const CATEGORY_TABS: Array<{ id: ActivityCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'payments', label: 'Payments' },
  { id: 'customers', label: 'Edits' },
  { id: 'deletes', label: 'Deletes' },
  { id: 'team', label: 'Team' },
];

function matchesCategory(action: ActivityAction, category: ActivityCategory): boolean {
  if (category === 'all') return true;
  if (category === 'payments') return action === 'mark_paid' || action === 'add_topup';
  if (category === 'customers') {
    return (
      action === 'add_customer' ||
      action === 'edit_customer' ||
      action === 'import_data'
    );
  }
  if (category === 'deletes') {
    return (
      action === 'delete_customer' ||
      action === 'clear_data' ||
      action === 'delete_archive'
    );
  }
  if (category === 'team') {
    return (
      action === 'share_access' ||
      action === 'revoke_access' ||
      action === 'update_settings' ||
      action === 'update_packages' ||
      action === 'update_partners' ||
      action === 'update_opening_balance' ||
      action === 'restore_backup' ||
      action === 'sync_push' ||
      action === 'sync_pull' ||
      action === 'close_month'
    );
  }
  return true;
}

function getActionTone(action: ActivityAction): string {
  if (action === 'mark_paid' || action === 'add_topup' || action === 'close_month') {
    return 'text-emerald-700';
  }
  if (
    action === 'delete_customer' ||
    action === 'clear_data' ||
    action === 'revoke_access' ||
    action === 'delete_archive'
  ) {
    return 'text-rose-700';
  }
  if (action === 'add_customer' || action === 'share_access') return 'text-sky-700';
  return 'text-slate-700';
}

export function ActivityLogView({
  entries,
  settings,
  currentActor,
  isGoogleSignedIn,
  onChangeLocalActor,
}: ActivityLogViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('all');
  const [actorFilter, setActorFilter] = useState('all');

  const uniqueActors = useMemo(() => {
    const names = new Set<string>();
    entries.forEach((e) => {
      if (e.actorName) names.add(e.actorName);
    });
    return Array.from(names).sort();
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (!matchesCategory(e.action, category)) return false;
      if (actorFilter !== 'all' && e.actorName !== actorFilter) return false;
      if (q) {
        const hay = `${e.actorName} ${e.actorEmail ?? ''} ${e.target} ${e.details} ${formatActivityActionLabel(e.action)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, category, actorFilter, search]);

  const hasFilters = Boolean(search.trim()) || category !== 'all' || actorFilter !== 'all';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {entries.length} logged {entries.length === 1 ? 'change' : 'changes'}
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>Acting as {currentActor.name}</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Activity Log
          </h1>
        </div>

        {/* Allow selecting local partner identity when not signed in with Google */}
        {!isGoogleSignedIn && settings.mode === 'partnership' && (
          <div className="flex items-center gap-2">
            <label htmlFor="acting-partner-select" className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Acting as:
            </label>
            <select
              id="acting-partner-select"
              value={currentActor.name}
              onChange={(e) => onChangeLocalActor(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {settings.partners.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search activity log"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner, customer, or change..."
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by partner who made changes"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          >
            <option value="all">All Partners</option>
            {uniqueActors.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-5 sm:flex sm:items-center gap-0.5 sm:gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[36px] px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap text-center transition-colors cursor-pointer ${
                  category === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('all');
                setActorFilter('all');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Activity Feed */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-base font-medium text-slate-900">
            {entries.length === 0 ? 'No changes recorded yet' : 'No matching activity'}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {entries.length === 0
              ? 'Every time you or a partner adds, edits, marks paid, deletes, or changes settings, it will appear here with their name and time.'
              : 'Try clearing your search or selecting All categories.'}
          </p>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {filteredEntries.map((entry) => (
            <article key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                  <span className={`font-semibold ${getActionTone(entry.action)}`}>
                    {formatActivityActionLabel(entry.action)}
                  </span>
                  {entry.target && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-medium text-slate-900">{entry.target}</span>
                    </>
                  )}
                </div>

                {entry.details && (
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {entry.details}
                  </p>
                )}

                <p className="text-xs text-slate-400 mt-1.5">
                  By <span className="font-medium text-slate-700">{entry.actorName}</span>
                  {entry.actorEmail && (
                    <span className="text-slate-400"> ({entry.actorEmail})</span>
                  )}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>
                    {entry.actorRole === 'owner'
                      ? 'Primary Owner'
                      : entry.actorRole === 'partner'
                        ? 'Partner'
                        : 'Local'}
                  </span>
                </p>
              </div>

              <time
                dateTime={entry.timestamp}
                className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0"
              >
                {formatActivityTimestamp(entry.timestamp)}
              </time>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
