import React, { useState } from 'react';
import {
  Cloud,
  RefreshCw,
  UploadCloud,
  LogOut,
  Plus,
  Trash2,
  Copy,
  MessageCircle,
  Link2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppSettings, SharedPartnerMember } from '../types/billing';
import {
  extractDriveFileId,
  formatActivityTimestamp,
  isValidEmail,
} from '../utils/activity';
import { getWhatsAppHref } from '../utils/billing';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';
import type { DriveFileMetadata } from '../services/googleDriveSync';

interface GoogleSyncCardProps {
  user: User | null;
  settings: AppSettings;
  isSigningIn: boolean;
  isSyncing: boolean;
  syncError: string | null;
  availableSharedFiles: DriveFileMetadata[];
  availableOwnedFiles: DriveFileMetadata[];
  onSignIn: () => void;
  onSignOut: () => void;
  onCreatePrimaryFile: () => void;
  onConnectExistingFile: (fileId: string) => void;
  onPushToDrive: () => void;
  onPullFromDrive: () => void;
  onRefreshFileList: () => void;
  onAddPartnerAccess: (partner: { name: string; email: string; phone: string }) => void;
  onRemovePartnerAccess: (member: SharedPartnerMember) => void;
  onDisconnectFile: () => void;
  onToast: (message: string) => void;
}

