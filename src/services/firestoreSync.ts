import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  ManagerMember,
  ManagerProfile,
  OrganizationConfig,
  SentReportLog,
  ThemeSettings,
  WeekdayCode,
} from '../types/cleaning';
import {
  db,
  emailToCleanerDocId,
  handleFirestoreError,
  OperationType,
} from './firebaseClient';
import { compressImageForSync } from '../utils/canvasAnnotations';
import {
  DEFAULT_THEME_SETTINGS,
  normalizeCustomThemeColors,
  normalizeThemeSettings,
} from '../utils/colorSchemes';

function tsToIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

const ORG_DOC_ID = 'primary';
const BRANDING_DOC_ID = 'public';

export interface PublicBranding {
  logoDataUrl: string | null;
  theme: ThemeSettings;
}

export async function getPublicBranding(): Promise<PublicBranding> {
  try {
    const snap = await getDoc(doc(db, 'branding', BRANDING_DOC_ID));
    if (!snap.exists()) {
      return { logoDataUrl: null, theme: DEFAULT_THEME_SETTINGS };
    }
    const data = snap.data();
    return {
      logoDataUrl:
        typeof data.logoDataUrl === 'string' && data.logoDataUrl.trim()
          ? data.logoDataUrl
          : null,
      theme: normalizeThemeSettings({
        colorScheme: data.colorScheme,
        customPrimary: data.customPrimary,
        customSecondary: data.customSecondary,
        customBackground: data.customBackground,
      }),
    };
  } catch {
    return { logoDataUrl: null, theme: DEFAULT_THEME_SETTINGS };
  }
}

