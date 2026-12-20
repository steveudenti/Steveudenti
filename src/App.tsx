import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AuthenticatedRole,
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  ManagerMember,
  ManagerProfile,
  ManagerTab,
  OrganizationConfig,
  PhotoAnnotation,
  PhotoStatus,
  SentReportLog,
  ThemeSettings,
  WorkspaceMode,
} from './types/cleaning';
import {
  applyThemeToDocument,
  getThemeAccentColor,
  readStoredThemeSettings,
  writeStoredThemeSettings,
} from './utils/colorSchemes';
import { loadPersistedState, savePersistedState } from './utils/storage';
import { DEFAULT_TIMEZONE, SEED_CLEANERS, SEED_JOBS, SEED_PHOTOS } from './utils/seedData';
import {
  compileEndOfDaySummary,
  getActiveSubmissions,
  getJobStats,
  isArchivedSubmission,
  isNoteOnlySubmission,
} from './utils/reportUtils';
import {
  mergeSiteAreas,
  normalizeCleanerDocId,
  normalizeTeamRole,
} from './utils/scheduleUtils';
import type { SiteFormInput } from './components/CreateSiteModal';
import {
  getAccessToken,
  googleLogout,
  googleSignInCleaner,
  googleSignInManager,
  initGoogleAuth,
} from './services/googleAuth';
import {
  ensureJobDriveFolder,
  ensureRootDriveFolder,
  uploadPhotoToDrive,
} from './services/googleDrive';
import { sendSummaryEmailViaGmail } from './services/gmailService';
import { testFirestoreConnection } from './services/firebaseClient';
import {
  archiveSubmissionsInFirestore,
  bindOwnerUidIfNeeded,
  bindTeamManagerUid,
  claimOwnership,
  deleteArchivedReportInFirestore,
  deleteCleanerFromFirestore,
  deleteSiteFromFirestore,
  deleteSubmissionFromFirestore,
  deleteTeamManagerFromFirestore,
  fetchWorkspaceData,
  getCleanerRecordByEmail,
  getOrganizationConfig,
  getPublicBranding,
  getTeamManagerByEmail,
  saveCleanerToFirestore,
  savePublicBrandingLogo,
  savePublicBrandingTheme,
  saveReportLogToFirestore,
  saveSiteToFirestore,
  saveSubmissionToFirestore,
  saveTeamManagerToFirestore,
  subscribeToCleanerRecord,
  subscribeToSubmissions,
  transferOwnershipAtomic,
  updateOrganizationDriveFolder,
  upsertManagerProfile,
} from './services/firestoreSync';
import { TopBar } from './components/TopBar';
import { LoginScreen } from './components/LoginScreen';
import { ManagerDashboard } from './components/ManagerDashboard';
import { CleanerWorkspace } from './components/CleanerWorkspace';
import { PhotoAnnotatorModal } from './components/PhotoAnnotatorModal';

const ROLE_STORAGE_KEY = 'clearsweep_selected_role';
const BRANDING_LOGO_STORAGE_KEY = 'field_app_branding_logo_v1';