export function GoogleSyncCard({
  user,
  settings,
  isSigningIn,
  isSyncing,
  syncError,
  availableSharedFiles,
  availableOwnedFiles,
  onSignIn,
  onSignOut,
  onCreatePrimaryFile,
  onConnectExistingFile,
  onPushToDrive,
  onPullFromDrive,
  onRefreshFileList,
  onAddPartnerAccess,
  onRemovePartnerAccess,
  onDisconnectFile,
  onToast,
}: GoogleSyncCardProps) {
  const [joinInput, setJoinInput] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteError, setInviteError] = useState('');

  // Confirmation dialogs required before any Drive mutation
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { type: 'create' }
    | { type: 'push' }
    | { type: 'pull' }
    | { type: 'share'; name: string; email: string; phone: string }
    | { type: 'revoke'; member: SharedPartnerMember }
    | { type: 'join'; fileId: string }
  >(null);

  const syncMeta = settings.syncMeta;
  const isConnectedToFile = Boolean(syncMeta?.driveFileId);
  const currentEmail = (user?.email ?? '').toLowerCase();
  const isPrimaryOwner =
    Boolean(currentEmail) &&
    (!syncMeta?.primaryOwnerEmail ||
      syncMeta.primaryOwnerEmail.toLowerCase() === currentEmail);

  const shareUrl = syncMeta?.driveFileId
    ? `${window.location.origin}/?driveFile=${encodeURIComponent(syncMeta.driveFileId)}`
    : window.location.origin;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `File ID: ${syncMeta?.driveFileId}\nApp Link: ${shareUrl}`
      );
      onToast('Copied shared ledger link & File ID.');
    } catch {
      onToast('Could not copy automatically. Copy the File ID below.');
    }
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = inviteName.trim();
    const trimmedEmail = inviteEmail.trim();
    const trimmedPhone = invitePhone.trim();

    if (!trimmedName) {
      setInviteError('Enter the partner name.');
      return;
    }
    if (!trimmedEmail && !trimmedPhone) {
      setInviteError('Enter a Google email (for Drive access) or a mobile number (for WhatsApp invite).');
      return;
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setInviteError('Please enter a valid Google email address.');
      return;
    }

    setInviteError('');
    setConfirmAction({
      type: 'share',
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fileId = extractDriveFileId(joinInput);
    if (!fileId) {
      setInviteError('Paste a valid Google Drive File ID or share link.');
      return;
    }
    setInviteError('');
    setConfirmAction({ type: 'join', fileId });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Google Drive Sync & Team Access
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Keep all data inside <strong className="font-medium text-slate-700">one primary owner&apos;s Google Drive</strong>. Invited partners get full control to edit and track changes without storing a copy in their own Google Drive.
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer self-start"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        )}
      </div>

      {syncError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed"
        >
          {syncError}
        </div>
      )}

      {/* Signed-Out State */}
      {!user ? (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">
              Connect your Google account
            </p>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Sign in with Google to save your shared ledger in Drive, invite a partner, or join a partner&apos;s shared ledger.
            </p>
          </div>
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
            className="shrink-0"
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Signed-in Identity Summary */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {user.displayName || user.email}
              </p>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {user.email}
                {isConnectedToFile && (
                  <>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>
                      {isPrimaryOwner
                        ? 'Primary Owner'
                        : `Invited Partner (Owner: ${syncMeta?.primaryOwnerEmail})`}
                    </span>
                  </>
                )}
              </p>
            </div>
            {syncMeta?.lastSyncedAt && (
              <p className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                Synced {formatActivityTimestamp(syncMeta.lastSyncedAt)}
              </p>
            )}
          </div>

          {/* Not yet linked to a Drive file */}
          {!isConnectedToFile ? (
            <div className="space-y-4">
              {/* Shared files found from Primary Owner */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-slate-900">
                    Join a Partner&apos;s Shared Ledger
                  </h3>
                  <button
                    type="button"
                    onClick={onRefreshFileList}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {availableSharedFiles.length > 0 && (
                  <div className="space-y-2">
                    {availableSharedFiles.map((file) => {
                      const owner = file.owners?.[0];
                      return (
                        <div
                          key={file.id}
                          className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {file.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Primary Drive: {owner?.displayName || owner?.emailAddress || 'Partner'}
                              {file.modifiedTime && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5">·</span>
                                  <span>{formatActivityTimestamp(file.modifiedTime)}</span>
                                </>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'join', fileId: file.id })}
                            disabled={isSyncing}
                            className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            Connect (No Drive Copy)
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                    placeholder="Paste shared File ID or Drive link from partner..."
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  <button
                    type="submit"
                    disabled={isSyncing}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    Join Shared File
                  </button>
                </form>
              </div>

              {/* Existing owned files */}
              {availableOwnedFiles.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h3 className="text-sm font-medium text-slate-900">
                    Your Existing Drive Ledger
                  </h3>
                  {availableOwnedFiles.map((file) => (
                    <div
                      key={file.id}
                      className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                        <p className="text-xs text-slate-500">
                          Stored in your Google Drive
                          {file.modifiedTime && ` · Updated ${formatActivityTimestamp(file.modifiedTime)}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'join', fileId: file.id })}
                        disabled={isSyncing}
                        className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        Load My File
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Create new Primary Owner file */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    Start as Primary Owner
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates one shared file (<span className="font-mono">NetBill-Shared-Data.json</span>) in your Google Drive.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => setConfirmAction({ type: 'create' })}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 whitespace-nowrap cursor-pointer shrink-0"
                >
                  Create Sync File
                </button>
              </div>
            </div>
          ) : (
            /* Linked to active shared Drive file */
            <div className="space-y-5">
              {/* Sync Actions */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => setConfirmAction({ type: 'push' })}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  Save to Primary Drive
                </button>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => setConfirmAction({ type: 'pull' })}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  Pull Latest Changes
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Share ID
                </button>
                <button
                  type="button"
                  onClick={onDisconnectFile}
                  className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  Switch File
                </button>
              </div>

              <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Primary Drive Owner:{' '}
                  <strong className="font-medium text-slate-800">
                    {syncMeta?.primaryOwnerEmail || user.email}
                  </strong>
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  ID: {syncMeta?.driveFileId}
                </span>
              </div>

              {/* Partner Access Sharing (Primary Owner manages team access) */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Add Partner Access (Full Control, Single Drive)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {isPrimaryOwner
                      ? 'Add your partner’s Google email to grant full edit access directly to your file (no copy is saved in their Drive). You can also add their mobile number to send a WhatsApp invite.'
                      : 'Only the Primary Owner can manage Google Drive sharing permissions. You have full edit access to this shared ledger.'}
                  </p>
                </div>

                {/* Existing shared partner list */}
                {(settings.sharedPartners?.length ?? 0) > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {settings.sharedPartners?.map((member) => {
                      const waInviteText = member.email
                        ? `Assalam o Alaikum ${member.name}, maine aapko ${settings.businessName} billing ledger ka full access de diya hai. Is link ko apne Google account (${member.email}) se kholein:\n${shareUrl}\n\nData sirf mere Google Drive mein mehfooz rahega.`
                        : `Assalam o Alaikum ${member.name}, ${settings.businessName} billing ledger join karne ke liye mujhe apna Google (Gmail) email address bhej dein taake main aapko full access share kar sakoon.`;

                      return (
                        <div
                          key={member.id}
                          className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {member.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {member.email ? (
                                <span>{member.email} · Full Editor</span>
                              ) : (
                                <span className="text-amber-700">
                                  Waiting for Google email
                                </span>
                              )}
                              {member.phone && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5">·</span>
                                  <span className="font-mono">{member.phone}</span>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {member.phone && (
                              <a
                                href={getWhatsAppHref(member.phone, waInviteText)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1.5"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Invite
                              </a>
                            )}
                            {isPrimaryOwner && (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'revoke', member })}
                                aria-label={`Remove access for ${member.name}`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {isPrimaryOwner && (
                  <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      aria-label="Partner display name"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="Partner name"
                      className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    <input
                      type="email"
                      aria-label="Partner Google email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="partner@gmail.com"
                      className="sm:col-span-4 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    <input
                      type="text"
                      inputMode="tel"
                      aria-label="Partner mobile number"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      placeholder="0300... (optional)"
                      className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    <button
                      type="submit"
                      disabled={isSyncing}
                      className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add
                    </button>
                  </form>
                )}

                {inviteError && (
                  <p className="text-xs text-rose-600 font-medium" role="alert">
                    {inviteError}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Explicit Confirmation Dialog for ALL Google Drive Mutations */}
      <ConfirmDialog
        open={confirmAction?.type === 'create'}
        title="Create Shared File in Google Drive?"
        description="This creates NetBill-Shared-Data.json in your Google Drive containing your current customers, settings, and activity log."
        confirmLabel="Create File"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          setConfirmAction(null);
          onCreatePrimaryFile();
        }}
      />

      <ConfirmDialog
        open={confirmAction?.type === 'push'}
        title="Save Changes to Google Drive?"
        description={`This updates "${syncMeta?.driveFileName || 'NetBill-Shared-Data.json'}" inside ${syncMeta?.primaryOwnerEmail || 'your'} Google Drive with your latest customers, settings, and activity log.`}
        confirmLabel="Save to Drive"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          setConfirmAction(null);
          onPushToDrive();
        }}
      />

      <ConfirmDialog
        open={confirmAction?.type === 'pull'}
        title="Pull Latest Data from Google Drive?"
        description="This replaces your current screen data with the latest saved version from the primary owner's Google Drive file."
        confirmLabel="Pull Latest"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          setConfirmAction(null);
          onPullFromDrive();
        }}
      />

      <ConfirmDialog
        open={confirmAction?.type === 'join'}
        title="Connect to Shared Google Drive File?"
        description="This loads data directly from the selected file. If it belongs to your partner, all future saves update their primary file (no copy is made in your Google Drive)."
        confirmLabel="Connect File"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const targetId = confirmAction?.type === 'join' ? confirmAction.fileId : '';
          setConfirmAction(null);
          if (targetId) {
            onConnectExistingFile(targetId);
            setJoinInput('');
          }
        }}
      />

      <ConfirmDialog
        open={confirmAction?.type === 'share'}
        title={
          confirmAction?.type === 'share' && confirmAction.email
            ? `Share Full Access with ${confirmAction.name}?`
            : `Save Partner Contact for ${confirmAction?.type === 'share' ? confirmAction.name : ''}?`
        }
        description={
          confirmAction?.type === 'share' && confirmAction.email
            ? `Grants ${confirmAction.email} full Editor permission on your NetBill-Shared-Data.json file in your Google Drive. No copy is saved to their Google Drive.`
            : 'Google Drive requires a Gmail/Google email to grant file access. This saves their phone number so you can send a WhatsApp invite asking for their Gmail address.'
        }
        confirmLabel={confirmAction?.type === 'share' && confirmAction.email ? 'Grant Access' : 'Save Contact'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.type === 'share') {
            const payload = {
              name: confirmAction.name,
              email: confirmAction.email,
              phone: confirmAction.phone,
            };
            setConfirmAction(null);
            setInviteName('');
            setInviteEmail('');
            setInvitePhone('');
            onAddPartnerAccess(payload);
          }
        }}
      />

      <ConfirmDialog
        open={confirmAction?.type === 'revoke'}
        title="Remove Partner Access?"
        description={`Removes ${confirmAction?.type === 'revoke' ? confirmAction.member.name : 'this partner'}'s access to your shared Google Drive ledger immediately.`}
        confirmLabel="Remove Access"
        destructive
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.type === 'revoke') {
            const m = confirmAction.member;
            setConfirmAction(null);
            onRemovePartnerAccess(m);
          }
        }}
      />
    </section>
  );
}
