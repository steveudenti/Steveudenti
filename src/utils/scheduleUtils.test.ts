import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTime12Hour,
  getDistinctTeamRoles,
  getNextScheduledLabel,
  getSiteAssignedCleaners,
  getSitesForCleaner,
  hasReportActivityOnDate,
  isSiteSummaryDue,
  mergeSiteAreas,
  normalizeCleanerDocId,
  normalizeTeamRole,
  toggleCleanerOnSite,
  validateCleanerInput,
  validateManagerInput,
  validateScheduleTime,
} from './scheduleUtils';
import type {
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  ManagerMember,
} from '../types/cleaning';

const baseSite: CleaningJob = {
  id: 'site-1',
  clientName: 'Aspen Medical Clinic',
  siteAddress: '420 Cedar Ave',
  clientEmail: 'ops@aspen.example',
  crewLead: 'Maya Alvarez',
  serviceDate: '2026-12-18',
  areas: [],
  dailySummaryEnabled: true,
  summarySendTime: '18:00',
  summaryTimezone: 'America/Los_Angeles',
};

const samplePhotoToday: CleaningPhoto = {
  id: 'p-today',
  jobId: 'site-1',
  areaId: 'area-1',
  cleanerId: 'maya_alvarez_clearsweep_example',
  cleanerName: 'Maya Alvarez',
  cleanerEmail: 'maya.alvarez@clearsweep.example',
  fileName: 'lobby.jpg',
  originalSrc: '/img.jpg',
  annotations: [],
  status: 'cleaned',
  note: 'All clear',
  capturedAt: new Date(2026, 11, 18, 15, 0, 0).toISOString(),
  uploadStatus: 'local',
};

const sampleCleaner: CleanerMember = {
  id: 'maya_alvarez_clearsweep_example',
  name: 'Maya Alvarez',
  email: 'maya.alvarez@clearsweep.example',
  phone: '555-0102',
  roleTitle: 'Lead Cleaner',
  active: true,
  assignedSiteIds: ['site-1'],
  createdAt: '2026-12-10T10:00:00.000Z',
};

const sampleManager: ManagerMember = {
  id: 'alex_rivera_clearsweep_example',
  ownerId: 'owner-1',
  name: 'Alex Rivera',
  email: 'alex.rivera@clearsweep.example',
  phone: '555-0199',
  active: true,
  addedByEmail: 'owner@clearsweep.example',
  createdAt: '2026-12-10T10:00:00.000Z',
};

test('formatTime12Hour and validateScheduleTime handle 24h strings', () => {
  assert.equal(validateScheduleTime('18:30'), null);
  assert.ok(validateScheduleTime('25:00') !== null);
  assert.equal(formatTime12Hour('00:05'), '12:05 AM');
  assert.equal(formatTime12Hour('12:00'), '12:00 PM');
  assert.equal(formatTime12Hour('18:30'), '6:30 PM');
});

test('hasReportActivityOnDate only matches active photos logged on that local day', () => {
  const friday = new Date(2026, 11, 18, 18, 15, 0);
  const saturday = new Date(2026, 11, 19, 18, 15, 0);
  assert.equal(hasReportActivityOnDate('site-1', [samplePhotoToday], friday), true);
  assert.equal(hasReportActivityOnDate('site-1', [samplePhotoToday], saturday), false);
  assert.equal(hasReportActivityOnDate('site-2', [samplePhotoToday], friday), false);
  assert.equal(
    hasReportActivityOnDate(
      'site-1',
      [{ ...samplePhotoToday, reportId: 'report-1', archivedAt: friday.toISOString() }],
      friday
    ),
    false
  );
});

