import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomThemeCssVariables,
  COLOR_SCHEME_IDS,
  COLOR_SCHEME_OPTIONS,
  DEFAULT_COLOR_SCHEME_ID,
  DEFAULT_CUSTOM_COLORS,
  getContrastTextColor,
  getThemeAccentColor,
  getThemeOptionLabel,
  isDarkColor,
  isValidColorSchemeId,
  isValidHexColor,
  normalizeColorSchemeId,
  normalizeThemeSettings,
  sanitizeHexColor,
} from './colorSchemes';
import { compileEndOfDaySummary } from './reportUtils';
import type { CleaningJob, CleaningPhoto } from '../types/cleaning';

test('color scheme options expose default, dark, and custom modes', () => {
  assert.deepEqual([...COLOR_SCHEME_IDS], ['default', 'dark', 'custom']);
  assert.equal(COLOR_SCHEME_OPTIONS.length, 3);
  assert.equal(getThemeOptionLabel('default'), 'Default');
  assert.equal(getThemeOptionLabel('dark'), 'Dark Mode');
  assert.equal(getThemeOptionLabel('custom'), 'Custom');
});

test('theme validators and normalizers safely fall back to default', () => {
  assert.equal(isValidColorSchemeId('default'), true);
  assert.equal(isValidColorSchemeId('dark'), true);
  assert.equal(isValidColorSchemeId('custom'), true);
  assert.equal(isValidColorSchemeId('navy'), false);
  assert.equal(isValidColorSchemeId(null), false);

  assert.equal(normalizeColorSchemeId('dark'), 'dark');
  assert.equal(normalizeColorSchemeId('custom'), 'custom');
  assert.equal(normalizeColorSchemeId('teal'), DEFAULT_COLOR_SCHEME_ID);
  assert.equal(normalizeColorSchemeId(undefined), DEFAULT_COLOR_SCHEME_ID);

  const normalized = normalizeThemeSettings({
    colorScheme: 'custom',
    customPrimary: '#1D4ED8',
    customSecondary: '#111827',
    customBackground: 'invalid',
  });
  assert.equal(normalized.mode, 'custom');
  assert.equal(normalized.custom.primary, '#1d4ed8');
  assert.equal(normalized.custom.secondary, '#111827');
  assert.equal(normalized.custom.background, DEFAULT_CUSTOM_COLORS.background);

  const legacy = normalizeThemeSettings('burgundy');
  assert.equal(legacy.mode, 'default');
  assert.deepEqual(legacy.custom, DEFAULT_CUSTOM_COLORS);
});

test('hex validation, contrast text, and dark/light detection work accurately', () => {
  assert.equal(isValidHexColor('#0f766e'), true);
  assert.equal(isValidHexColor('#fff'), false);
  assert.equal(isValidHexColor('blue'), false);
  assert.equal(sanitizeHexColor('#BE123C'), '#be123c');
  assert.equal(sanitizeHexColor('red;background:url(evil)'), '#0f766e');

  assert.equal(isDarkColor('#0b1220'), true);
  assert.equal(isDarkColor('#f8fafc'), false);
  assert.equal(getContrastTextColor('#0f172a'), '#ffffff');
  assert.equal(getContrastTextColor('#fef08a'), '#0f172a');
});

test('buildCustomThemeCssVariables derives light and dark tokens cleanly', () => {
  const light = buildCustomThemeCssVariables({
    primary: '#1d4ed8',
    secondary: '#1e293b',
    background: '#f8fafc',
  });
  assert.equal(light.tone, 'light');
  assert.equal(light.vars['--app-primary'], '#1d4ed8');
  assert.equal(light.vars['--app-secondary'], '#1e293b');
  assert.equal(light.vars['--app-bg'], '#f8fafc');
  assert.equal(light.vars['--app-primary-text'], '#ffffff');

  const dark = buildCustomThemeCssVariables({
    primary: '#facc15',
    secondary: '#e2e8f0',
    background: '#09090b',
  });
  assert.equal(dark.tone, 'dark');
  assert.equal(dark.vars['--app-bg'], '#09090b');
  assert.equal(dark.vars['--app-text'], '#f8fafc');
  assert.equal(dark.vars['--app-primary-text'], '#0f172a');
  assert.equal(dark.vars['--app-secondary-text'], '#0f172a');

  assert.equal(
    getThemeAccentColor({
      mode: 'custom',
      custom: { primary: '#be123c', secondary: '#0f172a', background: '#fff1f2' },
    }),
    '#be123c'
  );
  assert.equal(
    getThemeAccentColor({ mode: 'dark', custom: DEFAULT_CUSTOM_COLORS }),
    '#0f766e'
  );
});

test('compileEndOfDaySummary applies sanitized accentColor to HTML email', () => {
  const job: CleaningJob = {
    id: 'job-theme',
    clientName: 'Summit Offices',
    siteAddress: '100 Main St',
    clientEmail: 'ops@summit.example',
    crewLead: 'Alex',
    serviceDate: '2026-12-19',
    dailySummaryEnabled: true,
    summarySendTime: '18:00',
    summaryTimezone: 'America/Los_Angeles',
    driveFolderUrl: 'https://drive.google.com/drive/folders/abc',
    areas: [{ id: 'a1', name: 'Lobby', checklistDone: true, checklistNote: '' }],
  };
  const noteOnly: CleaningPhoto = {
    id: 'n1',
    jobId: 'job-theme',
    areaId: 'a1',
    cleanerId: 'c1',
    cleanerName: 'Sam',
    cleanerEmail: 'sam@summit.example',
    fileName: 'note-entry.txt',
    originalSrc: '',
    annotations: [],
    status: 'cleaned',
    note: 'Lobby floor buffed',
    capturedAt: '2026-12-19T12:00:00.000Z',
    uploadStatus: 'local',
  };

  const themed = compileEndOfDaySummary(job, [noteOnly], {
    recipientEmail: job.clientEmail,
    subject: 'Cleaning Summary: Summit Offices - 2026-12-19',
    crewLead: 'Alex',
    closingNote: '',
    includeDriveLinks: true,
    includeChecklist: true,
    accentColor: '#be123c',
  });
  assert.match(themed.htmlBody, /border-left:3px solid #be123c/);
  assert.match(themed.htmlBody, /background:#be123c/);
  assert.match(themed.htmlBody, /color:#be123c/);

  const unsafe = compileEndOfDaySummary(job, [noteOnly], {
    recipientEmail: job.clientEmail,
    subject: 'Cleaning Summary: Summit Offices - 2026-12-19',
    crewLead: 'Alex',
    closingNote: '',
    includeDriveLinks: true,
    includeChecklist: true,
    accentColor: 'not-a-color" onclick="alert(1)',
  });
  assert.match(unsafe.htmlBody, /border-left:3px solid #0f766e/);
  assert.doesNotMatch(unsafe.htmlBody, /onclick=/);
});
