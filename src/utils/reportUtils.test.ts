import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64UrlEncodeUtf8,
  buildDefaultSubject,
  buildMimeEmail,
  compileEndOfDaySummary,
  encodeMimeHeaderUtf8,
  filterPhotos,
  getActiveSubmissions,
  getDefaultOtherAreaId,
  getJobStats,
  groupPhotosByArea,
  groupSubmissionsByReport,
  isArchivedSubmission,
  isNoteOnlySubmission,
  OTHER_AREA_ID,
  validateEmailAddress,
  validateJobInput,
} from './reportUtils';
import type { CleaningJob, CleaningPhoto } from '../types/cleaning';

const sampleJob: CleaningJob = {
  id: 'job-1',
  clientName: 'Aspen Medical Clinic',
  siteAddress: '420 Cedar Ave, Suite 100',
  clientEmail: 'facilities@aspenmedical.example',
  crewLead: 'Maya Alvarez',
  serviceDate: '2026-12-13',
  dailySummaryEnabled: true,
  summarySendTime: '18:00',
  summaryTimezone: 'America/Los_Angeles',
  driveFolderUrl: 'https://drive.google.com/drive/folders/folder123',
  areas: [
    { id: 'area-lobby', name: 'Reception Lobby', checklistDone: true, checklistNote: 'Floors mopped' },
    { id: 'area-kitchen', name: 'Breakroom Kitchen', checklistDone: false, checklistNote: '' },
  ],
};

const samplePhotos: CleaningPhoto[] = [
  {
    id: 'p1',
    jobId: 'job-1',
    areaId: 'area-lobby',
    cleanerId: 'maya_alvarez',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'lobby-01.jpg',
    originalSrc: '/img/1.jpg',
    annotations: [
      {
        id: 'a1',
        type: 'pin',
        color: '#0f766e',
        position: { x: 0.5, y: 0.5 },
        label: 'Glass wiped',
      },
    ],
    status: 'cleaned',
    note: 'Entry glass & stone floor spotless',
    capturedAt: '2026-12-13T10:15:00.000Z',
    uploadStatus: 'uploaded',
    driveFileId: 'drive-file-1',
    driveWebViewLink: 'https://drive.google.com/file/d/drive-file-1/view',
  },
  {
    id: 'p2',
    jobId: 'job-1',
    areaId: 'area-kitchen',
    cleanerId: 'maya_alvarez',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'kitchen-01.jpg',
    originalSrc: '/img/2.jpg',
    annotations: [],
    status: 'follow-up',
    note: 'Coffee machine descaling needed tomorrow',
    capturedAt: '2026-12-13T11:30:00.000Z',
    uploadStatus: 'local',
  },
];

test('getJobStats computes totals accurately', () => {
  const stats = getJobStats(sampleJob, samplePhotos);
  assert.equal(stats.totalPhotos, 2);
  assert.equal(stats.annotatedCount, 1);
  assert.equal(stats.uploadedCount, 1);
  assert.equal(stats.pendingUploadCount, 1);
  assert.equal(stats.followUpCount, 1);
  assert.equal(stats.areasCompleted, 1);
  assert.equal(stats.totalAreas, 2);
});

test('filterPhotos filters by area, status, and pending upload', () => {
  assert.equal(filterPhotos(samplePhotos, 'job-1', 'all', 'all').length, 2);
  assert.equal(filterPhotos(samplePhotos, 'job-1', 'area-lobby', 'all').length, 1);
  assert.equal(filterPhotos(samplePhotos, 'job-1', 'all', 'follow-up')[0].id, 'p2');
  assert.equal(filterPhotos(samplePhotos, 'job-1', 'all', 'pending-upload')[0].id, 'p2');
});

test('groupPhotosByArea groups photos under each job area', () => {
  const groups = groupPhotosByArea(sampleJob, samplePhotos);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].area.name, 'Reception Lobby');
  assert.equal(groups[0].photos.length, 1);
  assert.equal(groups[1].area.name, 'Breakroom Kitchen');
  assert.equal(groups[1].photos.length, 1);
});

