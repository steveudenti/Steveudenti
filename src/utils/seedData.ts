import type { CleanerMember, CleaningJob, CleaningPhoto } from '../types/cleaning';

export const DEFAULT_TIMEZONE =
  typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : 'America/Los_Angeles';

export const SEED_CLEANERS: CleanerMember[] = [
  {
    id: 'maya_alvarez_clearsweep_example',
    name: 'Maya Alvarez',
    email: 'maya.alvarez@clearsweep.example',
    phone: '(415) 555-0142',
    roleTitle: 'Lead Cleaner',
    active: true,
    assignedSiteIds: [],
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'devon_brooks_clearsweep_example',
    name: 'Devon Brooks',
    email: 'devon.brooks@clearsweep.example',
    phone: '(415) 555-0188',
    roleTitle: 'Evening Specialist',
    active: true,
    assignedSiteIds: ['job-northgate-legal'],
    createdAt: '2026-12-03T08:00:00.000Z',
  },
];

export const SEED_JOBS: CleaningJob[] = [
  {
    id: 'job-aspen-medical',
    clientName: 'Aspen Medical Clinic',
    siteAddress: '420 Cedar Ave, Suite 100',
    clientEmail: 'facilities@aspenmedical.example',
    crewLead: 'Maya Alvarez',
    serviceDate: '2026-12-18',
    dailySummaryEnabled: true,
    summarySendTime: '18:00',
    summaryTimezone: DEFAULT_TIMEZONE,
    areas: [
      {
        id: 'area-lobby',
        name: 'Reception Lobby',
        checklistDone: true,
        checklistNote: 'Stone tile mopped with neutral disinfectant; entry glass wiped.',
      },
      {
        id: 'area-kitchen',
        name: 'Breakroom Kitchen',
        checklistDone: true,
        checklistNote: 'Quartz counters sanitized, sink polished, coffee station wiped.',
      },
      {
        id: 'area-restroom',
        name: 'Restrooms',
        checklistDone: true,
        checklistNote: 'Granite vanity disinfected, mirror streak-free, dispensers restocked.',
      },
      {
        id: 'area-conference',
        name: 'Conference Room',
        checklistDone: false,
        checklistNote: 'Glass partitions detailed; awaiting chair steam spot-check.',
      },
    ],
  },
  {
    id: 'job-northgate-legal',
    clientName: 'Northgate Legal Group',
    siteAddress: '88 Market St, Floor 12',
    clientEmail: 'office.ops@northgatelegal.example',
    crewLead: 'Devon Brooks',
    serviceDate: '2026-12-18',
    dailySummaryEnabled: false,
    summarySendTime: '19:30',
    summaryTimezone: DEFAULT_TIMEZONE,
    areas: [
      {
        id: 'area-ng-boardroom',
        name: 'Executive Boardroom',
        checklistDone: true,
        checklistNote: 'Oak table polished and glass wall smudges removed.',
      },
      {
        id: 'area-ng-pantry',
        name: 'Staff Pantry',
        checklistDone: false,
        checklistNote: '',
      },
    ],
  },
];