function readStoredLogo(): string | null {
  try {
    const val = localStorage.getItem(BRANDING_LOGO_STORAGE_KEY);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

function writeStoredLogo(logoDataUrl: string | null): void {
  try {
    if (logoDataUrl && logoDataUrl.trim()) {
      localStorage.setItem(BRANDING_LOGO_STORAGE_KEY, logoDataUrl);
    } else {
      localStorage.removeItem(BRANDING_LOGO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function readStoredRole(): WorkspaceMode {
  try {
    const val = sessionStorage.getItem(ROLE_STORAGE_KEY);
    return val === 'manager' ? 'manager' : 'cleaner';
  } catch {
    return 'cleaner';
  }
}

function writeStoredRole(role: WorkspaceMode): void {
  try {
    sessionStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [organization, setOrganization] = useState<OrganizationConfig | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(() => readStoredLogo());
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() =>
    readStoredThemeSettings()
  );
  const [teamManagers, setTeamManagers] = useState<ManagerMember[]>([]);
  const [jobs, setJobs] = useState<CleaningJob[]>([]);
  const [cleaners, setCleaners] = useState<CleanerMember[]>([]);
  const [photos, setPhotos] = useState<CleaningPhoto[]>([]);
  const [reports, setReports] = useState<SentReportLog[]>([]);
  const [activeJobId, setActiveJobId] = useState<string>('');
  const [activeCleanerId, setActiveCleanerId] = useState<string>('');

  // Role login state (no post-login role toggle)
  const [loginRole, setLoginRole] = useState<WorkspaceMode>(() => readStoredRole());
  const [authenticatedRole, setAuthenticatedRole] = useState<AuthenticatedRole | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [managerTab, setManagerTab] = useState<ManagerTab>('sites');
  const [annotatingPhotoId, setAnnotatingPhotoId] = useState<string | null>(null);

  // Auth & Cloud Workspace state
  const [userUid, setUserUid] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userDisplayName, setUserDisplayName] = useState<string>('');
  const [ownerUid, setOwnerUid] = useState<string | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isResolvingRole, setIsResolvingRole] = useState(false);
  const [managerProfile, setManagerProfile] = useState<ManagerProfile | null>(null);
  const [isPairingDrive, setIsPairingDrive] = useState(false);
  const [showSyncSeedBanner, setShowSyncSeedBanner] = useState(false);
  const [isSyncingSeed, setIsSyncingSeed] = useState(false);

  // Cloud Upload state
  const [isUploadingId, setIsUploadingId] = useState<string | null>(null);
  const [isBatchUploading, setIsBatchUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const explicitSignInActiveRef = useRef(false);
  const autoUploadInFlightRef = useRef<Set<string>>(new Set());
  const autoUploadBusyRef = useRef(false);

  const isStaffUser =
    authenticatedRole === 'owner' || authenticatedRole === 'manager';

  // Initial local hydration, public branding logo & Firestore connectivity check
  useEffect(() => {
    let mounted = true;
    void testFirestoreConnection();
    getPublicBranding().then((branding) => {
      if (!mounted) return;
      setLogoDataUrl(branding.logoDataUrl);
      writeStoredLogo(branding.logoDataUrl);
      setThemeSettings(branding.theme);
      writeStoredThemeSettings(branding.theme);
    });
    loadPersistedState().then((state) => {
      if (!mounted) return;
      setJobs(state.jobs);
      setCleaners(state.cleaners);
      setPhotos(state.photos);
      setReports(state.reports);
      setActiveJobId(state.activeJobId);
      setActiveCleanerId(state.activeCleanerId);
      setIsLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync browser favicon with owner-selected company logo
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    if (logoDataUrl) {
      link.href = logoDataUrl;
    } else {
      link.href = '/icon.svg';
    }
  }, [logoDataUrl]);

  // Sync document theme attributes, custom CSS variables, and browser theme-color
  useEffect(() => {
    applyThemeToDocument(themeSettings);
  }, [themeSettings]);

  const handleSaveLogo = async (nextLogo: string | null) => {
    if (authenticatedRole !== 'owner') {
      throw new Error('Only the company owner can update the logo.');
    }
    await savePublicBrandingLogo(nextLogo);
    setLogoDataUrl(nextLogo);
    writeStoredLogo(nextLogo);
  };

  const handleSaveTheme = async (nextTheme: ThemeSettings) => {
    if (authenticatedRole !== 'owner') {
      throw new Error('Only the company owner can update the color scheme.');
    }
    const previous = themeSettings;
    setThemeSettings(nextTheme);
    writeStoredThemeSettings(nextTheme);
    try {
      await savePublicBrandingTheme(nextTheme);
    } catch (err) {
      setThemeSettings(previous);
      writeStoredThemeSettings(previous);
      throw err;
    }
  };

  // Persist locally to IndexedDB whenever staff workspace state updates
  useEffect(() => {
    if (!isLoaded || !isStaffUser) return;
    void savePersistedState({
      jobs,
      cleaners,
      photos,
      reports,
      activeJobId,
      activeCleanerId,
    });
  }, [isLoaded, isStaffUser, jobs, cleaners, photos, reports, activeJobId, activeCleanerId]);

  const resetSessionState = () => {
    setUserUid(null);
    setUserEmail(null);
    setUserDisplayName('');
    setOwnerUid(null);
    setHasToken(false);
    setAuthenticatedRole(null);
    setOrganization(null);
    setTeamManagers([]);
    setManagerProfile(null);
    setShowSyncSeedBanner(false);
    setCloudError(null);
  };

  const resolveAuthenticatedUser = async (
    user: {
      uid: string;
      email: string | null;
      displayName: string | null;
    },
    requestedRole: WorkspaceMode
  ): Promise<boolean> => {
    const emailLower = (user.email ?? '').trim().toLowerCase();
    const displayName = (user.displayName ?? emailLower).trim();
    setIsResolvingRole(true);
    setAuthError(null);
    setCloudError(null);

    try {
      if (!emailLower) {
        await googleLogout();
        resetSessionState();
        setAuthError('A verified Google email address is required to sign in.');
        return false;
      }

      if (requestedRole === 'cleaner') {
        const cleanerRecord = await getCleanerRecordByEmail(emailLower);
        if (!cleanerRecord) {
          await googleLogout();
          resetSessionState();
          setAuthError(
            `No team member account found for ${emailLower}. Ask your manager to add this email under Team & Roles first.`
          );
          return false;
        }
        if (!cleanerRecord.active) {
          await googleLogout();
          resetSessionState();
          setAuthError(
            `Team access for ${emailLower} is paused. Contact your manager to restore it.`
          );
          return false;
        }

        const org = await getOrganizationConfig().catch(() => null);
        writeStoredRole('cleaner');
        setLoginRole('cleaner');
        setOrganization(org);
        setUserUid(user.uid);
        setUserEmail(emailLower);
        setUserDisplayName(displayName || cleanerRecord.name);
        setOwnerUid(org?.ownerUid || cleanerRecord.ownerId || user.uid);
        setAuthenticatedRole('cleaner');
        setCleaners([cleanerRecord]);
        setActiveCleanerId(cleanerRecord.id);
        setShowSyncSeedBanner(false);

        const data = await fetchWorkspaceData(true, user.uid);
        setJobs(data.sites);
        setActiveJobId(data.sites[0]?.id ?? '');
        setPhotos(data.submissions);
        setReports([]);
        return true;
      }

      // requestedRole === 'manager' -> strictly enforce single-owner + authorized managers allowlist
      let org = await getOrganizationConfig();
      let resolvedRole: 'owner' | 'manager' | null = null;

      if (!org) {
        // Very first verified user to sign in becomes the sole company owner!
        org = await claimOwnership({
          uid: user.uid,
          email: emailLower,
          displayName,
        });
        resolvedRole = 'owner';
      } else if (
        org.ownerUid === user.uid ||
        org.ownerEmail.trim().toLowerCase() === emailLower
      ) {
        // Bind UID on first sign-in after receiving transferred ownership
        if (org.ownerUid !== user.uid) {
          org = await bindOwnerUidIfNeeded({
            org,
            uid: user.uid,
            displayName,
          });
        }
        resolvedRole = 'owner';
      } else {
        const managerRecord = await getTeamManagerByEmail(emailLower);
        if (!managerRecord) {
          await googleLogout();
          resetSessionState();
          setAuthError(
            `Access denied. ${emailLower} is not authorized as an owner or manager. Ask the company owner to add your email under Team & Roles.`
          );
          return false;
        }
        if (!managerRecord.active) {
          await googleLogout();
          resetSessionState();
          setAuthError(
            `Manager access for ${emailLower} is paused. Contact the company owner to restore it.`
          );
          return false;
        }
        if (managerRecord.uid !== user.uid) {
          await bindTeamManagerUid(managerRecord.id, user.uid);
        }
        resolvedRole = 'manager';
      }

      writeStoredRole('manager');
      setLoginRole('manager');
      setOrganization(org);
      setUserUid(user.uid);
      setUserEmail(emailLower);
      setUserDisplayName(displayName);
      setOwnerUid(org.ownerUid);
      setAuthenticatedRole(resolvedRole);

      const profile = await upsertManagerProfile({
        uid: user.uid,
        email: emailLower,
        displayName,
      });
      setManagerProfile((prev) => ({
        ...profile,
        driveRootFolderId:
          profile.driveRootFolderId ?? org?.driveRootFolderId ?? prev?.driveRootFolderId,
        driveRootFolderUrl:
          profile.driveRootFolderUrl ?? org?.driveRootFolderUrl ?? prev?.driveRootFolderUrl,
      }));

      const data = await fetchWorkspaceData(false, user.uid);
      setTeamManagers(data.teamManagers);
      setJobs(data.sites);
      setActiveJobId((prev) =>
        data.sites.some((s) => s.id === prev) ? prev : data.sites[0]?.id ?? ''
      );
      setCleaners(data.cleaners);
      setActiveCleanerId((prev) =>
        data.cleaners.some((c) => c.id === prev)
          ? prev
          : data.cleaners[0]?.id ?? ''
      );
      setPhotos(data.submissions);
      setReports(data.reports);

      const cloudCompletelyEmpty =
        data.sites.length === 0 &&
        data.cleaners.length === 0 &&
        data.submissions.length === 0 &&
        data.reports.length === 0;
      setShowSyncSeedBanner(cloudCompletelyEmpty);
      return true;
    } catch (err) {
      await googleLogout().catch(() => {});
      resetSessionState();
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to verify your account access. Please try signing in again.'
      );
      return false;
    } finally {
      setIsResolvingRole(false);
    }
  };

  useEffect(() => {
    const unsubscribe = initGoogleAuth(({ user, hasToken: tokenPresent }) => {
      setAuthReady(true);
      setHasToken(tokenPresent);

      if (explicitSignInActiveRef.current) {
        return;
      }

      if (user) {
        const storedRole = readStoredRole();
        void resolveAuthenticatedUser(
          {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
          },
          storedRole
        );
      } else {
        resetSessionState();
      }
    });
    return unsubscribe;
  }, []);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) ?? jobs[0] ?? null,
    [jobs, activeJobId]
  );

  const activeCleaner = useMemo(
    () => cleaners.find((c) => c.id === activeCleanerId) ?? cleaners[0] ?? null,
    [cleaners, activeCleanerId]
  );

  const activeJobStats = useMemo(
    () => (activeJob ? getJobStats(activeJob, photos) : null),
    [activeJob, photos]
  );

  const annotatingPhoto = useMemo(
    () => photos.find((p) => p.id === annotatingPhotoId) ?? null,
    [photos, annotatingPhotoId]
  );

  const annotatingAreas = useMemo(() => {
    if (!annotatingPhoto) return activeJob?.areas ?? [];
    return (
      jobs.find((j) => j.id === annotatingPhoto.jobId)?.areas ??
      activeJob?.areas ??
      []
    );
  }, [annotatingPhoto, jobs, activeJob]);

  const handleSignInManager = async () => {
    explicitSignInActiveRef.current = true;
    setIsSigningIn(true);
    setAuthError(null);
    setCloudError(null);
    try {
      const res = await googleSignInManager();
      setHasToken(true);
      await resolveAuthenticatedUser(
        {
          uid: res.user.uid,
          email: res.user.email,
          displayName: res.user.displayName,
        },
        'manager'
      );
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or could not complete.'
      );
    } finally {
      setIsSigningIn(false);
      explicitSignInActiveRef.current = false;
    }
  };

  const handleSignInCleaner = async () => {
    explicitSignInActiveRef.current = true;
    setIsSigningIn(true);
    setAuthError(null);
    setCloudError(null);
    try {
      const res = await googleSignInCleaner();
      setHasToken(false);
      await resolveAuthenticatedUser(
        {
          uid: res.user.uid,
          email: res.user.email,
          displayName: res.user.displayName,
        },
        'cleaner'
      );
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or could not complete.'
      );
    } finally {
      setIsSigningIn(false);
      explicitSignInActiveRef.current = false;
    }
  };

  const handleSignOut = async () => {
    explicitSignInActiveRef.current = true;
    try {
      await googleLogout();
      resetSessionState();
      setAuthError(null);
    } finally {
      explicitSignInActiveRef.current = false;
    }
  };

  const handlePairDrive = async () => {
    setCloudError(null);
    const token = getAccessToken();
    if (!token) {
      setCloudError('Pair your Google account first to connect Google Drive.');
      return;
    }
    setIsPairingDrive(true);
    try {
      const root = await ensureRootDriveFolder(token);
      if (userUid && userEmail) {
        const updated = await upsertManagerProfile({
          uid: userUid,
          email: userEmail,
          displayName: userDisplayName || userEmail,
          driveRootFolderId: root.folderId,
          driveRootFolderUrl: root.folderUrl,
        });
        setManagerProfile(updated);
        if (authenticatedRole === 'owner') {
          await updateOrganizationDriveFolder({
            driveRootFolderId: root.folderId,
            driveRootFolderUrl: root.folderUrl,
          }).catch(() => {});
          setOrganization((prev) =>
            prev
              ? {
                  ...prev,
                  driveRootFolderId: root.folderId,
                  driveRootFolderUrl: root.folderUrl,
                }
              : prev
          );
        }
      }
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Could not pair Google Drive folder.'
      );
    } finally {
      setIsPairingDrive(false);
    }
  };

  const handleSyncSeedToCloud = async () => {
    if (!ownerUid || !userUid || !isStaffUser) return;
    setIsSyncingSeed(true);
    setCloudError(null);
    try {
      for (const site of SEED_JOBS) {
        await saveSiteToFirestore(ownerUid, site, true);
      }
      for (const cleaner of SEED_CLEANERS) {
        await saveCleanerToFirestore(ownerUid, cleaner, true);
      }
      for (const photo of SEED_PHOTOS) {
        await saveSubmissionToFirestore({
          ownerId: ownerUid,
          submittedByUid: userUid,
          photo,
          isNew: true,
        });
      }
      setJobs(SEED_JOBS);
      setActiveJobId(SEED_JOBS[0].id);
      setCleaners(SEED_CLEANERS);
      setActiveCleanerId(SEED_CLEANERS[0].id);
      setPhotos(SEED_PHOTOS);
      setShowSyncSeedBanner(false);
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Could not copy sample workspace data to Firestore.'
      );
    } finally {
      setIsSyncingSeed(false);
    }
  };

  const handleCreateSite = (input: {
    clientName: string;
    siteAddress: string;
    clientEmail: string;
    crewLead: string;
    initialAreas: string[];
    dailySummaryEnabled: boolean;
    summarySendTime: string;
    summaryTimezone: string;
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const newJobId = `job-${Date.now()}`;
    const effectiveOwnerId = ownerUid ?? userUid ?? 'pending';
    const newJob: CleaningJob = {
      id: newJobId,
      ownerId: effectiveOwnerId,
      clientName: input.clientName,
      siteAddress: input.siteAddress,
      clientEmail: input.clientEmail,
      crewLead: input.crewLead,
      serviceDate: today,
      dailySummaryEnabled: input.dailySummaryEnabled,
      summarySendTime: input.summarySendTime,
      summaryTimezone: input.summaryTimezone,
      areas: input.initialAreas.map((name, idx) => ({
        id: `area-${Date.now()}-${idx}`,
        name,
        checklistDone: false,
        checklistNote: '',
      })),
    };
    setJobs((prev) => [newJob, ...prev]);
    setActiveJobId(newJobId);
    setShowSyncSeedBanner(false);
    if (isStaffUser) {
      void saveSiteToFirestore(effectiveOwnerId, newJob, true).catch((err) => {
        setCloudError(
          err instanceof Error ? err.message : 'Failed to save site to cloud.'
        );
      });
    }
  };

  const handleUpdateSite = (siteId: string, input: SiteFormInput) => {
    const previous = jobs.find((site) => site.id === siteId);
    if (!previous) return;
    const updatedSite: CleaningJob = {
      ...previous,
      clientName: input.clientName,
      siteAddress: input.siteAddress,
      clientEmail: input.clientEmail,
      crewLead: input.crewLead,
      dailySummaryEnabled: input.dailySummaryEnabled,
      summarySendTime: input.summarySendTime,
      summaryTimezone: input.summaryTimezone,
      areas: mergeSiteAreas(previous.areas, input.initialAreas),
    };
    setJobs((prev) =>
      prev.map((site) => (site.id === siteId ? updatedSite : site))
    );
    if (isStaffUser && ownerUid) {
      void saveSiteToFirestore(ownerUid, updatedSite, false).catch((err) => {
        setJobs((prev) =>
          prev.map((site) => (site.id === siteId ? previous : site))
        );
        setCloudError(
          err instanceof Error ? err.message : 'Failed to update job site in cloud.'
        );
      });
    }
  };

  const handleDeleteSite = (siteId: string) => {
    const photosToDelete = photos.filter((p) => p.jobId === siteId);
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== siteId);
      if (activeJobId === siteId) {
        setActiveJobId(next[0]?.id ?? '');
      }
      return next;
    });
    setPhotos((prev) => prev.filter((p) => p.jobId !== siteId));

    if (isStaffUser) {
      void deleteSiteFromFirestore(siteId).catch((err) => {
        setCloudError(
          err instanceof Error ? err.message : 'Failed to delete site from cloud.'
        );
      });
      for (const p of photosToDelete) {
        void deleteSubmissionFromFirestore(p.id).catch(() => {});
      }
    }
  };

  const handleUpdateSiteSchedule = (
    siteId: string,
    patch: Partial<Pick<CleaningJob, 'dailySummaryEnabled' | 'summarySendTime'>>
  ) => {
    const previous = jobs.find((site) => site.id === siteId);
    if (!previous) return;
    const updatedSite: CleaningJob = { ...previous, ...patch };
    setJobs((prev) =>
      prev.map((site) => (site.id === siteId ? updatedSite : site))
    );
    if (isStaffUser && ownerUid) {
      void saveSiteToFirestore(ownerUid, updatedSite, false).catch((err) => {
        setJobs((prev) =>
          prev.map((site) => (site.id === siteId ? previous : site))
        );
        setCloudError(
          err instanceof Error ? err.message : 'Failed to update schedule in cloud.'
        );
      });
    }
  };

  const handleToggleAreaChecklist = (siteId: string, areaId: string) => {
    const previous = jobs.find((site) => site.id === siteId);
    if (!previous) return;
    const updatedSite: CleaningJob = {
      ...previous,
      areas: previous.areas.map((a) =>
        a.id === areaId ? { ...a, checklistDone: !a.checklistDone } : a
      ),
    };
    setJobs((prev) =>
      prev.map((site) => (site.id === siteId ? updatedSite : site))
    );
    if (isStaffUser && ownerUid) {
      void saveSiteToFirestore(ownerUid, updatedSite, false).catch((err) => {
        setJobs((prev) =>
          prev.map((site) => (site.id === siteId ? previous : site))
        );
        setCloudError(
          err instanceof Error ? err.message : 'Failed to update area status in cloud.'
        );
      });
    }
  };

  // Owner-only Manager CRUD + Ownership Transfer
  const handleAddManager = async (input: {
    name: string;
    email: string;
    phone: string;
  }): Promise<string | null> => {
    if (authenticatedRole !== 'owner' || !userEmail || !ownerUid) {
      return 'Only the company owner can add managers.';
    }
    const docId = normalizeCleanerDocId(input.email);
    if (!docId) {
      return 'Enter a valid email address for this manager.';
    }
    const newManager: ManagerMember = {
      id: docId,
      ownerId: ownerUid,
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: input.phone,
      active: true,
      addedByEmail: userEmail,
      createdAt: new Date().toISOString(),
    };
    try {
      await saveTeamManagerToFirestore(newManager, true);
      setTeamManagers((prev) => [newManager, ...prev]);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Failed to add manager.';
    }
  };

  const handleToggleManagerActive = (managerId: string) => {
    if (authenticatedRole !== 'owner') return;
    const previous = teamManagers.find((m) => m.id === managerId);
    if (!previous) return;
    const updated: ManagerMember = { ...previous, active: !previous.active };
    setCloudError(null);
    setTeamManagers((prev) =>
      prev.map((m) => (m.id === managerId ? updated : m))
    );
    void saveTeamManagerToFirestore(updated, false).catch((err) => {
      setTeamManagers((prev) =>
        prev.map((m) => (m.id === managerId ? previous : m))
      );
      setCloudError(
        err instanceof Error ? err.message : 'Failed to update manager status.'
      );
    });
  };

  const handleDeleteManager = (managerId: string) => {
    if (authenticatedRole !== 'owner') return;
    setTeamManagers((prev) => prev.filter((m) => m.id !== managerId));
    void deleteTeamManagerFromFirestore(managerId).catch((err) => {
      setCloudError(
        err instanceof Error ? err.message : 'Failed to remove manager.'
      );
    });
  };

  const handleTransferOwnership = async (targetManagerId: string) => {
    if (authenticatedRole !== 'owner' || !organization || !userUid) {
      throw new Error('Only the current owner can transfer ownership.');
    }
    const target = teamManagers.find((m) => m.id === targetManagerId && m.active);
    if (!target) {
      throw new Error('Select an active manager to receive ownership.');
    }
    const result = await transferOwnershipAtomic({
      currentOwner: organization,
      currentOwnerUid: userUid,
      targetManager: target,
    });
    setOrganization(result.newOrg);
    setOwnerUid(result.newOrg.ownerUid);
    setAuthenticatedRole('manager');
    setTeamManagers((prev) => [
      result.demotedOwner,
      ...prev.filter((m) => m.id !== target.id && m.id !== result.demotedOwner.id),
    ]);
  };

  // Cleaner CRUD (Owner & active Managers)
  const handleAddCleaner = (input: {
    name: string;
    email: string;
    phone: string;
    roleTitle: string;
    assignedSiteIds: string[];
  }): string | null => {
    const docId = normalizeCleanerDocId(input.email);
    if (!docId) {
      return 'Enter a valid email address for this cleaner.';
    }
    const effectiveOwnerId = ownerUid ?? userUid ?? 'pending';
    const newCleaner: CleanerMember = {
      id: docId,
      ownerId: effectiveOwnerId,
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: input.phone,
      roleTitle: normalizeTeamRole(input.roleTitle),
      active: true,
      assignedSiteIds: input.assignedSiteIds,
      createdAt: new Date().toISOString(),
    };
    setCleaners((prev) => [newCleaner, ...prev]);
    if (isStaffUser) {
      void saveCleanerToFirestore(effectiveOwnerId, newCleaner, true).catch((err) => {
        setCloudError(
          err instanceof Error ? err.message : 'Failed to save cleaner to cloud.'
        );
      });
    }
    return null;
  };

  const handleUpdateCleaner = (
    cleanerId: string,
    patch: {
      name: string;
      phone: string;
      roleTitle: string;
      assignedSiteIds: string[];
    }
  ): string | null => {
    const previous = cleaners.find((c) => c.id === cleanerId);
    if (!previous) return 'Cleaner record not found.';
    const updated: CleanerMember = {
      ...previous,
      name: patch.name,
      phone: patch.phone,
      roleTitle: normalizeTeamRole(patch.roleTitle),
      assignedSiteIds: patch.assignedSiteIds,
    };
    setCloudError(null);
    setCleaners((prev) =>
      prev.map((c) => (c.id === cleanerId ? updated : c))
    );
    if (isStaffUser && ownerUid) {
      void saveCleanerToFirestore(ownerUid, updated, false).catch((err) => {
        setCleaners((prev) =>
          prev.map((c) => (c.id === cleanerId ? previous : c))
        );
        setCloudError(
          err instanceof Error ? err.message : 'Failed to update cleaner in cloud.'
        );
      });
    }
    return null;
  };

  const handleToggleCleanerActive = (cleanerId: string) => {
    const previous = cleaners.find((c) => c.id === cleanerId);
    if (!previous) return;
    const updated: CleanerMember = { ...previous, active: !previous.active };
    setCloudError(null);
    setCleaners((prev) =>
      prev.map((c) => (c.id === cleanerId ? updated : c))
    );
    if (isStaffUser && ownerUid) {
      void saveCleanerToFirestore(ownerUid, updated, false).catch((err) => {
        setCleaners((prev) =>
          prev.map((c) => (c.id === cleanerId ? previous : c))
        );
        setCloudError(
          err instanceof Error
            ? err.message
            : 'Failed to update cleaner status in cloud.'
        );
      });
    }
  };

  const handleDeleteCleaner = (cleanerId: string) => {
    setCleaners((prev) => {
      const next = prev.filter((c) => c.id !== cleanerId);
      if (activeCleanerId === cleanerId) {
        setActiveCleanerId(next[0]?.id ?? '');
      }
      return next;
    });
    if (isStaffUser) {
      void deleteCleanerFromFirestore(cleanerId).catch((err) => {
        setCloudError(
          err instanceof Error
            ? err.message
            : 'Failed to remove cleaner from cloud.'
        );
      });
    }
  };

  const handleSubmitCleanerPhoto = (params: {
    jobId: string;
    areaId: string;
    fileName: string;
    originalSrc: string;
    status: PhotoStatus;
    note: string;
    openAnnotator: boolean;
  }) => {
    if (!activeCleaner || !activeCleaner.active || !userUid || !ownerUid) {
      setCloudError('Your team access is paused. Contact your manager to restore it.');
      return;
    }
    if (!params.originalSrc.trim() && !params.note.trim()) return;
    const isNoteOnly = !params.originalSrc.trim();
    const newPhotoId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newPhoto: CleaningPhoto = {
      id: newPhotoId,
      ownerId: ownerUid,
      jobId: params.jobId,
      areaId: params.areaId,
      cleanerId: activeCleaner.id,
      cleanerName: activeCleaner.name,
      cleanerEmail: activeCleaner.email,
      submittedByUid: userUid,
      fileName: isNoteOnly ? 'note-entry.txt' : params.fileName,
      originalSrc: params.originalSrc,
      annotations: [],
      status: params.status,
      note: params.note,
      capturedAt: new Date().toISOString(),
      uploadStatus: 'local',
    };
    setPhotos((prev) => [newPhoto, ...prev]);
    if (!isNoteOnly && params.openAnnotator) {
      setAnnotatingPhotoId(newPhotoId);
    }
    void saveSubmissionToFirestore({
      ownerId: ownerUid,
      submittedByUid: userUid,
      photo: newPhoto,
      isNew: true,
    }).catch((err) => {
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Photo saved locally, but failed to sync to cloud.'
      );
    });
  };

  const handleSaveAnnotations = (updated: {
    photoId: string;
    areaId: string;
    status: PhotoStatus;
    note: string;
    annotations: PhotoAnnotation[];
    annotatedSrc: string;
  }) => {
    let modifiedPhoto: CleaningPhoto | null = null;
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== updated.photoId) return p;
        modifiedPhoto = {
          ...p,
          areaId: updated.areaId,
          status: updated.status,
          note: updated.note,
          annotations: updated.annotations,
          annotatedSrc: updated.annotatedSrc,
          uploadStatus: p.uploadStatus === 'uploaded' ? 'local' : p.uploadStatus,
        };
        return modifiedPhoto;
      })
    );
    setAnnotatingPhotoId(null);
    if (modifiedPhoto && userUid && ownerUid) {
      void saveSubmissionToFirestore({
        ownerId: ownerUid,
        submittedByUid: userUid,
        photo: modifiedPhoto,
        isNew: false,
      }).catch((err) => {
        setCloudError(
          err instanceof Error ? err.message : 'Failed to sync photo annotations.'
        );
      });
    }
  };

  const handleDeletePhoto = (photoId: string) => {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;

    if (!isStaffUser) {
      if (
        !activeCleaner ||
        target.cleanerId !== activeCleaner.id ||
        (target.submittedByUid && userUid && target.submittedByUid !== userUid) ||
        isArchivedSubmission(target)
      ) {
        setCloudError('You can only delete your own entries from the current report.');
        return;
      }
    }

    setCloudError(null);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    void deleteSubmissionFromFirestore(photoId).catch((err) => {
      setPhotos((prev) =>
        prev.some((p) => p.id === photoId)
          ? prev
          : [target, ...prev].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
      );
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Failed to delete submission from cloud.'
      );
    });
  };

  const handleDeleteArchivedReport = async (
    reportId: string,
    submissionIds: string[]
  ): Promise<void> => {
    if (!isStaffUser) return;
    const idSet = new Set(submissionIds);
    const previousReport = reports.find((r) => r.id === reportId) ?? null;
    const previousSubmissions = photos.filter(
      (p) => idSet.has(p.id) || (p.reportId === reportId && isArchivedSubmission(p))
    );
    const allSubmissionIds = Array.from(
      new Set([...submissionIds, ...previousSubmissions.map((p) => p.id)])
    );
    const allIdSet = new Set(allSubmissionIds);

    setCloudError(null);
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setPhotos((prev) => prev.filter((p) => !allIdSet.has(p.id)));

    try {
      await deleteArchivedReportInFirestore({
        reportId,
        submissionIds: allSubmissionIds,
        deleteReportDoc: Boolean(previousReport),
      });
    } catch (err) {
      if (previousReport) {
        setReports((prev) =>
          prev.some((r) => r.id === reportId)
            ? prev
            : [previousReport, ...prev].sort((a, b) => b.sentAt.localeCompare(a.sentAt))
        );
      }
      if (previousSubmissions.length > 0) {
        setPhotos((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const missing = previousSubmissions.filter((p) => !existingIds.has(p.id));
          return missing.length === 0
            ? prev
            : [...missing, ...prev].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
        });
      }
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Failed to permanently delete archived report.'
      );
      throw err;
    }
  };

  const ensureFolderForSite = async (
    token: string,
    site: CleaningJob
  ): Promise<string> => {
    if (site.driveFolderId) {
      return site.driveFolderId;
    }
    let rootFolderId = organization?.driveRootFolderId;
    if (!rootFolderId && authenticatedRole === 'owner') {
      const root = await ensureRootDriveFolder(token);
      rootFolderId = root.folderId;
      await updateOrganizationDriveFolder({
        driveRootFolderId: root.folderId,
        driveRootFolderUrl: root.folderUrl,
      }).catch(() => {});
      setOrganization((prev) =>
        prev
          ? {
              ...prev,
              driveRootFolderId: root.folderId,
              driveRootFolderUrl: root.folderUrl,
            }
          : prev
      );
      if (userUid && userEmail) {
        const updatedProfile = await upsertManagerProfile({
          uid: userUid,
          email: userEmail,
          displayName: userDisplayName || userEmail,
          driveRootFolderId: root.folderId,
          driveRootFolderUrl: root.folderUrl,
        }).catch(() => null);
        if (updatedProfile) setManagerProfile(updatedProfile);
      }
    }
    const { folderId, folderUrl } = await ensureJobDriveFolder(
      token,
      site,
      rootFolderId
    );
    const updatedSite = {
      ...site,
      driveFolderId: folderId,
      driveFolderUrl: folderUrl,
    };
    setJobs((prev) => prev.map((j) => (j.id === site.id ? updatedSite : j)));
    if (isStaffUser && ownerUid) {
      void saveSiteToFirestore(ownerUid, updatedSite, false).catch(() => {});
    }
    return folderId;
  };

  const uploadSinglePhotoInternal = async (
    photo: CleaningPhoto,
    site: CleaningJob,
    token: string,
    folderId: string,
    shareWithLink: boolean
  ) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === photo.id ? { ...p, uploadStatus: 'uploading', uploadError: undefined } : p
      )
    );
    const area = site.areas.find((a) => a.id === photo.areaId);
    try {
      const { fileId, webViewLink } = await uploadPhotoToDrive(token, {
        photo,
        area,
        jobFolderId: folderId,
        shareWithLink,
      });
      const updatedPhoto: CleaningPhoto = {
        ...photo,
        uploadStatus: 'uploaded',
        driveFileId: fileId,
        driveWebViewLink: webViewLink,
        uploadError: undefined,
      };
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? updatedPhoto : p))
      );
      if (userUid && ownerUid) {
        void saveSubmissionToFirestore({
          ownerId: ownerUid,
          submittedByUid: photo.submittedByUid ?? userUid,
          photo: updatedPhoto,
          isNew: false,
        }).catch(() => {});
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === photo.id ? { ...p, uploadStatus: 'error', uploadError: msg } : p
        )
      );
      throw err;
    }
  };

  const handleUploadSinglePhoto = async (photoId: string) => {
    setCloudError(null);
    const token = getAccessToken();
    if (!token) {
      setCloudError('Pair your Google account first to upload photos to Drive.');
      setManagerTab('reports');
      return;
    }
    const photo = photos.find((p) => p.id === photoId);
    if (!photo || isNoteOnlySubmission(photo)) return;
    const site = jobs.find((j) => j.id === photo.jobId) ?? activeJob;
    if (!site) return;

    setIsUploadingId(photoId);
    try {
      const folderId = await ensureFolderForSite(token, site);
      await uploadSinglePhotoInternal(photo, site, token, folderId, false);
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Unable to upload photo to Google Drive.'
      );
    } finally {
      setIsUploadingId(null);
    }
  };

  const handleUploadAllPending = async (shareWithLink: boolean) => {
    setCloudError(null);
    const token = getAccessToken();
    if (!token) {
      setCloudError('Pair your Google account first to upload photos to Drive.');
      return;
    }
    if (!activeJob) return;
    const pending = photos.filter(
      (p) =>
        p.jobId === activeJob.id &&
        !isArchivedSubmission(p) &&
        !isNoteOnlySubmission(p) &&
        p.uploadStatus !== 'uploaded'
    );
    if (pending.length === 0) return;

    setIsBatchUploading(true);
    try {
      const folderId = await ensureFolderForSite(token, activeJob);
      for (let i = 0; i < pending.length; i += 1) {
        setUploadProgressText(`Uploading ${i + 1} of ${pending.length}...`);
        await uploadSinglePhotoInternal(
          pending[i],
          activeJob,
          token,
          folderId,
          shareWithLink
        );
      }
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'One or more uploads failed.'
      );
    } finally {
      setIsBatchUploading(false);
      setUploadProgressText(null);
    }
  };

  // Live submission listener so team entries and report resets sync in real time
  useEffect(() => {
    if (!authenticatedRole || !userUid) return;
    const isCleanerOnly = authenticatedRole === 'cleaner';
    const unsubscribe = subscribeToSubmissions(
      (cloudPhotos) => {
        setPhotos((prev) => {
          // Keep in-flight optimistic states while syncing new/updated cloud submissions
          const byId = new Map(prev.map((p) => [p.id, p]));
          return cloudPhotos.map((cp) => {
            const existing = byId.get(cp.id);
            if (
              existing &&
              existing.uploadStatus === 'uploading' &&
              cp.uploadStatus === 'local'
            ) {
              return existing;
            }
            return cp;
          });
        });
      },
      { isCleanerOnly, userUid }
    );
    return unsubscribe;
  }, [authenticatedRole, userUid]);

  // Live cleaner status listener so pausing, restoring, or updating site assignments applies immediately
  useEffect(() => {
    if (authenticatedRole !== 'cleaner' || !activeCleanerId) return;
    const unsubscribe = subscribeToCleanerRecord(activeCleanerId, (latest) => {
      if (!latest) {
        setCleaners([]);
        return;
      }
      setCleaners([latest]);
    });
    return unsubscribe;
  }, [authenticatedRole, activeCleanerId]);

  // Automatically upload pending ('local') photos into the owner's Drive folder
  useEffect(() => {
    if (authenticatedRole !== 'owner' || !hasToken || !isLoaded || jobs.length === 0) {
      return;
    }
    const token = getAccessToken();
    if (!token || autoUploadBusyRef.current) return;

    const pending = photos.filter(
      (p) =>
        !isNoteOnlySubmission(p) &&
        p.uploadStatus === 'local' &&
        !autoUploadInFlightRef.current.has(p.id) &&
        jobs.some((j) => j.id === p.jobId)
    );
    if (pending.length === 0) return;

    let cancelled = false;
    autoUploadBusyRef.current = true;

    const runAutoUpload = async () => {
      try {
        for (const photo of pending) {
          if (cancelled) break;
          const site = jobs.find((j) => j.id === photo.jobId);
          if (!site) continue;
          autoUploadInFlightRef.current.add(photo.id);
          try {
            const folderId = await ensureFolderForSite(token, site);
            await uploadSinglePhotoInternal(photo, site, token, folderId, false);
          } catch (err) {
            setCloudError(
              err instanceof Error
                ? err.message
                : 'Auto-upload to owner Drive encountered an error.'
            );
            break;
          } finally {
            autoUploadInFlightRef.current.delete(photo.id);
          }
        }
      } finally {
        autoUploadBusyRef.current = false;
      }
    };

    void runAutoUpload();
    return () => {
      cancelled = true;
    };
  }, [authenticatedRole, hasToken, isLoaded, photos, jobs, organization?.driveRootFolderId]);

  const handleSendSummaryEmail = async (params: {
    recipientEmail: string;
    subject: string;
    crewLead: string;
    closingNote: string;
    embedPhotos: boolean;
    includeDriveLinks: boolean;
    includeChecklist: boolean;
  }) => {
    const token = getAccessToken();
    if (!token) {
      throw new Error('Pair your Google account first to send via Gmail.');
    }
    if (!activeJob || !activeJobStats) {
      throw new Error('Create and select a job site before sending a summary email.');
    }

    const activeSubmissionsToArchive = getActiveSubmissions(photos, activeJob.id);
    const activeSubmissionIds = activeSubmissionsToArchive.map((p) => p.id);
    const compiled = compileEndOfDaySummary(activeJob, activeSubmissionsToArchive, {
      ...params,
      logoSrc: logoDataUrl ?? undefined,
      accentColor: getThemeAccentColor(themeSettings),
    });
    const result = await sendSummaryEmailViaGmail(token, compiled, logoDataUrl);

    const sentAtIso = new Date().toISOString();
    const reportId = `report-${Date.now()}`;
    const effectiveOwnerId = ownerUid ?? userUid ?? 'pending';
    const newLog: SentReportLog = {
      id: reportId,
      ownerId: effectiveOwnerId,
      jobId: activeJob.id,
      clientName: activeJob.clientName,
      recipientEmail: compiled.to,
      subject: compiled.subject,
      photoCount: activeJobStats.totalPhotos,
      noteCount: activeJobStats.noteOnlyCount,
      uploadedCount: activeJobStats.uploadedCount,
      sentAt: sentAtIso,
      gmailMessageId: result.id,
    };

    const updatedSite: CleaningJob = {
      ...activeJob,
      lastSummarySentAt: sentAtIso,
      areas: activeJob.areas.map((area) => ({
        ...area,
        checklistDone: false,
        checklistNote: '',
      })),
    };

    const archivedSet = new Set(activeSubmissionIds);
    setPhotos((prev) =>
      prev.map((p) =>
        archivedSet.has(p.id) ? { ...p, reportId, archivedAt: sentAtIso } : p
      )
    );
    setReports((prev) => [newLog, ...prev]);
    setJobs((prev) =>
      prev.map((j) => (j.id === activeJob.id ? updatedSite : j))
    );

    if (isStaffUser) {
      void saveReportLogToFirestore(effectiveOwnerId, newLog).catch((err) => {
        setCloudError(
          err instanceof Error ? err.message : 'Report sent, but failed to log report history.'
        );
      });
      void archiveSubmissionsInFirestore(activeSubmissionIds, reportId, sentAtIso).catch(
        (err) => {
          setCloudError(
            err instanceof Error
              ? err.message
              : 'Report sent, but failed to archive submissions in cloud.'
          );
        }
      );
      void saveSiteToFirestore(effectiveOwnerId, updatedSite, false).catch(() => {});
    }
  };

  if (!isLoaded || !authReady || isResolvingRole) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 text-sm text-slate-600">
          {isResolvingRole ? 'Verifying your role...' : 'Loading...'}
        </div>
      </div>
    );
  }

  if (!authenticatedRole || !userUid) {
    return (
      <LoginScreen
        selectedRole={loginRole}
        onSelectRole={(role) => {
          setLoginRole(role);
          setAuthError(null);
        }}
        logoDataUrl={logoDataUrl}
        isSigningIn={isSigningIn}
        authError={authError}
        onSignInManager={() => void handleSignInManager()}
        onSignInCleaner={() => void handleSignInCleaner()}
      />
    );
  }

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        role={authenticatedRole}
        roleLabel={
          authenticatedRole === 'cleaner'
            ? normalizeTeamRole(activeCleaner?.roleTitle)
            : undefined
        }
        userEmail={userEmail}
        logoDataUrl={logoDataUrl}
        needsWorkspaceReconnect={isStaffUser && !hasToken}
        isSigningIn={isSigningIn}
        onReconnect={() => void handleSignInManager()}
        onSignOut={() => void handleSignOut()}
      />

      {isStaffUser ? (
        <ManagerDashboard
          role={authenticatedRole}
          organization={organization}
          logoDataUrl={logoDataUrl}
          themeSettings={themeSettings}
          teamManagers={teamManagers}
          jobs={jobs}
          cleaners={cleaners}
          photos={photos}
          reports={reports}
          activeJob={activeJob}
          activeTab={managerTab}
          defaultTimezone={DEFAULT_TIMEZONE}
          userEmail={userEmail}
          hasToken={hasToken}
          isSigningIn={isSigningIn}
          managerProfile={managerProfile}
          isPairingDrive={isPairingDrive}
          isSyncingSeed={isSyncingSeed}
          showSyncSeedBanner={showSyncSeedBanner}
          isUploadingId={isUploadingId}
          isBatchUploading={isBatchUploading}
          uploadProgressText={uploadProgressText}
          cloudError={cloudError}
          onSelectTab={setManagerTab}
          onSelectJob={setActiveJobId}
          onSignIn={() => void handleSignInManager()}
          onSignOut={() => void handleSignOut()}
          onPairDrive={handlePairDrive}
          onSaveLogo={handleSaveLogo}
          onSaveTheme={handleSaveTheme}
          onSyncSeedToCloud={handleSyncSeedToCloud}
          onCreateSite={handleCreateSite}
          onUpdateSite={handleUpdateSite}
          onDeleteSite={handleDeleteSite}
          onUpdateSiteSchedule={handleUpdateSiteSchedule}
          onToggleAreaChecklist={handleToggleAreaChecklist}
          onAddManager={handleAddManager}
          onToggleManagerActive={handleToggleManagerActive}
          onDeleteManager={handleDeleteManager}
          onTransferOwnership={handleTransferOwnership}
          onAddCleaner={handleAddCleaner}
          onUpdateCleaner={handleUpdateCleaner}
          onToggleCleanerActive={handleToggleCleanerActive}
          onDeleteCleaner={handleDeleteCleaner}
          onAnnotatePhoto={setAnnotatingPhotoId}
          onUploadSinglePhoto={handleUploadSinglePhoto}
          onUploadAllPending={handleUploadAllPending}
          onDeletePhoto={handleDeletePhoto}
          onDeleteArchivedReport={handleDeleteArchivedReport}
          onSendEmail={handleSendSummaryEmail}
        />
      ) : (
        <CleanerWorkspace
          jobs={jobs}
          activeCleaner={activeCleaner}
          photos={photos}
          cloudError={cloudError}
          onSubmitPhoto={handleSubmitCleanerPhoto}
          onAnnotatePhoto={setAnnotatingPhotoId}
          onDeletePhoto={handleDeletePhoto}
        />
      )}

      {annotatingPhoto && (
        <PhotoAnnotatorModal
          photo={annotatingPhoto}
          areas={annotatingAreas}
          onSave={handleSaveAnnotations}
          onClose={() => setAnnotatingPhotoId(null)}
        />
      )}
    </div>
  );
}