test('buildDefaultSubject uses clean ASCII hyphen and encodeMimeHeaderUtf8 encodes non-ASCII', () => {
  const subject = buildDefaultSubject(sampleJob);
  assert.equal(subject, 'Cleaning Summary: Aspen Medical Clinic - 2026-12-13');
  assert.equal(/[^\x20-\x7E]/.test(subject), false);

  assert.equal(encodeMimeHeaderUtf8(subject), subject);
  const encoded = encodeMimeHeaderUtf8('Cleaning Summary: test — 2026-12-19');
  assert.match(encoded, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
});

test('compileEndOfDaySummary embeds photos inline via CID by default rather than Drive links', () => {
  const compiled = compileEndOfDaySummary(sampleJob, samplePhotos, {
    recipientEmail: 'facilities@aspenmedical.example',
    subject: buildDefaultSubject(sampleJob),
    crewLead: 'Maya Alvarez',
    closingNote: 'Alarm armed at 5:30 PM.',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: true,
  });

  assert.equal(compiled.to, 'facilities@aspenmedical.example');
  assert.equal(compiled.embeddedImageRefs.length, 2);
  assert.match(compiled.htmlBody, /src="cid:photo_1@clearsweep"/);
  assert.match(compiled.htmlBody, /src="cid:photo_2@clearsweep"/);
  assert.equal(compiled.htmlBody.includes('Open Google Drive Photo Folder'), false);
  assert.match(compiled.plainText, /Coffee machine descaling needed tomorrow/);
  assert.match(compiled.plainText, /Manager Notes:/);
  assert.equal(compiled.plainText.includes('Crew Lead Notes'), false);
  assert.equal(compiled.plainText.includes('[Pending]'), false);
  assert.equal(compiled.htmlBody.includes('>Pending<'), false);
  assert.match(compiled.htmlBody, /Manager Notes/);
  assert.match(compiled.htmlBody, /Alarm armed at 5:30 PM\./);
});

test('compileEndOfDaySummary omits Manager Notes when blank and formats note-only entries without CID images', () => {
  const noteOnly: CleaningPhoto = {
    id: 'n1',
    jobId: 'job-1',
    areaId: 'area-kitchen',
    cleanerId: 'maya_alvarez',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'note-entry.txt',
    originalSrc: '',
    annotations: [],
    status: 'cleaned',
    note: 'Restocked paper towels under the sink.',
    capturedAt: '2026-12-13T12:00:00.000Z',
    uploadStatus: 'local',
  };

  assert.equal(isNoteOnlySubmission(noteOnly), true);
  assert.equal(isNoteOnlySubmission(samplePhotos[0]), false);

  const stats = getJobStats(sampleJob, [...samplePhotos, noteOnly]);
  assert.equal(stats.totalPhotos, 2);
  assert.equal(stats.noteOnlyCount, 1);
  assert.equal(stats.pendingUploadCount, 1); // Only p2 is an un-uploaded photo

  const compiled = compileEndOfDaySummary(sampleJob, [...samplePhotos, noteOnly], {
    recipientEmail: 'facilities@aspenmedical.example',
    subject: buildDefaultSubject(sampleJob),
    crewLead: 'Maya Alvarez',
    closingNote: '   ',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: true,
  });

  assert.equal(compiled.plainText.includes('Manager Notes'), false);
  assert.equal(compiled.plainText.includes('Crew Lead Notes'), false);
  assert.equal(compiled.htmlBody.includes('Manager Notes'), false);
  assert.equal(compiled.embeddedImageRefs.length, 2);
  assert.match(compiled.plainText, /Note: Restocked paper towels under the sink\./);
  assert.match(compiled.htmlBody, /Restocked paper towels under the sink\./);
  assert.equal(compiled.plainText.includes('[Pending]'), false);
  assert.equal(compiled.htmlBody.includes('>Pending<'), false);
});

test('buildMimeEmail emits multipart/related with CID inline images and UTF-8 base64 bodies', () => {
  const compiled = compileEndOfDaySummary(sampleJob, samplePhotos, {
    recipientEmail: 'client@example.com',
    subject: 'Cleaning Summary: test — 2026-12-19',
    crewLead: 'Maya',
    closingNote: '',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: false,
  });
  const mime = buildMimeEmail(compiled, [
    {
      cid: 'photo_1@clearsweep',
      fileName: 'lobby-01.jpg',
      contentType: 'image/jpeg',
      base64Data: 'AAAA',
    },
  ]);
  assert.match(mime, /^To: client@example\.com/m);
  assert.match(mime, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(mime, /Content-Type: multipart\/related/);
  assert.match(mime, /Content-ID: <photo_1@clearsweep>/);
  assert.match(mime, /Content-Disposition: inline; filename="lobby-01\.jpg"/);

  const encoded = base64UrlEncodeUtf8(mime);
  assert.equal(encoded.includes('+'), false);
  assert.equal(encoded.includes('/'), false);
  assert.equal(encoded.includes('='), false);
});

test('validateEmailAddress and validateJobInput reject invalid inputs', () => {
  assert.ok(validateEmailAddress('') !== null);
  assert.ok(validateEmailAddress('not-an-email') !== null);
  assert.equal(validateEmailAddress('ops@clinic.org'), null);

  assert.ok(
    validateJobInput({
      clientName: '',
      siteAddress: '123 Main',
      clientEmail: 'a@b.com',
      crewLead: 'Sam',
    }) !== null
  );
  assert.equal(
    validateJobInput({
      clientName: 'Summit Lofts',
      siteAddress: '123 Main',
      clientEmail: 'manager@summitlofts.com',
      crewLead: 'Sam',
    }),
    null
  );
});

test('groupSubmissionsByReport separates active shift entries from sent archived reports', () => {
  const archivedPhoto: CleaningPhoto = {
    ...samplePhotos[0],
    id: 'p-old',
    reportId: 'report-1',
    archivedAt: '2026-12-12T18:00:00.000Z',
    capturedAt: '2026-12-12T15:00:00.000Z',
  };
  const activePhoto: CleaningPhoto = {
    ...samplePhotos[1],
    id: 'p-new',
    capturedAt: '2026-12-13T15:00:00.000Z',
  };
  const reportLog = {
    id: 'report-1',
    jobId: 'job-1',
    clientName: 'Aspen Medical Clinic',
    recipientEmail: 'facilities@aspenmedical.example',
    subject: 'Cleaning Summary: Aspen Medical Clinic - 2026-12-12',
    photoCount: 1,
    noteCount: 0,
    uploadedCount: 1,
    sentAt: '2026-12-12T18:00:00.000Z',
  };

  assert.equal(isArchivedSubmission(archivedPhoto), true);
  assert.equal(isArchivedSubmission(activePhoto), false);
  assert.equal(getActiveSubmissions([archivedPhoto, activePhoto], 'job-1').length, 1);

  const grouped = groupSubmissionsByReport('job-1', [archivedPhoto, activePhoto], [reportLog]);
  assert.equal(grouped.active.length, 1);
  assert.equal(grouped.active[0].id, 'p-new');
  assert.equal(grouped.archived.length, 1);
  assert.equal(grouped.archived[0].reportId, 'report-1');
  assert.equal(grouped.archived[0].items.length, 1);
  assert.equal(grouped.archived[0].items[0].id, 'p-old');

  const stats = getJobStats(sampleJob, [archivedPhoto, activePhoto]);
  assert.equal(stats.totalPhotos, 1); // Only active photo counts

  const compiled = compileEndOfDaySummary(sampleJob, [archivedPhoto, activePhoto], {
    recipientEmail: 'facilities@aspenmedical.example',
    subject: buildDefaultSubject(sampleJob),
    crewLead: 'Maya Alvarez',
    closingNote: '',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: true,
  });
  assert.equal(compiled.embeddedImageRefs.length, 1);
  assert.equal(compiled.embeddedImageRefs[0].photo.id, 'p-new');
});

test('Other area defaults cleanly and logoSrc embeds inline without ClearSweep branding', () => {
  assert.equal(getDefaultOtherAreaId(sampleJob.areas), OTHER_AREA_ID);
  assert.equal(
    getDefaultOtherAreaId([
      ...sampleJob.areas,
      { id: 'area-custom-other', name: 'Other', checklistDone: false, checklistNote: '' },
    ]),
    'area-custom-other'
  );

  const otherEntry: CleaningPhoto = {
    ...samplePhotos[0],
    id: 'p-other',
    areaId: OTHER_AREA_ID,
    note: 'Swept back stairwell',
    originalSrc: '',
  };

  const groups = groupPhotosByArea(sampleJob, [otherEntry]);
  assert.equal(groups.length, 3);
  assert.equal(groups[2].area.name, 'Other');
  assert.equal(groups[2].photos[0].id, 'p-other');

  const compiledWithLogo = compileEndOfDaySummary(sampleJob, [otherEntry], {
    recipientEmail: 'facilities@aspenmedical.example',
    subject: buildDefaultSubject(sampleJob),
    crewLead: 'Maya Alvarez',
    closingNote: '',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: true,
    logoSrc: 'data:image/png;base64,AAAA',
  });
  assert.equal(compiledWithLogo.logoCid, 'company_logo@fieldreport');
  assert.match(compiledWithLogo.htmlBody, /src="cid:company_logo@fieldreport"/);
  assert.equal(compiledWithLogo.htmlBody.includes('ClearSweep Field Completion Report'), false);

  const compiledNoLogo = compileEndOfDaySummary(sampleJob, [otherEntry], {
    recipientEmail: 'facilities@aspenmedical.example',
    subject: buildDefaultSubject(sampleJob),
    crewLead: 'Maya Alvarez',
    closingNote: '',
    embedPhotos: true,
    includeDriveLinks: false,
    includeChecklist: true,
  });
  assert.equal(compiledNoLogo.logoCid, undefined);
  assert.equal(compiledNoLogo.htmlBody.includes('ClearSweep Field Completion Report'), false);
  assert.match(compiledNoLogo.htmlBody, /Field Completion Report/);
});