test('isSiteSummaryDue sends only on days with a logged report and respects sent-today lock', () => {
  const fridayEvening = new Date(2026, 11, 18, 18, 15, 0);
  const fridayMorning = new Date(2026, 11, 18, 9, 0, 0);
  const saturdayEvening = new Date(2026, 11, 19, 19, 0, 0);

  // Due when enabled + activity today + past send time
  assert.equal(isSiteSummaryDue(baseSite, [samplePhotoToday], fridayEvening), true);
  // Not due before send time
  assert.equal(isSiteSummaryDue(baseSite, [samplePhotoToday], fridayMorning), false);
  // Not due on a day with no photos/report
  assert.equal(isSiteSummaryDue(baseSite, [samplePhotoToday], saturdayEvening), false);
  assert.equal(isSiteSummaryDue(baseSite, [], fridayEvening), false);
  // Not due when auto-send paused
  assert.equal(
    isSiteSummaryDue({ ...baseSite, dailySummaryEnabled: false }, [samplePhotoToday], fridayEvening),
    false
  );
  // Not due if already sent today
  assert.equal(
    isSiteSummaryDue(
      { ...baseSite, lastSummarySentAt: new Date(2026, 11, 18, 18, 2, 0).toISOString() },
      [samplePhotoToday],
      fridayEvening
    ),
    false
  );
});

test('getNextScheduledLabel produces clear report-day-only copy', () => {
  const fridayMorning = new Date(2026, 11, 18, 10, 0, 0);
  const fridayEvening = new Date(2026, 11, 18, 18, 30, 0);

  assert.equal(
    getNextScheduledLabel(baseSite, [samplePhotoToday], fridayMorning),
    'Today at 6:00 PM'
  );
  assert.equal(
    getNextScheduledLabel(baseSite, [samplePhotoToday], fridayEvening),
    'Ready to send (scheduled 6:00 PM)'
  );
  assert.equal(
    getNextScheduledLabel(baseSite, [], fridayEvening),
    'No report today · sends at 6:00 PM when logged'
  );
  assert.equal(
    getNextScheduledLabel(
      { ...baseSite, lastSummarySentAt: new Date(2026, 11, 18, 18, 5, 0).toISOString() },
      [samplePhotoToday],
      fridayEvening
    ),
    'Sent today'
  );
  assert.equal(
    getNextScheduledLabel({ ...baseSite, dailySummaryEnabled: false }, [samplePhotoToday], fridayMorning),
    'Auto-send paused'
  );
});

test('getSitesForCleaner enforces active flag and site assignments', () => {
  const otherSite: CleaningJob = { ...baseSite, id: 'site-2', clientName: 'Northgate Legal' };
  assert.deepEqual(
    getSitesForCleaner([baseSite, otherSite], sampleCleaner).map((s) => s.id),
    ['site-1']
  );
  assert.equal(
    getSitesForCleaner([baseSite, otherSite], { ...sampleCleaner, assignedSiteIds: [] }).length,
    2
  );
  assert.equal(
    getSitesForCleaner([baseSite, otherSite], { ...sampleCleaner, active: false }).length,
    0
  );
});

test('validateCleanerInput and validateManagerInput reject duplicates and owner email', () => {
  assert.ok(validateCleanerInput({ name: '', email: 'a@b.com' }, []) !== null);
  assert.ok(validateCleanerInput({ name: 'Jordan', email: 'bad-email' }, []) !== null);
  assert.ok(
    validateCleanerInput(
      { name: 'Duplicate', email: 'MAYA.ALVAREZ@clearsweep.example' },
      [sampleCleaner]
    ) !== null
  );
  assert.equal(
    validateCleanerInput({ name: 'Jordan Lee', email: 'jordan@clearsweep.example' }, [
      sampleCleaner,
    ]),
    null
  );
  assert.ok(
    validateManagerInput(
      { name: 'Owner Dup', email: 'OWNER@clearsweep.example' },
      [sampleManager],
      'owner@clearsweep.example'
    ) !== null
  );
  assert.ok(
    validateManagerInput(
      { name: 'Alex Dup', email: 'alex.rivera@clearsweep.example' },
      [sampleManager],
      'owner@clearsweep.example'
    ) !== null
  );
  assert.equal(
    validateManagerInput(
      { name: 'Sam Taylor', email: 'sam.taylor@clearsweep.example' },
      [sampleManager],
      'owner@clearsweep.example'
    ),
    null
  );
  assert.equal(
    normalizeCleanerDocId('Jordan.Lee+1@Example.com'),
    'jordan_lee_1_example_com'
  );
});

