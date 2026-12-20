import type {
  CleaningArea,
  CleaningJob,
  CleaningPhoto,
  PhotoStatus,
  SentReportLog,
  UploadStatus,
} from '../types/cleaning';
import { sanitizeHexColor } from './colorSchemes';

export interface JobStats {
  totalPhotos: number;
  noteOnlyCount: number;
  annotatedCount: number;
  uploadedCount: number;
  pendingUploadCount: number;
  followUpCount: number;
  areasCompleted: number;
  totalAreas: number;
}

export interface AreaPhotoGroup {
  area: CleaningArea;
  photos: CleaningPhoto[];
}

export interface SummaryEmailOptions {
  recipientEmail: string;
  subject: string;
  crewLead: string;
  closingNote: string;
  embedPhotos?: boolean;
  includeDriveLinks?: boolean;
  includeChecklist: boolean;
  logoSrc?: string;
  accentColor?: string;
}

export interface EmbeddedImageRef {
  cid: string;
  photo: CleaningPhoto;
}

export interface EmbeddedEmailImage {
  cid: string;
  fileName: string;
  contentType: string;
  base64Data: string;
}

export interface CompiledSummaryEmail {
  to: string;
  subject: string;
  plainText: string;
  htmlBody: string;
  embeddedImageRefs: EmbeddedImageRef[];
  logoCid?: string;
}

export const OTHER_AREA_ID = 'other';

export function getDefaultOtherAreaId(areas: CleaningArea[]): string {
  const existing = areas.find((a) => a.name.trim().toLowerCase() === 'other');
  return existing ? existing.id : OTHER_AREA_ID;
}

export interface ArchivedReportGroup {
  reportId: string;
  sentAt: string;
  subject: string;
  recipientEmail: string;
  items: CleaningPhoto[];
}

export function isNoteOnlySubmission(
  item: Pick<CleaningPhoto, 'originalSrc' | 'annotatedSrc'>
): boolean {
  return !(item.annotatedSrc || item.originalSrc || '').trim();
}

export function isArchivedSubmission(
  item: Pick<CleaningPhoto, 'archivedAt' | 'reportId'>
): boolean {
  return Boolean(item.archivedAt || item.reportId);
}

export function getActiveSubmissions(
  photos: CleaningPhoto[],
  jobId?: string
): CleaningPhoto[] {
  return photos.filter(
    (p) => (!jobId || p.jobId === jobId) && !isArchivedSubmission(p)
  );
}

export function groupSubmissionsByReport(
  jobId: string,
  photos: CleaningPhoto[],
  reports: SentReportLog[]
): { active: CleaningPhoto[]; archived: ArchivedReportGroup[] } {
  const sitePhotos = photos.filter((p) => p.jobId === jobId);
  const active = sitePhotos
    .filter((p) => !isArchivedSubmission(p))
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));

  const siteReports = reports
    .filter((r) => r.jobId === jobId)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

  const itemsByReportId = new Map<string, CleaningPhoto[]>();
  for (const photo of sitePhotos) {
    if (!isArchivedSubmission(photo)) continue;
    const key = photo.reportId || `archived-${(photo.archivedAt || photo.capturedAt).slice(0, 10)}`;
    const list = itemsByReportId.get(key) ?? [];
    list.push(photo);
    itemsByReportId.set(key, list);
  }

  const archived: ArchivedReportGroup[] = [];
  const seenIds = new Set<string>();

  for (const log of siteReports) {
    seenIds.add(log.id);
    const items = (itemsByReportId.get(log.id) ?? []).sort((a, b) =>
      b.capturedAt.localeCompare(a.capturedAt)
    );
    archived.push({
      reportId: log.id,
      sentAt: log.sentAt,
      subject: log.subject,
      recipientEmail: log.recipientEmail,
      items,
    });
  }

  for (const [key, items] of itemsByReportId.entries()) {
    if (seenIds.has(key)) continue;
    const sorted = [...items].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
    archived.push({
      reportId: key,
      sentAt: sorted[0]?.archivedAt || sorted[0]?.capturedAt || '',
      subject: 'Archived Report',
      recipientEmail: '',
      items: sorted,
    });
  }

  archived.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { active, archived };
}

