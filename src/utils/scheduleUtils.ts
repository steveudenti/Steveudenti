import type {
  CleanerMember,
  CleaningArea,
  CleaningJob,
  CleaningPhoto,
  ManagerMember,
} from '../types/cleaning';
import { validateEmailAddress } from './reportUtils';

export function validateScheduleTime(time24: string): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time24.trim());
  if (!match) {
    return 'Enter a valid send time in HH:MM format.';
  }
  return null;
}

export function formatTime12Hour(time24: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time24.trim());
  if (!match) return time24;
  const hour24 = Number(match[1]);
  const minutes = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minutes} ${period}`;
}

export function getLocalDateStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns true if the given site has at least one photo/report entry logged
 * on the local calendar date represented by `date`.
 */
export function hasReportActivityOnDate(
  jobId: string,
  photos: CleaningPhoto[],
  date: Date = new Date()
): boolean {
  const targetStamp = getLocalDateStamp(date);
  return photos.some((photo) => {
    if (photo.jobId !== jobId) return false;
    if (photo.archivedAt || photo.reportId) return false;
    const captured = new Date(photo.capturedAt);
    if (Number.isNaN(captured.getTime())) return false;
    return getLocalDateStamp(captured) === targetStamp;
  });
}

/**
 * Determines whether a site's automated summary email is due right now.
 * Summaries ONLY send on days where a report/photo was logged for the site.
 */
export function isSiteSummaryDue(
  job: CleaningJob,
  photos: CleaningPhoto[],
  now: Date = new Date()
): boolean {
  if (!job.dailySummaryEnabled) return false;
  if (!hasReportActivityOnDate(job.id, photos, now)) return false;

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(job.summarySendTime);
  if (!match) return false;
  const targetMinutes = Number(match[1]) * 60 + Number(match[2]);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (currentMinutes < targetMinutes) return false;

  if (job.lastSummarySentAt) {
    const lastSent = new Date(job.lastSummarySentAt);
    if (!Number.isNaN(lastSent.getTime())) {
      if (getLocalDateStamp(lastSent) === getLocalDateStamp(now)) {
        return false;
      }
    }
  }

  return true;
}

export function getNextScheduledLabel(
  job: CleaningJob,
  photos: CleaningPhoto[],
  now: Date = new Date()
): string {
  if (!job.dailySummaryEnabled) {
    return 'Auto-send paused';
  }

  const formattedTime = formatTime12Hour(job.summarySendTime);
  const sentToday =
    Boolean(job.lastSummarySentAt) &&
    !Number.isNaN(new Date(job.lastSummarySentAt as string).getTime()) &&
    getLocalDateStamp(new Date(job.lastSummarySentAt as string)) ===
      getLocalDateStamp(now);

  if (sentToday) {
    return 'Sent today';
  }

  if (!hasReportActivityOnDate(job.id, photos, now)) {
    return `No report today · sends at ${formattedTime} when logged`;
  }

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(job.summarySendTime);
  if (!match) {
    return `Sends today at ${formattedTime}`;
  }

  const targetMinutes = Number(match[1]) * 60 + Number(match[2]);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (currentMinutes >= targetMinutes) {
    return `Ready to send (scheduled ${formattedTime})`;
  }

  return `Today at ${formattedTime}`;
}

export function getSitesForCleaner(
  jobs: CleaningJob[],
  cleaner: CleanerMember | null
): CleaningJob[] {
  if (!cleaner || !cleaner.active) return [];
  if (cleaner.assignedSiteIds.length === 0) {
    return jobs;
  }
  const allowed = new Set(cleaner.assignedSiteIds);
  return jobs.filter((job) => allowed.has(job.id));
}

export const CUSTOM_TEAM_ROLE_VALUE = '__custom__';

export function normalizeTeamRole(roleTitle?: string): string {
  const cleaned = (roleTitle ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Team Member';
  return cleaned.slice(0, 80);
}

/**
 * Returns sorted, case-insensitively deduplicated role titles that are
 * actually assigned to current team members (no pre-filled defaults).
 */
export function getDistinctTeamRoles(members: CleanerMember[]): string[] {
  const byKey = new Map<string, string>();
  for (const member of members) {
    const cleaned = (member.roleTitle ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, cleaned);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b));
}

export function validateCleanerInput(
  input: { name: string; email: string; phone?: string; roleTitle?: string },
  existingCleaners: CleanerMember[],
  editingId?: string
): string | null {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return 'Name is required.';
  }
  if (trimmedName.length > 120) {
    return 'Name must be 120 characters or fewer.';
  }

  if (input.roleTitle !== undefined) {
    const trimmedRole = input.roleTitle.trim();
    if (!trimmedRole) {
      return 'Select or enter a role for this team member.';
    }
    if (trimmedRole.length > 80) {
      return 'Role title must be 80 characters or fewer.';
    }
  }

  const emailErr = validateEmailAddress(input.email);
  if (emailErr) {
    return emailErr;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const duplicate = existingCleaners.find(
    (c) => c.email.trim().toLowerCase() === normalizedEmail && c.id !== editingId
  );
  if (duplicate) {
    return 'A team member with that email address is already on your team.';
  }

  return null;
}

export function validateManagerInput(
  input: { name: string; email: string; phone?: string },
  existingManagers: ManagerMember[],
  ownerEmail: string
): string | null {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return 'Manager name is required.';
  }
  if (trimmedName.length > 120) {
    return 'Manager name must be 120 characters or fewer.';
  }

  const emailErr = validateEmailAddress(input.email);
  if (emailErr) {
    return emailErr;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  if (normalizedEmail === ownerEmail.trim().toLowerCase()) {
    return 'That email already belongs to the company owner.';
  }

  const duplicate = existingManagers.find(
    (m) => m.email.trim().toLowerCase() === normalizedEmail
  );
  if (duplicate) {
    return 'A manager with that email address already exists.';
  }

  return null;
}

export function normalizeCleanerDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

/**
 * Safely toggles a cleaner's assignment to a single job site.
 * Because `assignedSiteIds: []` represents "All sites", unchecking a site must
 * never accidentally produce an empty array (which would silently grant access
 * to every site).
 */
export function toggleCleanerOnSite(
  cleaner: CleanerMember,
  siteId: string,
  allSiteIds: string[]
): { assignedSiteIds: string[] } | { error: string } {
  const uniqueAllIds = Array.from(new Set(allSiteIds));
  const isAllSites = cleaner.assignedSiteIds.length === 0;
  const currentlyAssigned = isAllSites || cleaner.assignedSiteIds.includes(siteId);

  if (currentlyAssigned) {
    const baseIds = isAllSites ? uniqueAllIds : cleaner.assignedSiteIds.filter((id) => uniqueAllIds.includes(id));
    const remaining = baseIds.filter((id) => id !== siteId);
    if (remaining.length === 0) {
      return {
        error:
          uniqueAllIds.length <= 1
            ? `Only one site exists. Pause ${cleaner.name} in Team & Roles to remove access.`
            : `${cleaner.name} must stay assigned to at least one site, or pause their access in Team & Roles.`,
      };
    }
    return { assignedSiteIds: remaining };
  }

  const next = Array.from(new Set([...cleaner.assignedSiteIds, siteId]));
  return { assignedSiteIds: next };
}

/**
 * Merges edited area names with existing CleaningArea entries, preserving IDs
 * and checklist progress whenever area names match (case-insensitive).
 */
export function mergeSiteAreas(
  existingAreas: CleaningArea[],
  areaNames: string[],
  timestamp: number = Date.now()
): CleaningArea[] {
  const existingByKey = new Map<string, CleaningArea>();
  for (const area of existingAreas) {
    existingByKey.set(area.name.trim().toLowerCase(), area);
  }

  const usedNames = new Set<string>();
  const result: CleaningArea[] = [];

  for (let i = 0; i < areaNames.length; i += 1) {
    const trimmed = areaNames[i].trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (usedNames.has(key)) continue;
    usedNames.add(key);

    const existing = existingByKey.get(key);
    if (existing) {
      result.push({ ...existing, name: trimmed });
    } else {
      result.push({
        id: `area-${timestamp}-${i}`,
        name: trimmed,
        checklistDone: false,
        checklistNote: '',
      });
    }
  }

  return result;
}

export function getSiteAssignedCleaners(
  siteId: string,
  cleaners: CleanerMember[]
): CleanerMember[] {
  return cleaners.filter(
    (cleaner) =>
      cleaner.assignedSiteIds.length === 0 ||
      cleaner.assignedSiteIds.includes(siteId)
  );
}