export async function savePublicBrandingLogo(logoDataUrl: string | null): Promise<void> {
  const path = `branding/${BRANDING_DOC_ID}`;
  try {
    const ref = doc(db, 'branding', BRANDING_DOC_ID);
    await setDoc(
      ref,
      {
        logoDataUrl: logoDataUrl && logoDataUrl.trim() ? logoDataUrl.slice(0, 200000) : '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePublicBrandingTheme(theme: ThemeSettings): Promise<void> {
  const path = `branding/${BRANDING_DOC_ID}`;
  try {
    const custom = normalizeCustomThemeColors(theme.custom);
    const ref = doc(db, 'branding', BRANDING_DOC_ID);
    await setDoc(
      ref,
      {
        colorScheme: theme.mode,
        customPrimary: custom.primary,
        customSecondary: custom.secondary,
        customBackground: custom.background,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getOrganizationConfig(): Promise<OrganizationConfig | null> {
  const path = `organization/${ORG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'organization', ORG_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerUid: data.ownerUid,
      ownerEmail: data.ownerEmail,
      ownerName: data.ownerName,
      driveRootFolderId: data.driveRootFolderId,
      driveRootFolderUrl: data.driveRootFolderUrl,
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimOwnership(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<OrganizationConfig> {
  const path = `organization/${ORG_DOC_ID}`;
  try {
    const emailLower = params.email.trim().toLowerCase();
    const ownerName = (params.displayName || emailLower).trim().slice(0, 120);
    await setDoc(doc(db, 'organization', ORG_DOC_ID), {
      ownerUid: params.uid,
      ownerEmail: emailLower,
      ownerName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ownerUid: params.uid,
      ownerEmail: emailLower,
      ownerName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function bindOwnerUidIfNeeded(params: {
  org: OrganizationConfig;
  uid: string;
  displayName: string;
}): Promise<OrganizationConfig> {
  if (params.org.ownerUid === params.uid) return params.org;
  const path = `organization/${ORG_DOC_ID}`;
  try {
    const ownerName = (params.displayName || params.org.ownerName).trim().slice(0, 120);
    await updateDoc(doc(db, 'organization', ORG_DOC_ID), {
      ownerUid: params.uid,
      ownerName,
      updatedAt: serverTimestamp(),
    });
    return {
      ...params.org,
      ownerUid: params.uid,
      ownerName,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrganizationDriveFolder(params: {
  driveRootFolderId: string;
  driveRootFolderUrl: string;
}): Promise<void> {
  const path = `organization/${ORG_DOC_ID}`;
  try {
    await updateDoc(doc(db, 'organization', ORG_DOC_ID), {
      driveRootFolderId: params.driveRootFolderId.slice(0, 128),
      driveRootFolderUrl: params.driveRootFolderUrl.slice(0, 512),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getTeamManagerByEmail(
  email: string
): Promise<ManagerMember | null> {
  const docId = emailToCleanerDocId(email);
  if (!docId) return null;
  try {
    const snap = await getDoc(doc(db, 'teamManagers', docId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ownerId: data.ownerId,
      uid: data.uid,
      name: data.name,
      email: data.email,
      phone: data.phone ?? '',
      active: Boolean(data.active),
      addedByEmail: data.addedByEmail,
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function bindTeamManagerUid(
  managerId: string,
  uid: string
): Promise<void> {
  const path = `teamManagers/${managerId}`;
  try {
    await updateDoc(doc(db, 'teamManagers', managerId), {
      uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal; rules also match by verified email
  }
}

export async function saveTeamManagerToFirestore(
  manager: ManagerMember,
  isNew: boolean
): Promise<void> {
  const path = `teamManagers/${manager.id}`;
  try {
    const ref = doc(db, 'teamManagers', manager.id);
    if (isNew) {
      const payload: Record<string, unknown> = {
        ownerId: manager.ownerId,
        name: manager.name.trim().slice(0, 120),
        email: manager.email.trim().toLowerCase().slice(0, 254),
        phone: (manager.phone ?? '').trim().slice(0, 40),
        active: Boolean(manager.active),
        addedByEmail: manager.addedByEmail.trim().toLowerCase().slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (manager.uid) payload.uid = manager.uid.slice(0, 128);
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        name: manager.name.trim().slice(0, 120),
        phone: (manager.phone ?? '').trim().slice(0, 40),
        active: Boolean(manager.active),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteTeamManagerFromFirestore(
  managerId: string
): Promise<void> {
  const path = `teamManagers/${managerId}`;
  try {
    await deleteDoc(doc(db, 'teamManagers', managerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Atomically transfers single-owner control to an existing active manager.
 * Demotes the outgoing owner to an active manager so they retain access.
 */
export async function transferOwnershipAtomic(params: {
  currentOwner: OrganizationConfig;
  currentOwnerUid: string;
  targetManager: ManagerMember;
}): Promise<{
  newOrg: OrganizationConfig;
  demotedOwner: ManagerMember;
}> {
  const { currentOwner, currentOwnerUid, targetManager } = params;
  const oldOwnerKey = emailToCleanerDocId(currentOwner.ownerEmail);
  const newOwnerUid = targetManager.uid && targetManager.uid.trim() ? targetManager.uid : 'pending';
  const newOwnerEmail = targetManager.email.trim().toLowerCase();
  const newOwnerName = targetManager.name.trim().slice(0, 120);

  const path = `organization/${ORG_DOC_ID}`;
  try {
    const batch = writeBatch(db);

    // 1. Update singleton owner record (pre-batch rules check verifies old owner + active target manager)
    batch.update(doc(db, 'organization', ORG_DOC_ID), {
      ownerUid: newOwnerUid,
      ownerEmail: newOwnerEmail,
      ownerName: newOwnerName,
      updatedAt: serverTimestamp(),
    });

    // 2. Demote outgoing owner into teamManagers as active manager
    batch.set(doc(db, 'teamManagers', oldOwnerKey), {
      ownerId: newOwnerUid,
      uid: currentOwnerUid,
      name: currentOwner.ownerName.trim().slice(0, 120),
      email: currentOwner.ownerEmail.trim().toLowerCase().slice(0, 254),
      phone: '',
      active: true,
      addedByEmail: newOwnerEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3. Remove promoted new owner from teamManagers (single owner lives in organization/primary)
    batch.delete(doc(db, 'teamManagers', targetManager.id));

    await batch.commit();

    const nowIso = new Date().toISOString();
    return {
      newOrg: {
        ...currentOwner,
        ownerUid: newOwnerUid,
        ownerEmail: newOwnerEmail,
        ownerName: newOwnerName,
        updatedAt: nowIso,
      },
      demotedOwner: {
        id: oldOwnerKey,
        ownerId: newOwnerUid,
        uid: currentOwnerUid,
        name: currentOwner.ownerName,
        email: currentOwner.ownerEmail,
        phone: '',
        active: true,
        addedByEmail: newOwnerEmail,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertManagerProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  driveRootFolderId?: string;
  driveRootFolderUrl?: string;
}): Promise<ManagerProfile> {
  const path = `managers/${params.uid}`;
  try {
    const ref = doc(db, 'managers', params.uid);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ownerId: params.uid,
      email: params.email.trim().toLowerCase(),
      displayName: (params.displayName || params.email).trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (params.driveRootFolderId) {
      payload.driveRootFolderId = params.driveRootFolderId.slice(0, 128);
    }
    if (params.driveRootFolderUrl) {
      payload.driveRootFolderUrl = params.driveRootFolderUrl.slice(0, 512);
    }

    if (existing.exists()) {
      await updateDoc(ref, {
        email: payload.email,
        displayName: payload.displayName,
        ...(params.driveRootFolderId
          ? { driveRootFolderId: payload.driveRootFolderId }
          : {}),
        ...(params.driveRootFolderUrl
          ? { driveRootFolderUrl: payload.driveRootFolderUrl }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
    return {
      ownerId: params.uid,
      email: params.email,
      displayName: params.displayName,
      driveRootFolderId: params.driveRootFolderId,
      driveRootFolderUrl: params.driveRootFolderUrl,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getCleanerRecordByEmail(
  email: string
): Promise<CleanerMember | null> {
  const docId = emailToCleanerDocId(email);
  if (!docId) return null;
  try {
    const snap = await getDoc(doc(db, 'cleaners', docId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ownerId: data.ownerId,
      name: data.name,
      email: data.email,
      phone: data.phone ?? '',
      roleTitle: data.roleTitle ?? 'Cleaner',
      active: Boolean(data.active),
      assignedSiteIds: Array.isArray(data.assignedSiteIds) ? data.assignedSiteIds : [],
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function fetchWorkspaceData(
  isCleanerOnly: boolean,
  userUid: string
): Promise<{
  sites: CleaningJob[];
  teamManagers: ManagerMember[];
  cleaners: CleanerMember[];
  submissions: CleaningPhoto[];
  reports: SentReportLog[];
}> {
  const sites: CleaningJob[] = [];
  const teamManagers: ManagerMember[] = [];
  const cleaners: CleanerMember[] = [];
  const submissions: CleaningPhoto[] = [];
  const reports: SentReportLog[] = [];

  try {
    const sitesQuery = query(collection(db, 'sites'), limit(100));
    const sitesSnap = await getDocs(sitesQuery);
    for (const d of sitesSnap.docs) {
      const data = d.data();
      sites.push({
        id: d.id,
        ownerId: data.ownerId,
        clientName: data.clientName,
        siteAddress: data.siteAddress,
        clientEmail: data.clientEmail,
        crewLead: data.crewLead,
        serviceDate: data.serviceDate,
        areas: Array.isArray(data.areas) ? data.areas : [],
        dailySummaryEnabled: Boolean(data.dailySummaryEnabled),
        summarySendTime: data.summarySendTime ?? '18:00',
        summaryTimezone: data.summaryTimezone ?? 'America/Los_Angeles',
        summaryDays: Array.isArray(data.summaryDays)
          ? (data.summaryDays as WeekdayCode[])
          : undefined,
        lastSummarySentAt: data.lastSummarySentAt,
        driveFolderId: data.driveFolderId,
        driveFolderUrl: data.driveFolderUrl,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sites');
  }

  if (!isCleanerOnly) {
    try {
      const managersSnap = await getDocs(
        query(collection(db, 'teamManagers'), limit(50))
      );
      for (const d of managersSnap.docs) {
        const data = d.data();
        teamManagers.push({
          id: d.id,
          ownerId: data.ownerId,
          uid: data.uid,
          name: data.name,
          email: data.email,
          phone: data.phone ?? '',
          active: Boolean(data.active),
          addedByEmail: data.addedByEmail,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'teamManagers');
    }

    try {
      const cleanersSnap = await getDocs(
        query(collection(db, 'cleaners'), limit(100))
      );
      for (const d of cleanersSnap.docs) {
        const data = d.data();
        cleaners.push({
          id: d.id,
          ownerId: data.ownerId,
          name: data.name,
          email: data.email,
          phone: data.phone ?? '',
          roleTitle: data.roleTitle ?? 'Cleaner',
          active: Boolean(data.active),
          assignedSiteIds: Array.isArray(data.assignedSiteIds)
            ? data.assignedSiteIds
            : [],
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'cleaners');
    }

    try {
      const reportsSnap = await getDocs(
        query(collection(db, 'reports'), limit(100))
      );
      for (const d of reportsSnap.docs) {
        const data = d.data();
        reports.push({
          id: d.id,
          ownerId: data.ownerId,
          jobId: data.siteId,
          clientName: data.clientName,
          recipientEmail: data.recipientEmail,
          subject: data.subject,
          photoCount: data.photoCount,
          noteCount: typeof data.noteCount === 'number' ? data.noteCount : 0,
          uploadedCount: data.uploadedCount,
          gmailMessageId: data.gmailMessageId,
          sentAt: tsToIso(data.sentAt),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'reports');
    }
  }

  try {
    const submissionsQuery = isCleanerOnly
      ? query(
          collection(db, 'submissions'),
          where('submittedByUid', '==', userUid),
          limit(150)
        )
      : query(collection(db, 'submissions'), limit(200));
    const subsSnap = await getDocs(submissionsQuery);
    for (const d of subsSnap.docs) {
      const data = d.data();
      submissions.push({
        id: d.id,
        ownerId: data.ownerId,
        jobId: data.siteId,
        areaId: data.areaId,
        cleanerId: data.cleanerId,
        cleanerName: data.cleanerName,
        cleanerEmail: data.cleanerEmail,
        submittedByUid: data.submittedByUid,
        fileName: data.fileName,
        originalSrc: data.previewSrc,
        annotations: Array.isArray(data.annotations) ? data.annotations : [],
        status: data.status,
        note: data.note ?? '',
        capturedAt: data.capturedAt,
        uploadStatus: data.uploadStatus,
        driveFileId: data.driveFileId,
        driveWebViewLink: data.driveWebViewLink,
        reportId: data.reportId,
        archivedAt: data.archivedAt,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'submissions');
  }

  return { sites, teamManagers, cleaners, submissions, reports };
}

export function subscribeToSubmissions(
  onData: (submissions: CleaningPhoto[]) => void,
  options?: { isCleanerOnly?: boolean; userUid?: string }
): () => void {
  const q =
    options?.isCleanerOnly && options.userUid
      ? query(
          collection(db, 'submissions'),
          where('submittedByUid', '==', options.userUid),
          limit(200)
        )
      : query(collection(db, 'submissions'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items: CleaningPhoto[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        items.push({
          id: d.id,
          ownerId: data.ownerId,
          jobId: data.siteId,
          areaId: data.areaId,
          cleanerId: data.cleanerId,
          cleanerName: data.cleanerName,
          cleanerEmail: data.cleanerEmail,
          submittedByUid: data.submittedByUid,
          fileName: data.fileName,
          originalSrc: data.previewSrc,
          annotations: Array.isArray(data.annotations) ? data.annotations : [],
          status: data.status,
          note: data.note ?? '',
          capturedAt: data.capturedAt,
          uploadStatus: data.uploadStatus,
          driveFileId: data.driveFileId,
          driveWebViewLink: data.driveWebViewLink,
          reportId: data.reportId,
          archivedAt: data.archivedAt,
        });
      }
      onData(items);
    },
    () => {
      // Ignore transient listener errors; foreground fetches remain intact
    }
  );
}

export function subscribeToCleanerRecord(
  cleanerId: string,
  onData: (cleaner: CleanerMember | null) => void
): () => void {
  const ref = doc(db, 'cleaners', cleanerId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        id: snap.id,
        ownerId: data.ownerId,
        name: data.name,
        email: data.email,
        phone: data.phone ?? '',
        roleTitle: data.roleTitle ?? 'Cleaner',
        active: Boolean(data.active),
        assignedSiteIds: Array.isArray(data.assignedSiteIds) ? data.assignedSiteIds : [],
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      });
    },
    () => {
      // Keep last known cleaner state on transient disconnect
    }
  );
}

export async function saveSiteToFirestore(
  ownerId: string,
  site: CleaningJob,
  isNew: boolean
): Promise<void> {
  const path = `sites/${site.id}`;
  try {
    const ref = doc(db, 'sites', site.id);
    const baseData: Record<string, unknown> = {
      ownerId: ownerId || 'pending',
      clientName: site.clientName.trim().slice(0, 140),
      siteAddress: site.siteAddress.trim().slice(0, 240),
      clientEmail: site.clientEmail.trim().toLowerCase().slice(0, 254),
      crewLead: site.crewLead.trim().slice(0, 120),
      serviceDate: site.serviceDate.slice(0, 10),
      areas: site.areas.slice(0, 30),
      dailySummaryEnabled: Boolean(site.dailySummaryEnabled),
      summarySendTime: site.summarySendTime,
      summaryTimezone: site.summaryTimezone.slice(0, 64),
      updatedAt: serverTimestamp(),
    };
    if (site.driveFolderId) baseData.driveFolderId = site.driveFolderId.slice(0, 128);
    if (site.driveFolderUrl) baseData.driveFolderUrl = site.driveFolderUrl.slice(0, 512);
    if (site.lastSummarySentAt) {
      baseData.lastSummarySentAt = site.lastSummarySentAt.slice(0, 64);
    }

    if (isNew) {
      await setDoc(ref, { ...baseData, createdAt: serverTimestamp() });
    } else {
      const { ownerId: _ignore, ...updateFields } = baseData;
      await updateDoc(ref, updateFields);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteSiteFromFirestore(siteId: string): Promise<void> {
  const path = `sites/${siteId}`;
  try {
    await deleteDoc(doc(db, 'sites', siteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCleanerToFirestore(
  ownerId: string,
  cleaner: CleanerMember,
  isNew: boolean
): Promise<void> {
  const path = `cleaners/${cleaner.id}`;
  try {
    const ref = doc(db, 'cleaners', cleaner.id);
    if (isNew) {
      await setDoc(ref, {
        ownerId: ownerId || 'pending',
        name: cleaner.name.trim().slice(0, 120),
        email: cleaner.email.trim().toLowerCase().slice(0, 254),
        phone: (cleaner.phone ?? '').trim().slice(0, 40),
        roleTitle: (cleaner.roleTitle ?? 'Cleaner').trim().slice(0, 80),
        active: Boolean(cleaner.active),
        assignedSiteIds: cleaner.assignedSiteIds.slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: cleaner.name.trim().slice(0, 120),
        phone: (cleaner.phone ?? '').trim().slice(0, 40),
        roleTitle: (cleaner.roleTitle ?? 'Cleaner').trim().slice(0, 80),
        active: Boolean(cleaner.active),
        assignedSiteIds: cleaner.assignedSiteIds.slice(0, 50),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteCleanerFromFirestore(cleanerId: string): Promise<void> {
  const path = `cleaners/${cleanerId}`;
  try {
    await deleteDoc(doc(db, 'cleaners', cleanerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSubmissionToFirestore(params: {
  ownerId: string;
  submittedByUid: string;
  photo: CleaningPhoto;
  isNew: boolean;
}): Promise<void> {
  const { ownerId, submittedByUid, photo, isNew } = params;
  const path = `submissions/${photo.id}`;
  try {
    const ref = doc(db, 'submissions', photo.id);
    const rawSrc = (photo.annotatedSrc || photo.originalSrc || '').trim();
    const compressedPreview = rawSrc ? await compressImageForSync(rawSrc) : '';

    if (isNew) {
      const docData: Record<string, unknown> = {
        ownerId: ownerId || 'pending',
        siteId: photo.jobId,
        areaId: photo.areaId,
        cleanerId: photo.cleanerId,
        cleanerName: photo.cleanerName.trim().slice(0, 120),
        cleanerEmail: photo.cleanerEmail.trim().toLowerCase().slice(0, 254),
        submittedByUid,
        fileName: photo.fileName.trim().slice(0, 180),
        previewSrc: compressedPreview,
        annotations: photo.annotations.slice(0, 40),
        status: photo.status,
        note: photo.note.trim().slice(0, 1000),
        capturedAt: photo.capturedAt.slice(0, 64),
        uploadStatus: photo.uploadStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photo.driveFileId) docData.driveFileId = photo.driveFileId.slice(0, 128);
      if (photo.driveWebViewLink) {
        docData.driveWebViewLink = photo.driveWebViewLink.slice(0, 512);
      }
      if (photo.reportId) docData.reportId = photo.reportId.slice(0, 128);
      if (photo.archivedAt) docData.archivedAt = photo.archivedAt.slice(0, 64);
      await setDoc(ref, docData);
    } else {
      const updateData: Record<string, unknown> = {
        areaId: photo.areaId,
        fileName: photo.fileName.trim().slice(0, 180),
        previewSrc: compressedPreview,
        annotations: photo.annotations.slice(0, 40),
        status: photo.status,
        note: photo.note.trim().slice(0, 1000),
        uploadStatus: photo.uploadStatus,
        updatedAt: serverTimestamp(),
      };
      if (photo.driveFileId) updateData.driveFileId = photo.driveFileId.slice(0, 128);
      if (photo.driveWebViewLink) {
        updateData.driveWebViewLink = photo.driveWebViewLink.slice(0, 512);
      }
      if (photo.reportId) updateData.reportId = photo.reportId.slice(0, 128);
      if (photo.archivedAt) updateData.archivedAt = photo.archivedAt.slice(0, 64);
      await updateDoc(ref, updateData);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteSubmissionFromFirestore(submissionId: string): Promise<void> {
  const path = `submissions/${submissionId}`;
  try {
    await deleteDoc(doc(db, 'submissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function archiveSubmissionsInFirestore(
  submissionIds: string[],
  reportId: string,
  archivedAt: string
): Promise<void> {
  if (submissionIds.length === 0) return;
  const chunkSize = 400;
  try {
    for (let i = 0; i < submissionIds.length; i += chunkSize) {
      const slice = submissionIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const id of slice) {
        batch.update(doc(db, 'submissions', id), {
          reportId: reportId.slice(0, 128),
          archivedAt: archivedAt.slice(0, 64),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `submissions/archive-${reportId}`);
  }
}

export async function saveReportLogToFirestore(
  ownerId: string,
  report: SentReportLog
): Promise<void> {
  const path = `reports/${report.id}`;
  try {
    const docData: Record<string, unknown> = {
      ownerId: ownerId || 'pending',
      siteId: report.jobId,
      clientName: report.clientName.trim().slice(0, 140),
      recipientEmail: report.recipientEmail.trim().toLowerCase().slice(0, 254),
      subject: report.subject.trim().slice(0, 240),
      photoCount: report.photoCount,
      noteCount: report.noteCount ?? 0,
      uploadedCount: report.uploadedCount,
      sentAt: serverTimestamp(),
    };
    if (report.gmailMessageId) {
      docData.gmailMessageId = report.gmailMessageId.slice(0, 128);
    }
    await setDoc(doc(db, 'reports', report.id), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteArchivedReportInFirestore(params: {
  reportId: string;
  submissionIds: string[];
  deleteReportDoc: boolean;
}): Promise<void> {
  const { reportId, submissionIds, deleteReportDoc } = params;
  const ops: Array<{ collectionName: 'reports' | 'submissions'; id: string }> = [];
  if (deleteReportDoc && reportId) {
    ops.push({ collectionName: 'reports', id: reportId });
  }
  const seen = new Set<string>();
  for (const id of submissionIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ops.push({ collectionName: 'submissions', id });
  }
  if (ops.length === 0) return;

  const chunkSize = 400;
  try {
    for (let i = 0; i < ops.length; i += chunkSize) {
      const slice = ops.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of slice) {
        batch.delete(doc(db, item.collectionName, item.id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}
