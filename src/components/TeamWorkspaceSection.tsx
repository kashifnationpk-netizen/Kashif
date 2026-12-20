import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ActiveWorkspaceSession } from '../services/workspaceSync';
import type { WorkspaceMemberInfo } from '../types/billing';
import { ConfirmDialog } from './ConfirmDialog';

export type CloudSyncStatus = 'offline' | 'connecting' | 'synced' | 'syncing' | 'error';

interface TeamWorkspaceSectionProps {
  session: ActiveWorkspaceSession | null;
  syncStatus: CloudSyncStatus;
  syncMessage?: string | null;
  members: WorkspaceMemberInfo[];
  localCustomerCount: number;
  cloudCustomerCount: number;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onInvitePartner: (name: string, email: string, role: 'editor' | 'viewer') => Promise<void>;
  onUpdateMemberRole: (member: WorkspaceMemberInfo, role: 'editor' | 'viewer') => Promise<void>;
  onRemoveMember: (member: WorkspaceMemberInfo) => Promise<void>;
  onMigrateLocalToCloud: () => Promise<void>;
}

export function TeamWorkspaceSection({
  session,
  syncStatus,
  syncMessage,
  members,
  localCustomerCount,
  cloudCustomerCount,
  onOpenAuth,
  onSignOut,
  onInvitePartner,
  onUpdateMemberRole,
  onRemoveMember,
  onMigrateLocalToCloud,
}: TeamWorkspaceSectionProps) {
  const [partnerName, setPartnerName] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerRole, setPartnerRole] = useState<'editor' | 'viewer'>('editor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<WorkspaceMemberInfo | null>(null);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<{
    name: string;
    email: string;
    role: 'editor' | 'viewer';
  } | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    member: WorkspaceMemberInfo;
    role: 'editor' | 'viewer';
  } | null>(null);
  const [pendingMigrate, setPendingMigrate] = useState(false);

  const isOwner = session?.role === 'owner';

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleanEmail = partnerEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter partner email address.');
      return;
    }
    setPendingInvite({
      name: partnerName.trim() || cleanEmail.split('@')[0],
      email: cleanEmail,
      role: partnerRole,
    });
  };

  const confirmInvite = async () => {
    if (!pendingInvite) return;
    const { name, email, role } = pendingInvite;
    setPendingInvite(null);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await onInvitePartner(name, email, role);
      setNotice(
        `Added ${email}. When they sign in with this email, they will see this shared workspace automatically.`
      );
      setPartnerName('');
      setPartnerEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add partner.');
    } finally {
      setBusy(false);
    }
  };

  const handleMigrate = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await onMigrateLocalToCloud();
      setNotice('Local data uploaded to your cloud workspace.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed.');
    } finally {
      setBusy(false);
    }
  };

  const statusPill = () => {
    switch (syncStatus) {
      case 'synced':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Cloud className="w-3.5 h-3.5" />
            Cloud Synced
          </span>
        );
      case 'syncing':
      case 'connecting':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {syncStatus === 'connecting' ? 'Connecting...' : 'Syncing...'}
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
            <CloudOff className="w-3.5 h-3.5" />
            Sync Issue
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            <CloudOff className="w-3.5 h-3.5" />
            Offline Local Mode
          </span>
        );
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Account, Cloud Sync &amp; Partners
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Sign in with Email &amp; Password for live cloud backup on web and Android. Invite partners by email to share this business workspace.
          </p>
        </div>
        {statusPill()}
      </div>

      {syncMessage && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          {syncMessage}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
          {notice}
        </div>
      )}

      {!session ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                You are working offline (local storage)
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Sign in or create an account to back up your {localCustomerCount} records and invite partners.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In / Register</span>
            </button>
          </div>

          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Invite Partner / Team Member (By Email)
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Sign in above first to unlock this form. After signing in, enter your partner&apos;s email here and choose <strong>Editor (View &amp; Edit)</strong> so they can log in and add/edit entries in your shared account.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In to Invite Partner</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Session Summary */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {session.displayName}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-900 text-white capitalize">
                  <ShieldCheck className="w-3 h-3" />
                  {session.role}
                </span>
                {session.isSharedWorkspace && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                    Shared Workspace
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{session.email}</p>
              {session.isSharedWorkspace && (
                <p className="text-xs text-slate-600 mt-1">
                  Owner: <span className="font-medium">{session.ownerEmail}</span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isOwner && localCustomerCount > 0 && cloudCustomerCount === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingMigrate(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Sync {localCustomerCount} Local Rows</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPendingSignOut(true)}
                data-testid="sign-out-button"
                className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Owner Invite Partner Form */}
          {isOwner && (
            <form
              onSubmit={handleInviteSubmit}
              className="rounded-2xl border border-slate-200 p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Invite Partner / Team Member
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="Partner Name"
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <input
                  type="email"
                  required
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="partner@email.com"
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <select
                  value={partnerRole}
                  onChange={(e) =>
                    setPartnerRole(e.target.value === 'viewer' ? 'viewer' : 'editor')
                  }
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                >
                  <option value="editor">Editor (View &amp; Edit)</option>
                  <option value="viewer">Viewer (Read Only)</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Add Partner Access</span>
                </button>
              </div>
            </form>
          )}

          {/* Members List */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Team Members ({members.length})
            </h3>
            {members.length === 0 ? (
              <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-200 p-3 text-center">
                No invited partners yet. Add a partner email above to share live access.
              </p>
            ) : (
              <div className="space-y-2">
                {members.map((m) => (
                  <div
                    key={m.email}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {m.name}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{m.email}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isOwner ? (
                        <>
                          <select
                            aria-label={`Permission for ${m.email}`}
                            value={m.role}
                            onChange={(e) => {
                              const nextRole =
                                e.target.value === 'viewer' ? 'viewer' : 'editor';
                              if (nextRole !== m.role) {
                                setPendingRoleChange({ member: m, role: nextRole });
                              }
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-slate-50"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setPendingRemove(m)}
                            aria-label={`Remove ${m.email}`}
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 text-rose-600 flex items-center justify-center hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 capitalize">
                          {m.role}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingRemove)}
        title="Remove Partner Access?"
        description={
          pendingRemove
            ? `Remove ${pendingRemove.name} (${pendingRemove.email}) from this shared workspace? They will no longer be able to view or edit records.`
            : ''
        }
        confirmLabel="Remove Partner"
        destructive
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) {
            void onRemoveMember(pendingRemove);
            setPendingRemove(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingInvite)}
        title="Add Partner Access?"
        description={
          pendingInvite
            ? `Give ${pendingInvite.role === 'editor' ? 'Editor (View & Edit)' : 'Viewer (Read Only)'} access to ${pendingInvite.name} (${pendingInvite.email})?`
            : ''
        }
        confirmLabel="Confirm & Add"
        onCancel={() => setPendingInvite(null)}
        onConfirm={() => void confirmInvite()}
      />

      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        title="Update Partner Permission?"
        description={
          pendingRoleChange
            ? `Change ${pendingRoleChange.member.name} (${pendingRoleChange.member.email}) access to ${pendingRoleChange.role === 'editor' ? 'Editor (View & Edit)' : 'Viewer (Read Only)'}?`
            : ''
        }
        confirmLabel="Confirm Change"
        onCancel={() => setPendingRoleChange(null)}
        onConfirm={() => {
          if (pendingRoleChange) {
            void onUpdateMemberRole(pendingRoleChange.member, pendingRoleChange.role);
            setPendingRoleChange(null);
          }
        }}
      />

      <ConfirmDialog
        open={pendingMigrate}
        title="Upload Local Data to Cloud?"
        description={`Upload ${localCustomerCount} locally saved customer records to your cloud workspace?`}
        confirmLabel="Upload Now"
        onCancel={() => setPendingMigrate(false)}
        onConfirm={() => {
          setPendingMigrate(false);
          void handleMigrate();
        }}
      />

      <ConfirmDialog
        open={pendingSignOut}
        title="Sign Out of Easy Business?"
        description="You will be signed out of this account on this device. Your cloud data stays safe."
        confirmLabel="Sign Out"
        destructive
        onCancel={() => setPendingSignOut(false)}
        onConfirm={() => {
          setPendingSignOut(false);
          onSignOut();
        }}
      />
    </section>
  );
}