export function getJobStats(job: CleaningJob, photos: CleaningPhoto[]): JobStats {
  const jobEntries = getActiveSubmissions(photos, job.id);
  const jobPhotos = jobEntries.filter((p) => !isNoteOnlySubmission(p));
  const noteOnlyCount = jobEntries.length - jobPhotos.length;
  const annotatedCount = jobPhotos.filter(
    (p) => p.annotations.length > 0 || Boolean(p.annotatedSrc)
  ).length;
  const uploadedCount = jobPhotos.filter((p) => p.uploadStatus === 'uploaded').length;
  const pendingUploadCount = jobPhotos.filter((p) => p.uploadStatus !== 'uploaded').length;
  const followUpCount = jobEntries.filter((p) => p.status === 'follow-up').length;
  const areasCompleted = job.areas.filter((a) => a.checklistDone).length;

  return {
    totalPhotos: jobPhotos.length,
    noteOnlyCount,
    annotatedCount,
    uploadedCount,
    pendingUploadCount,
    followUpCount,
    areasCompleted,
    totalAreas: job.areas.length,
  };
}

export function filterPhotos(
  photos: CleaningPhoto[],
  jobId: string,
  areaId: string | 'all',
  statusFilter: PhotoStatus | 'all' | 'pending-upload'
): CleaningPhoto[] {
  return photos
    .filter((photo) => {
      if (photo.jobId !== jobId) return false;
      if (areaId !== 'all' && photo.areaId !== areaId) return false;
      if (statusFilter === 'pending-upload') {
        return !isNoteOnlySubmission(photo) && photo.uploadStatus !== 'uploaded';
      }
      if (statusFilter !== 'all' && photo.status !== statusFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

export function groupPhotosByArea(
  job: CleaningJob,
  photos: CleaningPhoto[]
): AreaPhotoGroup[] {
  const jobPhotos = photos.filter((p) => p.jobId === job.id);
  const groups: AreaPhotoGroup[] = job.areas.map((area) => ({
    area,
    photos: jobPhotos
      .filter((p) => p.areaId === area.id)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt)),
  }));

  const knownAreaIds = new Set(job.areas.map((a) => a.id));
  const otherPhotos = jobPhotos
    .filter((p) => p.areaId === OTHER_AREA_ID && !knownAreaIds.has(OTHER_AREA_ID))
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  if (otherPhotos.length > 0) {
    groups.push({
      area: {
        id: OTHER_AREA_ID,
        name: 'Other',
        checklistDone: false,
        checklistNote: '',
      },
      photos: otherPhotos,
    });
  }
  return groups;
}

export function getStatusLabel(status: PhotoStatus): string {
  switch (status) {
    case 'cleaned':
      return 'Cleaned';
    case 'follow-up':
      return 'Needs Follow-up';
    case 'before':
      return 'Before';
    case 'after':
      return 'After';
  }
}

export function getUploadStatusLabel(status: UploadStatus): string {
  switch (status) {
    case 'local':
      return 'Queued for owner Drive';
    case 'uploading':
      return 'Uploading to Drive';
    case 'uploaded':
      return 'In owner Drive';
    case 'error':
      return 'Upload failed';
  }
}

export function formatPhotoTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatReportDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function buildDefaultSubject(job: CleaningJob): string {
  return `Cleaning Summary: ${job.clientName} - ${job.serviceDate}`;
}

export function validateEmailAddress(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Recipient email address is required.';
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(trimmed)) {
    return 'Enter a valid email address (for example, facilities@client.com).';
  }
  return null;
}

export function validateJobInput(input: {
  clientName: string;
  siteAddress: string;
  clientEmail: string;
  crewLead: string;
}): string | null {
  if (!input.clientName.trim()) return 'Client or site name is required.';
  if (!input.siteAddress.trim()) return 'Site address is required.';
  const emailErr = validateEmailAddress(input.clientEmail);
  if (emailErr) return emailErr;
  if (!input.crewLead.trim()) return 'Crew lead name is required.';
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderFilename(name: string): string {
  return name.replace(/["\r\n\\]/g, '').replace(/[^\x20-\x7E]/g, '_').trim() || 'photo.jpg';
}

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function wrapBase64(base64: string, lineLength = 76): string {
  const clean = base64.replace(/\s+/g, '');
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += lineLength) {
    lines.push(clean.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

/**
 * RFC 2047 UTF-8 encoded-word encoding for MIME headers containing non-ASCII
 * characters, preventing mojibake like "â€”" in email clients.
 */
export function encodeMimeHeaderUtf8(value: string): string {
  const sanitized = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(sanitized)) {
    return sanitized;
  }
  return `=?UTF-8?B?${utf8ToBase64(sanitized)}?=`;
}

export function compileEndOfDaySummary(
  job: CleaningJob,
  photos: CleaningPhoto[],
  options: SummaryEmailOptions
): CompiledSummaryEmail {
  const embedPhotos = options.embedPhotos !== false;
  const includeDriveLinks = options.includeDriveLinks === true;

  const activePhotos = getActiveSubmissions(photos, job.id);
  const stats = getJobStats(job, activePhotos);
  const groups = groupPhotosByArea(job, activePhotos);
  const followUpPhotos = activePhotos.filter((p) => p.status === 'follow-up');

  const embeddedImageRefs: EmbeddedImageRef[] = [];
  const photoCidMap = new Map<string, string>();
  if (embedPhotos) {
    let idx = 0;
    for (const group of groups) {
      for (const photo of group.photos) {
        if (isNoteOnlySubmission(photo)) continue;
        idx += 1;
        const cid = `photo_${idx}@clearsweep`;
        photoCidMap.set(photo.id, cid);
        embeddedImageRefs.push({ cid, photo });
      }
    }
  }

  const overviewParts: string[] = [];
  if (options.includeChecklist && stats.areasCompleted > 0) {
    overviewParts.push(`${stats.areasCompleted} of ${stats.totalAreas} areas verified`);
  }
  overviewParts.push(
    `${stats.totalPhotos} photo${stats.totalPhotos === 1 ? '' : 's'} ${
      embedPhotos ? 'embedded in this email' : 'logged'
    }`
  );
  if (stats.noteOnlyCount > 0) {
    overviewParts.push(
      `${stats.noteOnlyCount} note${stats.noteOnlyCount === 1 ? '' : 's'}`
    );
  }

  const plainLines: string[] = [
    `Daily Cleaning Completion Report`,
    `Client: ${job.clientName}`,
    `Site: ${job.siteAddress}`,
    `Service Date: ${job.serviceDate}`,
    `Crew Lead: ${options.crewLead.trim() || job.crewLead}`,
    ``,
    `Overview: ${overviewParts.join(' | ')}.`,
  ];

  if (includeDriveLinks && job.driveFolderUrl) {
    plainLines.push(`Google Drive Photo Folder: ${job.driveFolderUrl}`);
  }

  plainLines.push(``, `Area-by-Area Summary:`);

  for (const group of groups) {
    const checkText =
      options.includeChecklist && group.area.checklistDone ? '[Verified]' : '';
    const areaPhotosCount = group.photos.filter((p) => !isNoteOnlySubmission(p)).length;
    const areaNotesCount = group.photos.length - areaPhotosCount;
    const countParts: string[] = [];
    if (areaPhotosCount > 0 || areaNotesCount === 0) {
      countParts.push(`${areaPhotosCount} photo${areaPhotosCount === 1 ? '' : 's'}`);
    }
    if (areaNotesCount > 0) {
      countParts.push(`${areaNotesCount} note${areaNotesCount === 1 ? '' : 's'}`);
    }
    plainLines.push(
      `- ${group.area.name}${checkText ? ` ${checkText}` : ''} (${countParts.join(', ')})`
    );
    if (group.area.checklistNote.trim()) {
      plainLines.push(`  Area note: ${group.area.checklistNote.trim()}`);
    }
    for (const photo of group.photos) {
      if (isNoteOnlySubmission(photo)) {
        plainLines.push(
          `  * [${getStatusLabel(photo.status)}] Note: ${photo.note.trim()}`
        );
        continue;
      }
      const notePart = photo.note.trim() ? ` - ${photo.note.trim()}` : '';
      const linkPart =
        includeDriveLinks && photo.driveWebViewLink
          ? ` (${photo.driveWebViewLink})`
          : '';
      plainLines.push(
        `  * [${getStatusLabel(photo.status)}] ${photo.fileName}${notePart}${linkPart}`
      );
    }
  }

  if (followUpPhotos.length > 0) {
    plainLines.push(``, `Items Flagged for Follow-up (${followUpPhotos.length}):`);
    for (const item of followUpPhotos) {
      const areaName =
        job.areas.find((a) => a.id === item.areaId)?.name ??
        (item.areaId === OTHER_AREA_ID ? 'Other' : 'General');
      plainLines.push(
        `- ${areaName}: ${item.note.trim() || item.fileName}`
      );
    }
  }

  if (options.closingNote.trim()) {
    plainLines.push(``, `Manager Notes:`, options.closingNote.trim());
  }

  const accentHex = sanitizeHexColor(options.accentColor, '#0f766e');

  const areaRowsHtml = groups
    .map((group) => {
      const photoListHtml =
        group.photos.length === 0
          ? `<p style="margin:6px 0 0;color:#64748b;font-size:13px;">No updates logged for this area.</p>`
          : group.photos
              .map((photo) => {
                const statusBadge = escapeHtml(getStatusLabel(photo.status));
                if (isNoteOnlySubmission(photo)) {
                  return `<p style="margin:8px 0 0;padding:8px 10px;background:#f8fafc;border-left:3px solid ${accentHex};border-radius:4px;color:#334155;font-size:13px;"><strong>[${statusBadge}]</strong> ${escapeHtml(
                    photo.note.trim()
                  )}</p>`;
                }

                const noteText = photo.note.trim()
                  ? ` - ${escapeHtml(photo.note.trim())}`
                  : '';
                const driveAnchor =
                  includeDriveLinks && photo.driveWebViewLink
                    ? ` &middot; <a href="${escapeHtml(
                        photo.driveWebViewLink
                      )}" style="color:${accentHex};text-decoration:underline;">View in Drive</a>`
                    : '';
                const cid = photoCidMap.get(photo.id);

                if (cid) {
                  return `
                    <div style="margin:10px 0 0;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#f8fafc;">
                      <img src="cid:${cid}" alt="${escapeHtml(
                        `${group.area.name} - ${photo.fileName}`
                      )}" style="display:block;width:100%;max-width:560px;height:auto;border:0;" />
                      <div style="padding:8px 12px;font-size:12px;color:#334155;">
                        <strong>[${statusBadge}]</strong> ${escapeHtml(
                          photo.fileName
                        )}${noteText}${driveAnchor}
                      </div>
                    </div>
                  `;
                }

                return `<p style="margin:6px 0 0;color:#334155;font-size:13px;"><strong>[${statusBadge}]</strong> ${escapeHtml(
                  photo.fileName
                )}${noteText}${driveAnchor}</p>`;
              })
              .join('');

      const statusText =
        options.includeChecklist && group.area.checklistDone
          ? '<span style="color:#059669;font-weight:600;">Verified</span>'
          : '';

      const areaNoteHtml = group.area.checklistNote.trim()
        ? `<p style="margin:4px 0 0;color:#475569;font-size:13px;">${escapeHtml(
            group.area.checklistNote.trim()
          )}</p>`
        : '';

      return `
        <div style="padding:14px 16px;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:12px;background:#ffffff;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:15px;color:#0f172a;">${escapeHtml(group.area.name)}</strong>
            ${statusText ? `<span style="font-size:12px;margin-left:8px;">${statusText}</span>` : ''}
          </div>
          ${areaNoteHtml}
          ${photoListHtml}
        </div>
      `;
    })
    .join('');

  const folderBannerHtml =
    includeDriveLinks && job.driveFolderUrl
      ? `<p style="margin:12px 0 18px;"><a href="${escapeHtml(
          job.driveFolderUrl
        )}" style="display:inline-block;background:${accentHex};color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600;font-size:13px;">Open Google Drive Photo Folder</a></p>`
      : '';

  const followUpHtml =
    followUpPhotos.length > 0
      ? `
        <div style="margin-top:16px;padding:12px 16px;border:1px solid #fde68a;background:#fffbeb;border-radius:10px;">
          <strong style="font-size:14px;color:#92400e;">Follow-Up Items (${followUpPhotos.length})</strong>
          <ul style="margin:8px 0 0;padding-left:18px;color:#78350f;font-size:13px;">
            ${followUpPhotos
              .map((item) => {
                const areaName =
                  job.areas.find((a) => a.id === item.areaId)?.name ??
                  (item.areaId === OTHER_AREA_ID ? 'Other' : 'General');
                return `<li><strong>${escapeHtml(areaName)}:</strong> ${escapeHtml(
                  item.note.trim() || item.fileName
                )}</li>`;
              })
              .join('')}
          </ul>
        </div>
      `
      : '';

  const closingNoteHtml = options.closingNote.trim()
    ? `<div style="margin-top:16px;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;"><strong style="font-size:13px;color:#0f172a;">Manager Notes</strong><p style="margin:6px 0 0;color:#334155;font-size:13px;white-space:pre-line;">${escapeHtml(
        options.closingNote.trim()
      )}</p></div>`
    : '';

  const overviewHtmlParts: string[] = [];
  if (options.includeChecklist && stats.areasCompleted > 0) {
    overviewHtmlParts.push(
      `<strong>${stats.areasCompleted} of ${stats.totalAreas}</strong> areas verified`
    );
  }
  overviewHtmlParts.push(
    `<strong>${stats.totalPhotos}</strong> photo(s) ${embedPhotos ? 'included below' : 'logged'}`
  );
  if (stats.noteOnlyCount > 0) {
    overviewHtmlParts.push(
      `<strong>${stats.noteOnlyCount}</strong> note${stats.noteOnlyCount === 1 ? '' : 's'}`
    );
  }

  const logoCid = options.logoSrc?.trim() ? 'company_logo@fieldreport' : undefined;
  const headerBrandHtml = logoCid
    ? `<img src="cid:${logoCid}" alt="Company logo" style="display:block;max-height:44px;max-width:180px;height:auto;width:auto;margin:0 0 10px;border:0;" />`
    : `<p style="margin:0 0 4px;font-size:12px;color:${accentHex};font-weight:600;">Field Completion Report</p>`;

  const htmlBody = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
  </head>
  <body style="margin:0;padding:20px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;">
      ${headerBrandHtml}
      <h1 style="margin:0 0 8px;font-size:20px;color:#0f172a;">${escapeHtml(job.clientName)}</h1>
      <p style="margin:0 0 16px;font-size:13px;color:#475569;">
        ${escapeHtml(job.siteAddress)} &middot; ${escapeHtml(job.serviceDate)} &middot; Crew Lead: ${escapeHtml(
    options.crewLead.trim() || job.crewLead
  )}
      </p>
      <div style="padding:12px 14px;background:#f1f5f9;border-radius:10px;font-size:13px;color:#1e293b;margin-bottom:16px;">
        ${overviewHtmlParts.join(' &middot; ')}
      </div>
      ${folderBannerHtml}
      <h2 style="margin:0 0 10px;font-size:15px;color:#0f172a;">Cleaned Areas &amp; Photos</h2>
      ${areaRowsHtml}
      ${followUpHtml}
      ${closingNoteHtml}
    </div>
  </body>
</html>`;

  return {
    to: options.recipientEmail.trim(),
    subject: options.subject.trim() || buildDefaultSubject(job),
    plainText: plainLines.join('\n'),
    htmlBody,
    embeddedImageRefs,
    logoCid,
  };
}

export function base64UrlEncodeUtf8(input: string): string {
  const base64 = utf8ToBase64(input);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Builds an RFC 2822 / RFC 2387 MIME message with UTF-8 base64 encoded bodies,
 * RFC 2047 UTF-8 Subject header encoding, and optional inline CID images.
 */
export function buildMimeEmail(
  email: CompiledSummaryEmail,
  embeddedImages: EmbeddedEmailImage[] = []
): string {
  const stamp = Date.now().toString(36);
  const altBoundary = `clearsweep_alt_${stamp}`;
  const encodedSubject = encodeMimeHeaderUtf8(email.subject);
  const sanitizedTo = email.to.replace(/[\r\n]+/g, ' ').trim();

  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    ``,
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(utf8ToBase64(email.plainText)),
    ``,
    `--${altBoundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(utf8ToBase64(email.htmlBody)),
    ``,
    `--${altBoundary}--`,
  ];

  if (embeddedImages.length === 0) {
    return [
      `To: ${sanitizedTo}`,
      `Subject: ${encodedSubject}`,
      `MIME-Version: 1.0`,
      ...alternativePart,
    ].join('\r\n');
  }

  const relatedBoundary = `clearsweep_rel_${stamp}`;
  const lines = [
    `To: ${sanitizedTo}`,
    `Subject: ${encodedSubject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/related; boundary="${relatedBoundary}"`,
    ``,
    `--${relatedBoundary}`,
    ...alternativePart,
  ];

  for (const img of embeddedImages) {
    const safeName = sanitizeHeaderFilename(img.fileName);
    const contentType = img.contentType || 'image/jpeg';
    lines.push(
      ``,
      `--${relatedBoundary}`,
      `Content-Type: ${contentType}; name="${safeName}"`,
      `Content-Transfer-Encoding: base64`,
      `Content-ID: <${img.cid}>`,
      `Content-Disposition: inline; filename="${safeName}"`,
      ``,
      wrapBase64(img.base64Data)
    );
  }

  lines.push(``, `--${relatedBoundary}--`);
  return lines.join('\r\n');
}
