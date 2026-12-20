import type {
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  SentReportLog,
} from '../types/cleaning';
import {
  DEFAULT_TIMEZONE,
  SEED_CLEANERS,
  SEED_JOBS,
  SEED_PHOTOS,
} from './seedData';

const DB_NAME = 'clearsweep_field_db';
const DB_VERSION = 2;
const STORE_KV = 'kv';

const KEY_JOBS = 'jobs_v2';
const KEY_CLEANERS = 'cleaners_v2';
const KEY_PHOTOS = 'photos_v2';
const KEY_REPORTS = 'reports_v2';
const KEY_ACTIVE_JOB = 'active_job_v2';
const KEY_ACTIVE_CLEANER = 'active_cleaner_v2';

const LS_FALLBACK_PREFIX = 'clearsweep_fallback_';

export interface PersistedAppState {
  jobs: CleaningJob[];
  cleaners: CleanerMember[];
  photos: CleaningPhoto[];
  reports: SentReportLog[];
  activeJobId: string;
  activeCleanerId: string;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const store = tx.objectStore(STORE_KV);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    try {
      localStorage.setItem(LS_FALLBACK_PREFIX + key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors in fallback mode
    }
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const store = tx.objectStore(STORE_KV);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function normalizeJob(job: Partial<CleaningJob>): CleaningJob {
  return {
    id: job.id ?? `job-${Date.now()}`,
    ownerId: job.ownerId,
    clientName: job.clientName ?? 'Untitled Site',
    siteAddress: job.siteAddress ?? '',
    clientEmail: job.clientEmail ?? '',
    crewLead: job.crewLead ?? 'Crew Lead',
    serviceDate: job.serviceDate ?? new Date().toISOString().slice(0, 10),
    areas: job.areas ?? [],
    dailySummaryEnabled: job.dailySummaryEnabled ?? false,
    summarySendTime: job.summarySendTime ?? '18:00',
    summaryTimezone: job.summaryTimezone ?? DEFAULT_TIMEZONE,
    summaryDays: job.summaryDays,
    lastSummarySentAt: job.lastSummarySentAt,
    driveFolderId: job.driveFolderId,
    driveFolderUrl: job.driveFolderUrl,
  };
}

function normalizePhoto(photo: Partial<CleaningPhoto>): CleaningPhoto {
  return {
    id: photo.id ?? `photo-${Date.now()}`,
    ownerId: photo.ownerId,
    jobId: photo.jobId ?? SEED_JOBS[0].id,
    areaId: photo.areaId ?? SEED_JOBS[0].areas[0].id,
    cleanerId: photo.cleanerId ?? SEED_CLEANERS[0].id,
    cleanerName: photo.cleanerName ?? SEED_CLEANERS[0].name,
    cleanerEmail: photo.cleanerEmail ?? SEED_CLEANERS[0].email,
    submittedByUid: photo.submittedByUid,
    fileName: photo.fileName ?? 'cleaning-photo.jpg',
    originalSrc: photo.originalSrc ?? '',
    annotatedSrc: photo.annotatedSrc,
    annotations: photo.annotations ?? [],
    status: photo.status ?? 'cleaned',
    note: photo.note ?? '',
    capturedAt: photo.capturedAt ?? new Date().toISOString(),
    uploadStatus: photo.uploadStatus ?? 'local',
    driveFileId: photo.driveFileId,
    driveWebViewLink: photo.driveWebViewLink,
    uploadError: photo.uploadError,
  };
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  const [jobs, cleaners, photos, reports, activeJobId, activeCleanerId] =
    await Promise.all([
      idbGet<CleaningJob[]>(KEY_JOBS),
      idbGet<CleanerMember[]>(KEY_CLEANERS),
      idbGet<CleaningPhoto[]>(KEY_PHOTOS),
      idbGet<SentReportLog[]>(KEY_REPORTS),
      idbGet<string>(KEY_ACTIVE_JOB),
      idbGet<string>(KEY_ACTIVE_CLEANER),
    ]);

  if (jobs === null) {
    const initial: PersistedAppState = {
      jobs: SEED_JOBS,
      cleaners: SEED_CLEANERS,
      photos: SEED_PHOTOS,
      reports: [],
      activeJobId: SEED_JOBS[0].id,
      activeCleanerId: SEED_CLEANERS[0].id,
    };
    await savePersistedState(initial);
    return initial;
  }

  const normalizedJobs = jobs.map(normalizeJob);
  const loadedCleaners = cleaners ?? [];

  return {
    jobs: normalizedJobs,
    cleaners: loadedCleaners,
    photos: (photos ?? []).map(normalizePhoto),
    reports: reports ?? [],
    activeJobId:
      activeJobId && normalizedJobs.some((j) => j.id === activeJobId)
        ? activeJobId
        : normalizedJobs[0]?.id ?? '',
    activeCleanerId:
      activeCleanerId && loadedCleaners.some((c) => c.id === activeCleanerId)
        ? activeCleanerId
        : loadedCleaners[0]?.id ?? '',
  };
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  await Promise.all([
    idbSet(KEY_JOBS, state.jobs),
    idbSet(KEY_CLEANERS, state.cleaners),
    idbSet(KEY_PHOTOS, state.photos),
    idbSet(KEY_REPORTS, state.reports),
    idbSet(KEY_ACTIVE_JOB, state.activeJobId),
    idbSet(KEY_ACTIVE_CLEANER, state.activeCleanerId),
  ]);
}
