import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FolderOpen,
  Loader2,
  Mail,
  Send,
} from 'lucide-react';
import type { CleaningJob, CleaningPhoto, SentReportLog } from '../types/cleaning';
import {
  buildDefaultSubject,
  compileEndOfDaySummary,
  formatPhotoTimestamp,
  formatReportDateTime,
  getJobStats,
  isArchivedSubmission,
  isNoteOnlySubmission,
  validateEmailAddress,
} from '../utils/reportUtils';
import {
  getNextScheduledLabel,
  isSiteSummaryDue,
} from '../utils/scheduleUtils';
import { GoogleSignInButton } from './GoogleSignInButton';

interface CloudSummaryViewProps {
  activeJob: CleaningJob;
  photos: CleaningPhoto[];
  reports: SentReportLog[];
  logoSrc?: string | null;
  accentColor?: string;
  userEmail: string | null;
  hasToken: boolean;
  isSigningIn: boolean;
  isBatchUploading: boolean;
  uploadProgressText: string | null;
  cloudError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onUploadAllPending: (shareWithLink: boolean) => Promise<void>;
  onUpdateSiteSchedule?: (
    siteId: string,
    patch: Partial<Pick<CleaningJob, 'dailySummaryEnabled' | 'summarySendTime'>>
  ) => void;
  onSendEmail: (params: {
    recipientEmail: string;
    subject: string;
    crewLead: string;
    closingNote: string;
    embedPhotos: boolean;
    includeDriveLinks: boolean;
    includeChecklist: boolean;
  }) => Promise<void>;
}