test('toggleCleanerOnSite never produces an empty array that grants all sites', () => {
  const allSitesCleaner: CleanerMember = { ...sampleCleaner, assignedSiteIds: [] };
  const singleSiteCleaner: CleanerMember = { ...sampleCleaner, assignedSiteIds: ['site-1'] };

  // Unchecking from "All sites" expands to all remaining sites
  assert.deepEqual(
    toggleCleanerOnSite(allSitesCleaner, 'site-1', ['site-1', 'site-2', 'site-3']),
    { assignedSiteIds: ['site-2', 'site-3'] }
  );

  // Unchecking the only existing site is blocked
  const singleErr = toggleCleanerOnSite(allSitesCleaner, 'site-1', ['site-1']);
  assert.ok('error' in singleErr);

  // Unchecking a cleaner's last explicit site is blocked
  const lastSiteErr = toggleCleanerOnSite(singleSiteCleaner, 'site-1', ['site-1', 'site-2']);
  assert.ok('error' in lastSiteErr);

  // Checking a new site adds it to explicit assignments
  assert.deepEqual(
    toggleCleanerOnSite(singleSiteCleaner, 'site-2', ['site-1', 'site-2']),
    { assignedSiteIds: ['site-1', 'site-2'] }
  );
});

test('mergeSiteAreas preserves matching IDs and checklist progress while deduplicating', () => {
  const existing = [
    { id: 'a-1', name: 'Reception Lobby', checklistDone: true, checklistNote: 'Glass clean' },
    { id: 'a-2', name: 'Breakroom', checklistDone: false, checklistNote: '' },
  ];

  const merged = mergeSiteAreas(
    existing,
    ['reception lobby', 'Conference Room', 'Conference Room', 'Restrooms'],
    999
  );

  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'a-1');
  assert.equal(merged[0].checklistDone, true);
  assert.equal(merged[0].checklistNote, 'Glass clean');
  assert.equal(merged[1].id, 'area-999-1');
  assert.equal(merged[2].name, 'Restrooms');
});

test('getSiteAssignedCleaners includes all-sites and explicitly assigned cleaners', () => {
  const allSitesCleaner: CleanerMember = {
    ...sampleCleaner,
    id: 'c-all',
    assignedSiteIds: [],
  };
  const otherCleaner: CleanerMember = {
    ...sampleCleaner,
    id: 'c-other',
    assignedSiteIds: ['site-2'],
  };

  assert.deepEqual(
    getSiteAssignedCleaners('site-1', [sampleCleaner, allSitesCleaner, otherCleaner]).map((c) => c.id),
    [sampleCleaner.id, 'c-all']
  );
});

test('team role normalization, distinct existing roles, and role validation work properly', () => {
  assert.equal(normalizeTeamRole('  Floor   Specialist  '), 'Floor Specialist');
  assert.equal(normalizeTeamRole(''), 'Team Member');
  assert.equal(normalizeTeamRole('A'.repeat(120)).length, 80);

  assert.ok(
    validateCleanerInput({ name: 'Jordan', email: 'j@test.com', roleTitle: '   ' }, []) !== null
  );
  assert.ok(
    validateCleanerInput(
      { name: 'Jordan', email: 'j@test.com', roleTitle: 'R'.repeat(81) },
      []
    ) !== null
  );
  assert.equal(
    validateCleanerInput({ name: 'Jordan', email: 'j@test.com', roleTitle: 'Inspector' }, []),
    null
  );

  const roles = getDistinctTeamRoles([
    { ...sampleCleaner, id: 'm1', roleTitle: 'Inspector' },
    { ...sampleCleaner, id: 'm2', roleTitle: 'cleaner' },
    { ...sampleCleaner, id: 'm3', roleTitle: 'Cleaner' },
    { ...sampleCleaner, id: 'm4', roleTitle: 'Crew Lead' },
    { ...sampleCleaner, id: 'm5', roleTitle: '' },
  ]);
  assert.deepEqual(roles, ['cleaner', 'Crew Lead', 'Inspector']);
  assert.deepEqual(getDistinctTeamRoles([]), []);
});