export const SEED_PHOTOS: CleaningPhoto[] = [
  {
    id: 'photo-seed-lobby',
    jobId: 'job-aspen-medical',
    areaId: 'area-lobby',
    cleanerId: 'maya_alvarez_clearsweep_example',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'aspen-lobby-cleaned.jpg',
    originalSrc: '/src/assets/images/clean_office_lobby_1797198385905.jpg',
    annotations: [
      {
        id: 'ann-lobby-1',
        type: 'pin',
        color: '#0f766e',
        position: { x: 0.24, y: 0.56 },
        label: 'Glass doors wiped',
      },
    ],
    status: 'cleaned',
    note: 'Entry glass doors and stone reception floor cleaned and buffed.',
    capturedAt: '2026-12-18T16:15:00.000Z',
    uploadStatus: 'local',
  },
  {
    id: 'photo-seed-kitchen',
    jobId: 'job-aspen-medical',
    areaId: 'area-kitchen',
    cleanerId: 'maya_alvarez_clearsweep_example',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'aspen-breakroom-cleaned.jpg',
    originalSrc: '/src/assets/images/clean_kitchen_counter_1797198385653.jpg',
    annotations: [
      {
        id: 'ann-kitchen-1',
        type: 'circle',
        color: '#0f766e',
        strokeWidth: 4,
        start: { x: 0.27, y: 0.45 },
        end: { x: 0.46, y: 0.64 },
      },
    ],
    status: 'cleaned',
    note: 'Sink polished, quartz counters sanitized, mugs organized on drying mat.',
    capturedAt: '2026-12-18T16:40:00.000Z',
    uploadStatus: 'local',
  },
  {
    id: 'photo-seed-restroom',
    jobId: 'job-aspen-medical',
    areaId: 'area-restroom',
    cleanerId: 'maya_alvarez_clearsweep_example',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'aspen-restroom-vanity.jpg',
    originalSrc: '/src/assets/images/clean_restroom_vanity_1797198385997.jpg',
    annotations: [],
    status: 'cleaned',
    note: 'Granite counter sanitized, paper towel dispenser refilled to full.',
    capturedAt: '2026-12-18T17:05:00.000Z',
    uploadStatus: 'local',
  },
  {
    id: 'photo-seed-conference',
    jobId: 'job-aspen-medical',
    areaId: 'area-conference',
    cleanerId: 'maya_alvarez_clearsweep_example',
    cleanerName: 'Maya Alvarez',
    cleanerEmail: 'maya.alvarez@clearsweep.example',
    fileName: 'aspen-conference-glass.jpg',
    originalSrc: '/src/assets/images/clean_conference_room_1797198386320.jpg',
    annotations: [
      {
        id: 'ann-conf-1',
        type: 'pin',
        color: '#d97706',
        position: { x: 0.56, y: 0.62 },
        label: 'Check chair caster',
      },
    ],
    status: 'follow-up',
    note: 'Glass walls & table spotless. Left front chair has slight wheel scuff for client maintenance.',
    capturedAt: '2026-12-18T17:20:00.000Z',
    uploadStatus: 'local',
  },
  {
    id: 'photo-seed-ng-boardroom',
    jobId: 'job-northgate-legal',
    areaId: 'area-ng-boardroom',
    cleanerId: 'devon_brooks_clearsweep_example',
    cleanerName: 'Devon Brooks',
    cleanerEmail: 'devon.brooks@clearsweep.example',
    fileName: 'northgate-boardroom.jpg',
    originalSrc: '/src/assets/images/clean_conference_room_1797198386320.jpg',
    annotations: [],
    status: 'cleaned',
    note: 'Boardroom glass partition and oak table detailed prior to morning mediation.',
    capturedAt: '2026-12-18T15:30:00.000Z',
    uploadStatus: 'local',
  },
];

export const SAMPLE_LIBRARY_SCENES = [
  {
    label: 'Office Breakroom Kitchen',
    src: '/src/assets/images/clean_kitchen_counter_1797198385653.jpg',
    defaultNote: 'Countertops, sink, and appliance fronts sanitized.',
  },
  {
    label: 'Reception Lobby',
    src: '/src/assets/images/clean_office_lobby_1797198385905.jpg',
    defaultNote: 'Floor damp-mopped and entrance glass polished.',
  },
  {
    label: 'Restroom Vanity',
    src: '/src/assets/images/clean_restroom_vanity_1797198385997.jpg',
    defaultNote: 'Fixtures disinfected, mirror wiped, paper restocked.',
  },
  {
    label: 'Conference Room',
    src: '/src/assets/images/clean_conference_room_1797198386320.jpg',
    defaultNote: 'Table surface wiped and glass walls smudge-free.',
  },
];