export const CloudSummaryView: React.FC<CloudSummaryViewProps> = ({
  activeJob,
  photos,
  reports,
  logoSrc,
  accentColor,
  userEmail,
  hasToken,
  isSigningIn,
  isBatchUploading,
  uploadProgressText,
  cloudError,
  onSignIn,
  onSignOut,
  onUploadAllPending,
  onUpdateSiteSchedule,
  onSendEmail,
}) => {
  const jobPhotos = photos.filter(
    (p) =>
      p.jobId === activeJob.id &&
      !isArchivedSubmission(p) &&
      !isNoteOnlySubmission(p)
  );
  const stats = getJobStats(activeJob, photos);
  const jobReports = reports.filter((r) => r.jobId === activeJob.id);

  const [recipientEmail, setRecipientEmail] = useState(activeJob.clientEmail);
  const [subject, setSubject] = useState(buildDefaultSubject(activeJob));
  const [crewLead, setCrewLead] = useState(activeJob.crewLead);
  const [closingNote, setClosingNote] = useState('');
  const [embedPhotos, setEmbedPhotos] = useState(true);
  const [includeChecklist, setIncludeChecklist] = useState(true);

  const [emailFormError, setEmailFormError] = useState<string | null>(null);
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [sendSuccessBanner, setSendSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    setRecipientEmail(activeJob.clientEmail);
    setSubject(buildDefaultSubject(activeJob));
    setCrewLead(activeJob.crewLead);
    setClosingNote('');
    setEmailFormError(null);
    setSendSuccessBanner(null);
  }, [activeJob.id]);

  const compiled = compileEndOfDaySummary(activeJob, photos, {
    recipientEmail,
    subject,
    crewLead,
    closingNote,
    embedPhotos,
    includeDriveLinks: false,
    includeChecklist,
    logoSrc: logoSrc ?? undefined,
    accentColor,
  });

  const handleOpenSendConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setSendSuccessBanner(null);
    const emailErr = validateEmailAddress(recipientEmail);
    if (emailErr) {
      setEmailFormError(emailErr);
      return;
    }
    if (!subject.trim()) {
      setEmailFormError('Email subject is required.');
      return;
    }
    if (!hasToken) {
      setEmailFormError('Connect your Google account above before sending via Gmail.');
      return;
    }
    setEmailFormError(null);
    setShowSendConfirm(true);
  };

  const handleConfirmSend = async () => {
    setIsSendingEmail(true);
    try {
      await onSendEmail({
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        crewLead: crewLead.trim() || activeJob.crewLead,
        closingNote,
        embedPhotos,
        includeDriveLinks: false,
        includeChecklist,
      });
      setShowSendConfirm(false);
      setSendSuccessBanner(
        `Summary email sent to ${recipientEmail.trim()}. Submissions archived and checklist reset for the next shift.`
      );
    } catch (err) {
      setShowSendConfirm(false);
      setEmailFormError(
        err instanceof Error ? err.message : 'Unable to send email through Gmail.'
      );
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Cloud Upload &amp; End-of-Day Report
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {activeJob.clientName} · {stats.uploadedCount} of {stats.totalPhotos} photos saved in Google Drive
          </p>
        </div>
      </div>

      {!hasToken && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Connect Google Drive &amp; Gmail
            </h2>
            <p className="text-sm text-slate-600">
              Sign in with Google to upload your annotated cleaning photos into organized Drive folders and dispatch the end-of-day client summary email.
            </p>
          </div>
          <GoogleSignInButton
            userEmail={userEmail}
            hasToken={hasToken}
            isSigningIn={isSigningIn}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
          />
        </div>
      )}

      {cloudError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-2xl"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{cloudError}</p>
        </div>
      )}

      {sendSuccessBanner && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-4 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-2xl"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-medium">{sendSuccessBanner}</p>
        </div>
      )}

      {onUpdateSiteSchedule && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={activeJob.dailySummaryEnabled}
              aria-label={`Toggle automatic email summary for ${activeJob.clientName}`}
              onClick={() =>
                onUpdateSiteSchedule(activeJob.id, {
                  dailySummaryEnabled: !activeJob.dailySummaryEnabled,
                })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                activeJob.dailySummaryEnabled ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                  activeJob.dailySummaryEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Auto-send Summary:{' '}
                <span className={activeJob.dailySummaryEnabled ? 'text-teal-700' : 'text-slate-500'}>
                  {activeJob.dailySummaryEnabled ? 'ON' : 'OFF'}
                </span>
              </p>
              <p
                className={`text-xs mt-0.5 ${
                  isSiteSummaryDue(activeJob, photos)
                    ? 'text-amber-700 font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {getNextScheduledLabel(activeJob, photos)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:shrink-0">
            <label className="text-xs font-medium text-slate-600 whitespace-nowrap" htmlFor="report-schedule-time">
              Send time
            </label>
            <input
              id="report-schedule-time"
              type="time"
              value={activeJob.summarySendTime}
              onChange={(e) =>
                onUpdateSiteSchedule(activeJob.id, { summarySendTime: e.target.value })
              }
              className="w-full sm:w-32 min-h-[42px] px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Cloud Storage Sync */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Cloud Photo Storage
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Folder: Field Reports / {activeJob.serviceDate} - {activeJob.clientName}
              </p>
            </div>
            {activeJob.driveFolderUrl && (
              <a
                href={activeJob.driveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Folder</span>
              </a>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Photos upload automatically to the owner&apos;s Google Drive folder while the owner is signed in with Drive connected.
          </p>

          <button
            type="button"
            disabled={isBatchUploading || stats.pendingUploadCount === 0}
            onClick={() => onUploadAllPending(false)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors cursor-pointer"
          >
            {isBatchUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isBatchUploading
                ? uploadProgressText || 'Uploading photos...'
                : stats.pendingUploadCount === 0
                  ? 'All Photos Saved in Owner Drive'
                  : `Upload ${stats.pendingUploadCount} Photo${
                      stats.pendingUploadCount === 1 ? '' : 's'
                    } Now`}
            </span>
          </button>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {jobPhotos.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">
                {stats.noteOnlyCount > 0
                  ? 'Only note entries are logged for the current report.'
                  : 'No active photos or notes logged since the last report.'}
              </p>
            ) : (
              jobPhotos.map((photo) => {
                const areaName =
                  activeJob.areas.find((a) => a.id === photo.areaId)?.name ?? 'General';
                return (
                  <div
                    key={photo.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {photo.fileName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {areaName} · {formatPhotoTimestamp(photo.capturedAt)}
                      </p>
                    </div>
                    {photo.uploadStatus === 'uploaded' && photo.driveWebViewLink ? (
                      <a
                        href={photo.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline shrink-0"
                      >
                        <span>Uploaded</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    ) : photo.uploadStatus === 'error' ? (
                      <span className="text-xs font-medium text-red-600 shrink-0">
                        Failed
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 shrink-0">
                        Queued
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: End-of-Day Summary Email Composer */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. End-of-Day Client Summary Email
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compiles logged photos, team notes, and optional manager notes
              </p>
            </div>
            <Mail className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
          </div>

          <form onSubmit={handleOpenSendConfirmation} className="space-y-3.5">
            {emailFormError && (
              <div
                role="alert"
                className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
              >
                {emailFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="summary-recipient-email"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Client Email (To)
                </label>
                <input
                  id="summary-recipient-email"
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => {
                    setRecipientEmail(e.target.value);
                    setEmailFormError(null);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="summary-crew-lead"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Crew Lead Name
                </label>
                <input
                  id="summary-crew-lead"
                  type="text"
                  value={crewLead}
                  onChange={(e) => setCrewLead(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="summary-email-subject"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Email Subject
              </label>
              <input
                id="summary-email-subject"
                type="text"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setEmailFormError(null);
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="summary-closing-note"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Manager Notes (optional)
              </label>
              <textarea
                id="summary-closing-note"
                rows={2}
                value={closingNote}
                onChange={(e) => setClosingNote(e.target.value)}
                placeholder="Leave blank unless you want to include a note from management."
                className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={embedPhotos}
                  onChange={(e) => setEmbedPhotos(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Embed photos directly in the email</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeChecklist}
                  onChange={(e) => setIncludeChecklist(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Include area verification status</span>
              </label>
            </div>

            {/* Live Email Preview */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-600">
                  Summary Email Preview
                </p>
                {logoSrc && (
                  <img
                    src={logoSrc}
                    alt="Company logo"
                    className="h-6 max-w-[110px] w-auto object-contain"
                  />
                )}
              </div>
              <pre
                data-testid="email-summary-preview"
                className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto"
              >
                {compiled.plainText}
              </pre>
              {embedPhotos && jobPhotos.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    {jobPhotos.length} photo{jobPhotos.length === 1 ? '' : 's'} embedded inline in email body:
                  </p>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {jobPhotos.slice(0, 6).map((p) => (
                      <img
                        key={p.id}
                        src={p.annotatedSrc || p.originalSrc}
                        alt={p.fileName}
                        className="w-full aspect-square object-cover rounded-lg border border-slate-200"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Review &amp; Send Summary Email</span>
            </button>
          </form>

          {jobReports.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <h3 className="text-xs font-semibold text-slate-600">
                Sent Reports Log
              </h3>
              <ul className="space-y-2">
                {jobReports.map((log) => (
                  <li
                    key={log.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        Sent to {log.recipientEmail}
                      </p>
                      <p className="text-slate-500 truncate">
                        {log.subject} · {log.photoCount} photo(s)
                        {(log.noteCount ?? 0) > 0
                          ? ` · ${log.noteCount} note${log.noteCount === 1 ? '' : 's'}`
                          : ''}
                      </p>
                    </div>
                    <span className="tabular-nums text-slate-500 shrink-0">
                      {formatReportDateTime(log.sentAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Mandatory Email Send Confirmation Modal */}
      {showSendConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-send-email-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <h2
              id="confirm-send-email-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Send End-of-Day Summary Email?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will send a real email from your connected Gmail account. After sending, current submissions will be archived under this report and the area checklist will reset for the next shift.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-700">
              <p>
                <strong className="text-slate-900">To:</strong> {compiled.to}
              </p>
              <p>
                <strong className="text-slate-900">Subject:</strong> {compiled.subject}
              </p>
              <p>
                <strong className="text-slate-900">Included:</strong>{' '}
                {stats.totalAreas} area(s), {stats.totalPhotos} photo(s){' '}
                {embedPhotos ? 'embedded inline' : '(text list only)'}
                {stats.noteOnlyCount > 0
                  ? `, and ${stats.noteOnlyCount} note${stats.noteOnlyCount === 1 ? '' : 's'}`
                  : ''}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSendingEmail}
                onClick={() => setShowSendConfirm(false)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSendingEmail}
                onClick={handleConfirmSend}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {isSendingEmail && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{isSendingEmail ? 'Sending...' : 'Confirm & Send Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
