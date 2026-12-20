import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Mail,
  Moon,
  Palette,
  Pencil,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AuthenticatedRole,
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  ColorSchemeId,
  CustomThemeColors,
  ManagerMember,
  ManagerProfile,
  ManagerTab,
  OrganizationConfig,
  PhotoStatus,
  SentReportLog,
  ThemeSettings,
} from '../types/cleaning';
import {
  applyThemeToDocument,
  COLOR_SCHEME_OPTIONS,
  getThemeAccentColor,
  getThemeOptionLabel,
  isValidHexColor,
} from '../utils/colorSchemes';
import {
  filterPhotos,
  formatReportDateTime,
  getJobStats,
  groupSubmissionsByReport,
  isArchivedSubmission,
  isNoteOnlySubmission,
  OTHER_AREA_ID,
} from '../utils/reportUtils';
import { fileToLogoDataUrl } from '../utils/canvasAnnotations';
import {
  CUSTOM_TEAM_ROLE_VALUE,
  getDistinctTeamRoles,
  getNextScheduledLabel,
  getSiteAssignedCleaners,
  isSiteSummaryDue,
  normalizeTeamRole,
  toggleCleanerOnSite,
  validateCleanerInput,
  validateManagerInput,
} from '../utils/scheduleUtils';
import { CreateSiteModal, type SiteFormInput } from './CreateSiteModal';
import { PhotoGallery } from './PhotoGallery';
import { CloudSummaryView } from './CloudSummaryView';

interface ManagerDashboardProps {
  role: Extract<AuthenticatedRole, 'owner' | 'manager'>;
  organization: OrganizationConfig | null;
  logoDataUrl: string | null;
  themeSettings: ThemeSettings;
  teamManagers: ManagerMember[];
  jobs: CleaningJob[];
  cleaners: CleanerMember[];
  photos: CleaningPhoto[];
  reports: SentReportLog[];
  activeJob: CleaningJob | null;
  activeTab: ManagerTab;
  defaultTimezone: string;
  userEmail: string | null;
  hasToken: boolean;
  isSigningIn: boolean;
  managerProfile: ManagerProfile | null;
  isPairingDrive: boolean;
  isSyncingSeed: boolean;
  showSyncSeedBanner: boolean;
  isUploadingId: string | null;
  isBatchUploading: boolean;
  uploadProgressText: string | null;
  cloudError: string | null;
  onSelectTab: (tab: ManagerTab) => void;
  onSelectJob: (jobId: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onPairDrive: () => Promise<void>;
  onSaveLogo: (dataUrl: string | null) => Promise<void>;
  onSaveTheme: (theme: ThemeSettings) => Promise<void>;
  onSyncSeedToCloud: () => Promise<void>;
  onCreateSite: (input: SiteFormInput) => void;
  onUpdateSite: (siteId: string, input: SiteFormInput) => void;
  onDeleteSite: (siteId: string) => void;
  onUpdateSiteSchedule: (
    siteId: string,
    patch: Partial<Pick<CleaningJob, 'dailySummaryEnabled' | 'summarySendTime'>>
  ) => void;
  onToggleAreaChecklist: (siteId: string, areaId: string) => void;
  onAddManager: (input: {
    name: string;
    email: string;
    phone: string;
  }) => Promise<string | null>;
  onToggleManagerActive: (managerId: string) => void;
  onDeleteManager: (managerId: string) => void;
  onTransferOwnership: (targetManagerId: string) => Promise<void>;
  onAddCleaner: (input: {
    name: string;
    email: string;
    phone: string;
    roleTitle: string;
    assignedSiteIds: string[];
  }) => string | null;
  onUpdateCleaner: (
    cleanerId: string,
    patch: {
      name: string;
      phone: string;
      roleTitle: string;
      assignedSiteIds: string[];
    }
  ) => string | null;
  onToggleCleanerActive: (cleanerId: string) => void;
  onDeleteCleaner: (cleanerId: string) => void;
  onAnnotatePhoto: (photoId: string) => void;
  onUploadSinglePhoto: (photoId: string) => void;
  onUploadAllPending: (shareWithLink: boolean) => Promise<void>;
  onDeletePhoto: (photoId: string) => void;
  onDeleteArchivedReport: (reportId: string, submissionIds: string[]) => Promise<void>;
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

const NAV_ITEMS: {
  id: ManagerTab;
  label: string;
  mobileLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'sites', label: 'Sites & Schedule', mobileLabel: 'Sites', icon: Building2 },
  { id: 'submissions', label: 'Submissions', mobileLabel: 'Photos', icon: ImageIcon },
  { id: 'cleaners', label: 'Team & Roles', mobileLabel: 'Team', icon: Users },
  { id: 'reports', label: 'Email Reports', mobileLabel: 'Reports', icon: Mail },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  role,
  organization,
  logoDataUrl,
  themeSettings,
  teamManagers,
  jobs,
  cleaners,
  photos,
  reports,
  activeJob,
  activeTab,
  defaultTimezone,
  userEmail,
  hasToken,
  isSigningIn,
  managerProfile,
  isPairingDrive,
  isSyncingSeed,
  showSyncSeedBanner,
  isUploadingId,
  isBatchUploading,
  uploadProgressText,
  cloudError,
  onSelectTab,
  onSelectJob,
  onSignIn,
  onSignOut,
  onPairDrive,
  onSaveLogo,
  onSaveTheme,
  onSyncSeedToCloud,
  onCreateSite,
  onUpdateSite,
  onDeleteSite,
  onUpdateSiteSchedule,
  onToggleAreaChecklist,
  onAddManager,
  onToggleManagerActive,
  onDeleteManager,
  onTransferOwnership,
  onAddCleaner,
  onUpdateCleaner,
  onToggleCleanerActive,
  onDeleteCleaner,
  onAnnotatePhoto,
  onUploadSinglePhoto,
  onUploadAllPending,
  onDeletePhoto,
  onDeleteArchivedReport,
  onSendEmail,
}) => {
  const isOwner = role === 'owner';

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [isSavingLogo, setIsSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isSavingScheme, setIsSavingScheme] = useState(false);
  const [schemeError, setSchemeError] = useState<string | null>(null);
  const [schemeSavedNotice, setSchemeSavedNotice] = useState(false);
  const [isEditingCustomColors, setIsEditingCustomColors] = useState(
    () => themeSettings.mode === 'custom'
  );
  const [draftCustomColors, setDraftCustomColors] = useState<CustomThemeColors>(
    () => themeSettings.custom
  );
  const [draftCustomHexInputs, setDraftCustomHexInputs] = useState<CustomThemeColors>(
    () => themeSettings.custom
  );

  useEffect(() => {
    setDraftCustomColors(themeSettings.custom);
    setDraftCustomHexInputs(themeSettings.custom);
    setIsEditingCustomColors(themeSettings.mode === 'custom');
  }, [themeSettings.mode, themeSettings.custom.primary, themeSettings.custom.secondary, themeSettings.custom.background]);

  const [showCreateSite, setShowCreateSite] = useState(false);
  const [editingSite, setEditingSite] = useState<CleaningJob | null>(null);
  const [assigningSiteId, setAssigningSiteId] = useState<string | null>(null);
  const [assignCleanerError, setAssignCleanerError] = useState<string | null>(null);
  const [confirmDeleteSiteId, setConfirmDeleteSiteId] = useState<string | null>(null);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    setIsSavingLogo(true);
    try {
      const dataUrl = await fileToLogoDataUrl(file);
      await onSaveLogo(dataUrl);
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'Unable to save logo. Please try another image.'
      );
    } finally {
      setIsSavingLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
    }
  };

  const handleRemoveLogo = async () => {
    setLogoError(null);
    setIsSavingLogo(true);
    try {
      await onSaveLogo(null);
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'Unable to remove logo. Please try again.'
      );
    } finally {
      setIsSavingLogo(false);
    }
  };

  const handleSelectThemeMode = async (mode: ColorSchemeId) => {
    if (!isOwner || isSavingScheme) return;
    setSchemeError(null);
    setSchemeSavedNotice(false);

    if (mode === 'custom') {
      const nextCustom = themeSettings.custom;
      setDraftCustomColors(nextCustom);
      setDraftCustomHexInputs(nextCustom);
      setIsEditingCustomColors(true);
      applyThemeToDocument({ mode: 'custom', custom: nextCustom });
      return;
    }

    setIsEditingCustomColors(false);
    if (mode === themeSettings.mode) {
      applyThemeToDocument(themeSettings);
      return;
    }

    setIsSavingScheme(true);
    try {
      await onSaveTheme({ mode, custom: themeSettings.custom });
      setSchemeSavedNotice(true);
    } catch (err) {
      applyThemeToDocument(themeSettings);
      setSchemeError(
        err instanceof Error
          ? err.message
          : 'Unable to save color scheme. Please try again.'
      );
    } finally {
      setIsSavingScheme(false);
    }
  };

  const handleDraftColorChange = (key: keyof CustomThemeColors, value: string) => {
    setSchemeError(null);
    setSchemeSavedNotice(false);
    setDraftCustomHexInputs((prev) => ({ ...prev, [key]: value }));
    if (isValidHexColor(value)) {
      const next = { ...draftCustomColors, [key]: value.toLowerCase() };
      setDraftCustomColors(next);
      applyThemeToDocument({ mode: 'custom', custom: next });
    }
  };

  const handleSaveCustomColors = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || isSavingScheme) return;
    setSchemeError(null);
    setSchemeSavedNotice(false);

    const fields: Array<{ key: keyof CustomThemeColors; label: string }> = [
      { key: 'primary', label: 'Primary' },
      { key: 'secondary', label: 'Secondary' },
      { key: 'background', label: 'Background' },
    ];
    for (const field of fields) {
      if (!isValidHexColor(draftCustomHexInputs[field.key])) {
        setSchemeError(
          `Enter a valid 6-digit hex color (for example #0f766e) for ${field.label}.`
        );
        return;
      }
    }

    const nextCustom: CustomThemeColors = {
      primary: draftCustomHexInputs.primary.trim().toLowerCase(),
      secondary: draftCustomHexInputs.secondary.trim().toLowerCase(),
      background: draftCustomHexInputs.background.trim().toLowerCase(),
    };

    setIsSavingScheme(true);
    try {
      await onSaveTheme({ mode: 'custom', custom: nextCustom });
      setDraftCustomColors(nextCustom);
      setDraftCustomHexInputs(nextCustom);
      setSchemeSavedNotice(true);
    } catch (err) {
      setSchemeError(
        err instanceof Error
          ? err.message
          : 'Unable to save custom colors. Please try again.'
      );
    } finally {
      setIsSavingScheme(false);
    }
  };

  const handleResetCustomDraft = () => {
    setSchemeError(null);
    setSchemeSavedNotice(false);
    setDraftCustomColors(themeSettings.custom);
    setDraftCustomHexInputs(themeSettings.custom);
    setIsEditingCustomColors(themeSettings.mode === 'custom');
    applyThemeToDocument(themeSettings);
  };

  // Submissions filters & report grouping
  const [submissionScope, setSubmissionScope] = useState<'current' | 'archived'>('current');
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);
  const [deletingReportId, setDeletingReportId] = useState<string | null>(null);
  const [cleanerFilter, setCleanerFilter] = useState<string | 'all'>('all');
  const [areaFilter, setAreaFilter] = useState<string | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<
    PhotoStatus | 'all' | 'pending-upload'
  >('all');

  // Add manager form state (Owner only)
  const [showAddManager, setShowAddManager] = useState(false);
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [managerFormError, setManagerFormError] = useState<string | null>(null);
  const [isSavingManager, setIsSavingManager] = useState(false);
  const [confirmRemoveManagerId, setConfirmRemoveManagerId] = useState<string | null>(null);

  // Transfer ownership confirmation modal (Owner only)
  const [transferTarget, setTransferTarget] = useState<ManagerMember | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Add / Edit team member form state
  const [showAddCleaner, setShowAddCleaner] = useState(false);
  const [editingCleanerId, setEditingCleanerId] = useState<string | null>(null);
  const [cleanerName, setCleanerName] = useState('');
  const [cleanerEmail, setCleanerEmail] = useState('');
  const [cleanerPhone, setCleanerPhone] = useState('');
  const [cleanerRolePreset, setCleanerRolePreset] = useState<string>('');
  const [cleanerCustomRole, setCleanerCustomRole] = useState('');
  const [teamRoleFilter, setTeamRoleFilter] = useState<string>('all');
  const [cleanerAllSitesMode, setCleanerAllSitesMode] = useState(true);
  const [cleanerAssignedSites, setCleanerAssignedSites] = useState<string[]>([]);
  const [cleanerFormError, setCleanerFormError] = useState<string | null>(null);
  const [confirmRemoveCleanerId, setConfirmRemoveCleanerId] = useState<string | null>(null);

  const summaryStats = useMemo(() => {
    const enabledCount = jobs.filter((j) => j.dailySummaryEnabled).length;
    const dueCount = jobs.filter((j) => isSiteSummaryDue(j, photos)).length;
    const pendingUploads = photos.filter(
      (p) =>
        !isArchivedSubmission(p) &&
        !isNoteOnlySubmission(p) &&
        p.uploadStatus !== 'uploaded'
    ).length;
    const activeCleaners = cleaners.filter((c) => c.active).length;
    const activeManagers = teamManagers.filter((m) => m.active).length;
    return {
      enabledCount,
      dueCount,
      pendingUploads,
      activeCleaners,
      activeManagers,
    };
  }, [jobs, photos, cleaners, teamManagers]);

  const groupedSubmissions = useMemo(() => {
    if (!activeJob) {
      return { active: [], archived: [] };
    }
    return groupSubmissionsByReport(activeJob.id, photos, reports);
  }, [activeJob, photos, reports]);

  const submissionPhotos = useMemo(() => {
    if (!activeJob) return [];
    const base = filterPhotos(
      groupedSubmissions.active,
      activeJob.id,
      areaFilter,
      statusFilter
    );
    if (cleanerFilter === 'all') return base;
    return base.filter((p) => p.cleanerId === cleanerFilter);
  }, [groupedSubmissions.active, activeJob, areaFilter, statusFilter, cleanerFilter]);

  const activeJobStats = useMemo(
    () => (activeJob ? getJobStats(activeJob, photos) : null),
    [activeJob, photos]
  );

  const memberRolesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const member of cleaners) {
      map[member.id] = normalizeTeamRole(member.roleTitle);
    }
    return map;
  }, [cleaners]);

  const distinctTeamRoles = useMemo(
    () => getDistinctTeamRoles(cleaners),
    [cleaners]
  );

  const filteredTeamMembers = useMemo(() => {
    const target = teamRoleFilter.toLowerCase();
    if (
      teamRoleFilter === 'all' ||
      !distinctTeamRoles.some((roleLabel) => roleLabel.toLowerCase() === target)
    ) {
      return cleaners;
    }
    return cleaners.filter(
      (member) => normalizeTeamRole(member.roleTitle).toLowerCase() === target
    );
  }, [cleaners, teamRoleFilter, distinctTeamRoles]);

  const handleCreateManagerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateManagerInput(
      { name: managerName, email: managerEmail, phone: managerPhone },
      teamManagers,
      organization?.ownerEmail ?? userEmail ?? ''
    );
    if (err) {
      setManagerFormError(err);
      return;
    }
    setIsSavingManager(true);
    try {
      const saveErr = await onAddManager({
        name: managerName.trim(),
        email: managerEmail.trim(),
        phone: managerPhone.trim(),
      });
      if (saveErr) {
        setManagerFormError(saveErr);
        return;
      }
      setManagerName('');
      setManagerEmail('');
      setManagerPhone('');
      setManagerFormError(null);
      setShowAddManager(false);
    } finally {
      setIsSavingManager(false);
    }
  };

  const handleConfirmTransfer = async () => {
    if (!transferTarget) return;
    setIsTransferring(true);
    setTransferError(null);
    try {
      await onTransferOwnership(transferTarget.id);
      setTransferTarget(null);
    } catch (err) {
      setTransferError(
        err instanceof Error
          ? err.message
          : 'Could not transfer ownership. Please try again.'
      );
    } finally {
      setIsTransferring(false);
    }
  };

  const resetCleanerForm = () => {
    setEditingCleanerId(null);
    setCleanerName('');
    setCleanerEmail('');
    setCleanerPhone('');
    setCleanerRolePreset('');
    setCleanerCustomRole('');
    setCleanerAllSitesMode(true);
    setCleanerAssignedSites([]);
    setCleanerFormError(null);
    setShowAddCleaner(false);
  };

  const startEditCleaner = (cleaner: CleanerMember) => {
    setEditingCleanerId(cleaner.id);
    setCleanerName(cleaner.name);
    setCleanerEmail(cleaner.email);
    setCleanerPhone(cleaner.phone);
    const existingRole = (cleaner.roleTitle ?? '').replace(/\s+/g, ' ').trim();
    const matched = existingRole
      ? distinctTeamRoles.find(
          (roleLabel) => roleLabel.toLowerCase() === existingRole.toLowerCase()
        )
      : undefined;
    if (matched) {
      setCleanerRolePreset(matched);
      setCleanerCustomRole('');
    } else {
      setCleanerRolePreset(CUSTOM_TEAM_ROLE_VALUE);
      setCleanerCustomRole(existingRole);
    }
    const isAllSites = cleaner.assignedSiteIds.length === 0;
    setCleanerAllSitesMode(isAllSites);
    setCleanerAssignedSites(
      isAllSites ? [] : cleaner.assignedSiteIds.filter((id) => jobs.some((j) => j.id === id))
    );
    setCleanerFormError(null);
    setShowAddCleaner(true);
  };

  const handleCleanerFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const useCustomInput =
      distinctTeamRoles.length === 0 || cleanerRolePreset === CUSTOM_TEAM_ROLE_VALUE;
    const resolvedRole = useCustomInput
      ? cleanerCustomRole.trim()
      : cleanerRolePreset.trim();
    const err = validateCleanerInput(
      {
        name: cleanerName,
        email: cleanerEmail,
        phone: cleanerPhone,
        roleTitle: resolvedRole,
      },
      cleaners,
      editingCleanerId ?? undefined
    );
    if (err) {
      setCleanerFormError(err);
      return;
    }

    const validAssignedIds = cleanerAllSitesMode
      ? []
      : cleanerAssignedSites.filter((id) => jobs.some((j) => j.id === id));

    if (!cleanerAllSitesMode && validAssignedIds.length === 0) {
      setCleanerFormError(
        'Select at least one job site, or check "All job sites".'
      );
      return;
    }

    const normalizedRole = normalizeTeamRole(resolvedRole);
    const saveErr = editingCleanerId
      ? onUpdateCleaner(editingCleanerId, {
          name: cleanerName.trim(),
          phone: cleanerPhone.trim(),
          roleTitle: normalizedRole,
          assignedSiteIds: validAssignedIds,
        })
      : onAddCleaner({
          name: cleanerName.trim(),
          email: cleanerEmail.trim(),
          phone: cleanerPhone.trim(),
          roleTitle: normalizedRole,
          assignedSiteIds: validAssignedIds,
        });

    if (saveErr) {
      setCleanerFormError(saveErr);
      return;
    }
    resetCleanerForm();
  };

  const toggleCleanerSiteAssignment = (siteId: string) => {
    setCleanerFormError(null);
    setCleanerAssignedSites((prev) =>
      prev.includes(siteId) ? prev.filter((id) => id !== siteId) : [...prev, siteId]
    );
  };

  const handleToggleSiteCleaner = (cleaner: CleanerMember, siteId: string) => {
    const result = toggleCleanerOnSite(
      cleaner,
      siteId,
      jobs.map((j) => j.id)
    );
    if ('error' in result) {
      setAssignCleanerError(result.error);
      return;
    }
    const saveErr = onUpdateCleaner(cleaner.id, {
      name: cleaner.name,
      phone: cleaner.phone,
      roleTitle: cleaner.roleTitle,
      assignedSiteIds: result.assignedSiteIds,
    });
    if (saveErr) {
      setAssignCleanerError(saveErr);
      return;
    }
    setAssignCleanerError(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-5 pb-24 lg:pb-14">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 sticky top-24 space-y-6">
          <nav aria-label="Dashboard sections" className="space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 min-h-[42px] px-3.5 py-2 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 truncate">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </span>
                  {id === 'submissions' && summaryStats.pendingUploads > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-teal-300' : 'text-teal-700'
                      }`}
                    >
                      {summaryStats.pendingUploads}
                    </span>
                  )}
                  {id === 'cleaners' && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {1 + summaryStats.activeManagers + summaryStats.activeCleaners}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Drive Account Status Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <FolderOpen className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>Google Drive Pairing</span>
            </div>
            {hasToken ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 break-all">
                  Connected as <span className="font-medium text-slate-900">{userEmail}</span>
                </p>
                {managerProfile?.driveRootFolderUrl ? (
                  <a
                    href={managerProfile.driveRootFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline"
                  >
                    <span>Open Drive Folder</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={isPairingDrive}
                    onClick={() => void onPairDrive()}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                  >
                    {isPairingDrive ? 'Pairing...' : 'Create / Pair Drive Folder'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 leading-relaxed">
                  Connect Google Drive and Gmail to back up photos and send client summaries.
                </p>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onSignIn}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  {isSigningIn ? 'Connecting...' : 'Pair Google Account'}
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {cloudError && (
            <div
              role="alert"
              className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl"
            >
              {cloudError}
            </div>
          )}

          {showSyncSeedBanner && (
            <div className="bg-white border border-teal-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Workspace is empty
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Copy sample sites and cleaners to Firestore to try the workflow immediately.
                </p>
              </div>
              <button
                type="button"
                disabled={isSyncingSeed}
                onClick={() => void onSyncSeedToCloud()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSyncingSeed && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{isSyncingSeed ? 'Syncing...' : 'Load Sample Data'}</span>
              </button>
            </div>
          )}

          {/* TAB 1: SITES & SCHEDULE */}
          {activeTab === 'sites' && (
            <section className="space-y-4 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
                    Job Sites
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Auto-send summaries run only on days a photo or report is logged.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateSite(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>New Job Site</span>
                </button>
              </div>

              {/* Compact Mobile-First KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Sites</p>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-0.5">
                    {jobs.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Auto-send On</p>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-teal-700 mt-0.5">
                    {summaryStats.enabledCount}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Pending Uploads</p>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-0.5">
                    {summaryStats.pendingUploads}
                    {summaryStats.dueCount > 0 && (
                      <span className="font-sans text-xs font-semibold text-amber-700 ml-1.5">
                        {summaryStats.dueCount} ready
                      </span>
                    )}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Active Team</p>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-0.5">
                    {summaryStats.activeCleaners}
                  </p>
                </div>
              </div>

              {/* Mobile Drive Pairing Strip */}
              <div className="lg:hidden bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FolderOpen className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {hasToken ? userEmail : 'Pair Google Drive'}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {managerProfile?.driveRootFolderUrl
                        ? 'Drive folder ready'
                        : 'For backups & email reports'}
                    </p>
                  </div>
                </div>
                {hasToken ? (
                  managerProfile?.driveRootFolderUrl ? (
                    <a
                      href={managerProfile.driveRootFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 min-h-[38px] px-2 text-xs font-semibold text-teal-700 whitespace-nowrap shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={isPairingDrive}
                      onClick={() => void onPairDrive()}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isPairingDrive ? 'Pairing...' : 'Pair Folder'}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={onSignIn}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isSigningIn ? '...' : 'Connect'}
                  </button>
                )}
              </div>

              {/* Job Sites List */}
              {jobs.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center">
                  <p className="text-sm text-slate-600">No job sites created yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateSite(true)}
                    className="mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Create First Site</span>
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
                  {jobs.map((site) => {
                    const stats = getJobStats(site, photos);
                    const dueNow = isSiteSummaryDue(site, photos);
                    const nextLabel = getNextScheduledLabel(site, photos);
                    const assignedCleaners = getSiteAssignedCleaners(site.id, cleaners);
                    const isAssignOpen = assigningSiteId === site.id;

                    const assignedLabel =
                      cleaners.length === 0
                        ? 'No team members added'
                        : assignedCleaners.length === 0
                          ? 'No team members assigned'
                          : assignedCleaners.length === cleaners.length && cleaners.length > 1
                            ? `All team members (${cleaners.length})`
                            : assignedCleaners.map((c) => c.name).join(', ');

                    return (
                      <article
                        key={site.id}
                        data-testid={`site-row-${site.id}`}
                        className="p-3.5 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5 flex-1">
                            <h2 className="font-display text-base font-semibold text-slate-900">
                              {site.clientName}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-600 truncate">
                              {site.siteAddress}
                            </p>
                            <p className="text-xs text-slate-500">
                              {site.clientEmail} ·{' '}
                              <span className="tabular-nums">
                                {stats.areasCompleted}/{stats.totalAreas} areas
                              </span>{' '}
                              ·{' '}
                              <span className="tabular-nums">
                                {stats.totalPhotos} photo{stats.totalPhotos === 1 ? '' : 's'}
                              </span>
                              {stats.noteOnlyCount > 0 && (
                                <>
                                  {' '}·{' '}
                                  <span className="tabular-nums">
                                    {stats.noteOnlyCount} note{stats.noteOnlyCount === 1 ? '' : 's'}
                                  </span>
                                </>
                              )}
                            </p>
                            <p className="text-xs text-slate-600 pt-0.5">
                              <span className="font-medium text-slate-700">Assigned:</span>{' '}
                              {assignedLabel}
                            </p>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={site.dailySummaryEnabled}
                            aria-label={`Toggle auto-send summary for ${site.clientName}`}
                            data-testid={`summary-toggle-${site.id}`}
                            onClick={() =>
                              onUpdateSiteSchedule(site.id, {
                                dailySummaryEnabled: !site.dailySummaryEnabled,
                              })
                            }
                            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                              site.dailySummaryEnabled ? 'bg-teal-700' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                                site.dailySummaryEnabled
                                  ? 'translate-x-6'
                                  : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>

                        {/* Auto-send timing & actions */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`send-time-${site.id}`}
                              className="text-xs font-medium text-slate-600"
                            >
                              Auto-send
                            </label>
                            <input
                              id={`send-time-${site.id}`}
                              type="time"
                              disabled={!site.dailySummaryEnabled}
                              value={site.summarySendTime}
                              onChange={(e) =>
                                onUpdateSiteSchedule(site.id, {
                                  summarySendTime: e.target.value,
                                })
                              }
                              className="min-h-[38px] px-2.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-50"
                            />
                            <span
                              className={`text-xs ${
                                dueNow
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-500'
                              }`}
                            >
                              {nextLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              aria-expanded={isAssignOpen}
                              data-testid={`assign-cleaners-${site.id}`}
                              onClick={() => {
                                setAssignCleanerError(null);
                                setAssigningSiteId((prev) =>
                                  prev === site.id ? null : site.id
                                );
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                                isAssignOpen
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-800 bg-slate-100 hover:bg-slate-200'
                              }`}
                            >
                              <Users className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Team</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`edit-site-${site.id}`}
                              aria-label={`Edit ${site.clientName}`}
                              onClick={() => setEditingSite(site)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectJob(site.id);
                                onSelectTab('submissions');
                              }}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Photos</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectJob(site.id);
                                onSelectTab('reports');
                              }}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Report</span>
                            </button>
                            {confirmDeleteSiteId === site.id ? (
                              <button
                                type="button"
                                data-testid={`confirm-delete-site-${site.id}`}
                                onClick={() => {
                                  onDeleteSite(site.id);
                                  if (assigningSiteId === site.id) setAssigningSiteId(null);
                                  if (editingSite?.id === site.id) setEditingSite(null);
                                  setConfirmDeleteSiteId(null);
                                }}
                                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer whitespace-nowrap"
                              >
                                Delete?
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Delete ${site.clientName}`}
                                data-testid={`delete-site-${site.id}`}
                                onClick={() => setConfirmDeleteSiteId(site.id)}
                                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Assign Team Members drawer */}
                        {isAssignOpen && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-800">
                                Assign team members to {site.clientName}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setAssigningSiteId(null);
                                  setAssignCleanerError(null);
                                }}
                                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                              >
                                Done
                              </button>
                            </div>

                            {assignCleanerError && (
                              <p
                                role="alert"
                                className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
                              >
                                {assignCleanerError}
                              </p>
                            )}

                            {cleaners.length === 0 ? (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                                <span>Add team members first under Team &amp; Roles.</span>
                                <button
                                  type="button"
                                  onClick={() => onSelectTab('cleaners')}
                                  className="min-h-[36px] px-3 py-1 text-xs font-semibold text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                                >
                                  Go to Team &amp; Roles
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {cleaners.map((cleaner) => {
                                  const isAllSites = cleaner.assignedSiteIds.length === 0;
                                  const checked =
                                    isAllSites || cleaner.assignedSiteIds.includes(site.id);
                                  return (
                                    <label
                                      key={cleaner.id}
                                      className={`flex items-center gap-2.5 min-h-[42px] px-3 py-2 text-xs rounded-lg border cursor-pointer transition-colors ${
                                        checked
                                          ? 'bg-white border-teal-300 text-slate-900'
                                          : 'bg-white/60 border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          handleToggleSiteCleaner(cleaner, site.id)
                                        }
                                        className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
                                      />
                                      <span className="min-w-0 truncate flex-1">
                                        <span className="font-semibold">{cleaner.name}</span>
                                        <span className="text-slate-500">
                                          {' '}· {normalizeTeamRole(cleaner.roleTitle)}
                                        </span>
                                        {isAllSites && (
                                          <span className="text-slate-500"> · All sites</span>
                                        )}
                                        {!cleaner.active && (
                                          <span className="text-amber-700"> · Paused</span>
                                        )}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: SUBMISSIONS */}
          {activeTab === 'submissions' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                    Submissions
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Review crew photos, annotate areas, and upload to Drive.
                  </p>
                </div>
                {activeJob && activeJobStats && (
                  <button
                    type="button"
                    disabled={isBatchUploading || activeJobStats.pendingUploadCount === 0}
                    onClick={() => void onUploadAllPending(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isBatchUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isBatchUploading
                        ? uploadProgressText || 'Uploading...'
                        : activeJobStats.pendingUploadCount === 0
                          ? 'All Uploaded'
                          : `Upload ${activeJobStats.pendingUploadCount} Photo${
                              activeJobStats.pendingUploadCount === 1 ? '' : 's'
                            }`}
                    </span>
                  </button>
                )}
              </div>

              {!activeJob || !activeJobStats ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Create a job site to start receiving photo submissions.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateSite(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>New Job Site</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Current Report vs Archived Reports Switcher */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div
                        role="tablist"
                        aria-label="Submission report view"
                        className="grid grid-cols-2 sm:inline-flex gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={submissionScope === 'current'}
                          data-testid="submissions-tab-current"
                          onClick={() => setSubmissionScope('current')}
                          className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            submissionScope === 'current'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Current Report ({groupedSubmissions.active.length})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={submissionScope === 'archived'}
                          data-testid="submissions-tab-archived"
                          onClick={() => setSubmissionScope('archived')}
                          className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            submissionScope === 'archived'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Archived Reports ({groupedSubmissions.archived.length})
                        </button>
                      </div>

                      {submissionScope === 'archived' && (
                        <div className="flex items-center gap-2 sm:w-64">
                          <label
                            htmlFor="sub-site-select-archived"
                            className="text-xs font-medium text-slate-700 shrink-0"
                          >
                            Site
                          </label>
                          <select
                            id="sub-site-select-archived"
                            value={activeJob.id}
                            onChange={(e) => {
                              onSelectJob(e.target.value);
                              setAreaFilter('all');
                              setExpandedReportId(null);
                            }}
                            className="flex-1 min-h-[40px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                          >
                            {jobs.map((j) => (
                              <option key={j.id} value={j.id}>
                                {j.clientName}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {submissionScope === 'current' && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-slate-100">
                          <div>
                            <label
                              htmlFor="sub-site-select"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Job Site
                            </label>
                            <select
                              id="sub-site-select"
                              value={activeJob.id}
                              onChange={(e) => {
                                onSelectJob(e.target.value);
                                setAreaFilter('all');
                                setExpandedReportId(null);
                              }}
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                            >
                              {jobs.map((j) => (
                                <option key={j.id} value={j.id}>
                                  {j.clientName}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="sub-cleaner-filter"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Submitted By
                            </label>
                            <select
                              id="sub-cleaner-filter"
                              value={cleanerFilter}
                              onChange={(e) => setCleanerFilter(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                            >
                              <option value="all">All Team Members</option>
                              {cleaners.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({normalizeTeamRole(c.roleTitle)})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="sub-status-filter"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Status
                            </label>
                            <select
                              id="sub-status-filter"
                              value={statusFilter}
                              onChange={(e) =>
                                setStatusFilter(
                                  e.target.value as PhotoStatus | 'all' | 'pending-upload'
                                )
                              }
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                            >
                              <option value="all">All Statuses</option>
                              <option value="pending-upload">Pending Drive Upload</option>
                              <option value="cleaned">Cleaned</option>
                              <option value="follow-up">Needs Follow-up</option>
                              <option value="before">Before</option>
                              <option value="after">After</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => setAreaFilter('all')}
                            className={`min-h-[38px] px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                              areaFilter === 'all'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            All ({activeJobStats.totalPhotos + activeJobStats.noteOnlyCount})
                          </button>
                          {activeJob.areas.map((area) => {
                            const selected = areaFilter === area.id;
                            return (
                              <div key={area.id} className="inline-flex items-center">
                                <button
                                  type="button"
                                  onClick={() => setAreaFilter(area.id)}
                                  className={`min-h-[38px] px-2.5 text-xs font-medium rounded-l-lg border transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {area.name}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Mark ${area.name} ${area.checklistDone ? 'pending' : 'verified'}`}
                                  onClick={() => onToggleAreaChecklist(activeJob.id, area.id)}
                                  className={`min-h-[38px] px-2 rounded-r-lg border border-l-0 transition-colors cursor-pointer ${
                                    area.checklistDone
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            );
                          })}
                          {!activeJob.areas.some((a) => a.id === OTHER_AREA_ID) &&
                            groupedSubmissions.active.some(
                              (p) => p.areaId === OTHER_AREA_ID
                            ) && (
                              <button
                                type="button"
                                onClick={() => setAreaFilter(OTHER_AREA_ID)}
                                className={`min-h-[38px] px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                                  areaFilter === OTHER_AREA_ID
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                Other
                              </button>
                            )}
                        </div>
                      </>
                    )}
                  </div>

                  {submissionScope === 'current' ? (
                    <PhotoGallery
                      photos={submissionPhotos}
                      areas={activeJob.areas}
                      isUploadingId={isUploadingId}
                      showManagerActions
                      memberRolesById={memberRolesById}
                      emptyTitle={
                        groupedSubmissions.active.length === 0
                          ? 'All clear — ready for the next shift'
                          : 'No entries match this filter yet'
                      }
                      emptyDescription={
                        groupedSubmissions.active.length === 0
                          ? 'New team photos and notes for this site will collect here until the next summary report is sent and archived.'
                          : 'Switch area, team member, or status filters to view active submissions for the current report.'
                      }
                      onAnnotatePhoto={onAnnotatePhoto}
                      onUploadSinglePhoto={onUploadSinglePhoto}
                      onDeletePhoto={onDeletePhoto}
                    />
                  ) : groupedSubmissions.archived.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                        <Archive className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 mt-4">
                        No archived reports yet
                      </h3>
                      <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                        When you send an end-of-day summary email for {activeJob.clientName}, its photos and notes are archived here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3" data-testid="archived-reports-list">
                      {groupedSubmissions.archived.map((group) => {
                        const isExpanded = expandedReportId === group.reportId;
                        const photoCount = group.items.filter(
                          (item) => !isNoteOnlySubmission(item)
                        ).length;
                        const noteCount = group.items.length - photoCount;
                        const countParts: string[] = [];
                        if (photoCount > 0 || noteCount === 0) {
                          countParts.push(`${photoCount} photo${photoCount === 1 ? '' : 's'}`);
                        }
                        if (noteCount > 0) {
                          countParts.push(`${noteCount} note${noteCount === 1 ? '' : 's'}`);
                        }

                        const isConfirmingDelete =
                          confirmDeleteReportId === group.reportId;
                        const isDeletingThis =
                          deletingReportId === group.reportId;

                        return (
                          <article
                            key={group.reportId}
                            data-testid={`archived-report-${group.reportId}`}
                            className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                          >
                            <div className="flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedReportId((prev) =>
                                    prev === group.reportId ? null : group.reportId
                                  )
                                }
                                className="flex-1 min-w-0 p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <Archive
                                    className="w-4 h-4 text-teal-700 shrink-0 mt-1"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0 space-y-0.5">
                                    <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
                                      {group.subject}
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                      {group.sentAt
                                        ? `Sent ${formatReportDateTime(group.sentAt)}`
                                        : 'Archived'}
                                      {group.recipientEmail ? ` · ${group.recipientEmail}` : ''} ·{' '}
                                      <span className="tabular-nums">
                                        {countParts.join(' · ')}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                )}
                              </button>

                              <div className="flex items-center pr-3 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Permanently delete archived report ${group.subject}`}
                                  onClick={() =>
                                    setConfirmDeleteReportId((prev) =>
                                      prev === group.reportId ? null : group.reportId
                                    )
                                  }
                                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>

                            {isConfirmingDelete && (
                              <div className="px-4 py-3 bg-red-50 border-t border-red-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <p className="text-xs font-medium text-red-800">
                                  Permanently delete this archived report and all attached entries?
                                </p>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isDeletingThis}
                                    aria-label={`Confirm permanently delete ${group.subject}`}
                                    onClick={() => {
                                      const ids = group.items.map((item) => item.id);
                                      setDeletingReportId(group.reportId);
                                      void onDeleteArchivedReport(group.reportId, ids)
                                        .then(() => {
                                          setExpandedReportId((prev) =>
                                            prev === group.reportId ? null : prev
                                          );
                                          setConfirmDeleteReportId(null);
                                        })
                                        .catch(() => {})
                                        .finally(() => {
                                          setDeletingReportId(null);
                                        });
                                    }}
                                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                  >
                                    {isDeletingThis ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                    ) : null}
                                    <span>{isDeletingThis ? 'Deleting...' : 'Delete Permanently'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingThis}
                                    aria-label={`Cancel delete ${group.subject}`}
                                    onClick={() => setConfirmDeleteReportId(null)}
                                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {isExpanded && (
                              <div className="p-4 pt-0 border-t border-slate-100 bg-slate-50/60">
                                <div className="pt-4">
                                  <PhotoGallery
                                    photos={group.items}
                                    areas={activeJob.areas}
                                    isUploadingId={null}
                                    showManagerActions={false}
                                    memberRolesById={memberRolesById}
                                    readOnly
                                    emptyTitle="No submissions attached to this report"
                                    emptyDescription="This report email was sent with no logged photos or notes."
                                    onAnnotatePhoto={() => {}}
                                    onUploadSinglePhoto={() => {}}
                                    onDeletePhoto={() => {}}
                                  />
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* TAB 3: TEAM & ROLES */}
          {activeTab === 'cleaners' && (
            <section className="space-y-6">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  Team &amp; Roles
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Only the single owner and listed managers can open this dashboard. Only listed cleaners can submit photos.
                </p>
              </div>

              {/* Section 1: Single Owner */}
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Owner (1 max)
                </h2>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <ShieldCheck
                      className="w-5 h-5 text-teal-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="font-display text-base font-semibold text-slate-900 truncate">
                        {organization?.ownerName || userEmail || 'Company Owner'}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-600 break-all">
                        {organization?.ownerEmail || userEmail}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Controls manager access and ownership transfer
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-teal-800 shrink-0">
                    {isOwner ? 'You' : 'Owner'}
                  </span>
                </div>
              </div>

              {/* Section 2: Managers */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Managers ({teamManagers.length})
                    </h2>
                    {!isOwner && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Only the owner can add, remove, or transfer ownership to managers.
                      </p>
                    )}
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddManager((v) => !v);
                        setManagerFormError(null);
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>{showAddManager ? 'Close Form' : 'Add Manager'}</span>
                    </button>
                  )}
                </div>

                {isOwner && showAddManager && (
                  <form
                    onSubmit={(e) => void handleCreateManagerSubmit(e)}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5"
                  >
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Authorize New Manager
                    </h3>
                    {managerFormError && (
                      <div
                        role="alert"
                        className="p-3 text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
                      >
                        {managerFormError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="manager-name-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Full Name
                        </label>
                        <input
                          id="manager-name-input"
                          type="text"
                          value={managerName}
                          onChange={(e) => setManagerName(e.target.value)}
                          placeholder="e.g. Alex Rivera"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manager-email-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Google Email
                        </label>
                        <input
                          id="manager-email-input"
                          type="email"
                          value={managerEmail}
                          onChange={(e) => setManagerEmail(e.target.value)}
                          placeholder="alex@company.com"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manager-phone-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Phone (optional)
                        </label>
                        <input
                          id="manager-phone-input"
                          type="tel"
                          value={managerPhone}
                          onChange={(e) => setManagerPhone(e.target.value)}
                          placeholder="(415) 555-0180"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddManager(false)}
                        className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingManager}
                        className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                      >
                        {isSavingManager && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Save Manager</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
                  {teamManagers.length === 0 ? (
                    <div className="p-5 text-center text-xs sm:text-sm text-slate-500">
                      No additional managers yet.{' '}
                      {isOwner
                        ? 'Add a manager above to share management access or transfer ownership.'
                        : ''}
                    </div>
                  ) : (
                    teamManagers.map((manager) => (
                      <div
                        key={manager.id}
                        data-testid={`manager-row-${manager.id}`}
                        className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2">
                            <h3 className="font-display text-base font-semibold text-slate-900">
                              {manager.name}
                            </h3>
                            <span
                              className={`text-xs font-semibold ${
                                manager.active ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              · {manager.active ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 break-all">
                            {manager.email}
                            {manager.phone ? ` · ${manager.phone}` : ''}
                          </p>
                        </div>

                        {isOwner && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {manager.active && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferError(null);
                                  setTransferTarget(manager);
                                }}
                                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Make Owner</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleManagerActive(manager.id)}
                              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                            >
                              {manager.active ? 'Pause' : 'Restore'}
                            </button>
                            {confirmRemoveManagerId === manager.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteManager(manager.id);
                                  setConfirmRemoveManagerId(null);
                                }}
                                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Remove manager ${manager.name}`}
                                onClick={() => setConfirmRemoveManagerId(manager.id)}
                                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-red-600 bg-red-50 rounded-lg hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Section 3: Team Members (with customizable roles) */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Team Members ({cleaners.length})
                  </h2>
                  <button
                    type="button"
                    data-testid="add-team-member-button"
                    onClick={() => {
                      if (showAddCleaner) {
                        resetCleanerForm();
                      } else {
                        setEditingCleanerId(null);
                        setCleanerName('');
                        setCleanerEmail('');
                        setCleanerPhone('');
                        setCleanerRolePreset(
                          distinctTeamRoles.length === 0 ? CUSTOM_TEAM_ROLE_VALUE : ''
                        );
                        setCleanerCustomRole('');
                        setCleanerAllSitesMode(true);
                        setCleanerAssignedSites([]);
                        setCleanerFormError(null);
                        setShowAddCleaner(true);
                      }
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>{showAddCleaner ? 'Close Form' : 'Add Team Member'}</span>
                  </button>
                </div>

                {showAddCleaner && (
                  <form
                    onSubmit={handleCleanerFormSubmit}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5"
                  >
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {editingCleanerId ? 'Edit Team Member' : 'Add Team Member'}
                    </h3>
                    {cleanerFormError && (
                      <div
                        role="alert"
                        className="p-3 text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
                      >
                        {cleanerFormError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="cleaner-name-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Full Name
                        </label>
                        <input
                          id="cleaner-name-input"
                          type="text"
                          value={cleanerName}
                          onChange={(e) => setCleanerName(e.target.value)}
                          placeholder="e.g. Jordan Lee"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cleaner-email-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Google Email{editingCleanerId ? ' (read-only)' : ''}
                        </label>
                        <input
                          id="cleaner-email-input"
                          type="email"
                          disabled={Boolean(editingCleanerId)}
                          value={cleanerEmail}
                          onChange={(e) => setCleanerEmail(e.target.value)}
                          placeholder="jordan@company.com"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cleaner-phone-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Phone Number
                        </label>
                        <input
                          id="cleaner-phone-input"
                          type="tel"
                          value={cleanerPhone}
                          onChange={(e) => setCleanerPhone(e.target.value)}
                          placeholder="(415) 555-0199"
                          className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      {distinctTeamRoles.length === 0 ? (
                        <div>
                          <label
                            htmlFor="cleaner-role-custom-input"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Role
                          </label>
                          <input
                            id="cleaner-role-custom-input"
                            data-testid="team-member-custom-role-input"
                            type="text"
                            maxLength={80}
                            value={cleanerCustomRole}
                            onChange={(e) => {
                              setCleanerCustomRole(e.target.value);
                              setCleanerFormError(null);
                            }}
                            placeholder="Add a role title"
                            className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                          />
                        </div>
                      ) : (
                        <>
                          <div>
                            <label
                              htmlFor="cleaner-role-select"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Role
                            </label>
                            <select
                              id="cleaner-role-select"
                              data-testid="team-member-role-select"
                              value={cleanerRolePreset}
                              onChange={(e) => {
                                setCleanerRolePreset(e.target.value);
                                setCleanerFormError(null);
                              }}
                              className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                            >
                              <option value="">Select an existing role...</option>
                              {distinctTeamRoles.map((roleName) => (
                                <option key={roleName} value={roleName}>
                                  {roleName}
                                </option>
                              ))}
                              <option value={CUSTOM_TEAM_ROLE_VALUE}>+ Add new role...</option>
                            </select>
                          </div>
                          {cleanerRolePreset === CUSTOM_TEAM_ROLE_VALUE && (
                            <div className="sm:col-span-2">
                              <label
                                htmlFor="cleaner-role-custom-input"
                                className="block text-xs font-medium text-slate-700 mb-1"
                              >
                                New Role Title
                              </label>
                              <input
                                id="cleaner-role-custom-input"
                                data-testid="team-member-custom-role-input"
                                type="text"
                                maxLength={80}
                                value={cleanerCustomRole}
                                onChange={(e) => {
                                  setCleanerCustomRole(e.target.value);
                                  setCleanerFormError(null);
                                }}
                                placeholder="Enter new role title"
                                className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {jobs.length > 0 && (
                      <div className="space-y-2">
                        <span className="block text-xs font-medium text-slate-700">
                          Assigned Job Sites
                        </span>
                        <label
                          className={`inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                            cleanerAllSitesMode
                              ? 'bg-teal-50 border-teal-300 text-teal-900'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={cleanerAllSitesMode}
                            onChange={(e) => {
                              const nextAll = e.target.checked;
                              setCleanerAllSitesMode(nextAll);
                              setCleanerFormError(null);
                              if (!nextAll && cleanerAssignedSites.length === 0) {
                                setCleanerAssignedSites([jobs[0].id]);
                              }
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                          />
                          <span>All job sites</span>
                        </label>

                        {!cleanerAllSitesMode && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {jobs.map((site) => {
                              const checked = cleanerAssignedSites.includes(site.id);
                              return (
                                <label
                                  key={site.id}
                                  className={`inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                                    checked
                                      ? 'bg-teal-50 border-teal-300 text-teal-900'
                                      : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleCleanerSiteAssignment(site.id)}
                                    className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                                  />
                                  <span>{site.clientName}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                      <button
                        type="button"
                        onClick={resetCleanerForm}
                        className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                      >
                        {editingCleanerId ? 'Save Changes' : 'Save Team Member'}
                      </button>
                    </div>
                  </form>
                )}

                {distinctTeamRoles.length > 1 && (
                  <div
                    role="tablist"
                    aria-label="Filter team members by role"
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={teamRoleFilter === 'all'}
                      onClick={() => setTeamRoleFilter('all')}
                      className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        teamRoleFilter === 'all'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({cleaners.length})
                    </button>
                    {distinctTeamRoles.map((roleLabel) => {
                      const active =
                        teamRoleFilter.toLowerCase() === roleLabel.toLowerCase();
                      const count = cleaners.filter(
                        (m) =>
                          normalizeTeamRole(m.roleTitle).toLowerCase() ===
                          roleLabel.toLowerCase()
                      ).length;
                      return (
                        <button
                          key={roleLabel}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTeamRoleFilter(roleLabel)}
                          className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-teal-700 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {roleLabel} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
                  {cleaners.length === 0 ? (
                    <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                      No team members added yet.
                    </div>
                  ) : filteredTeamMembers.length === 0 ? (
                    <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                      No team members match this role filter.
                    </div>
                  ) : (
                    filteredTeamMembers.map((cleaner) => {
                      const memberRole = normalizeTeamRole(cleaner.roleTitle);
                      const submissionCount = photos.filter(
                        (p) => p.cleanerId === cleaner.id
                      ).length;
                      const assignedNames =
                        cleaner.assignedSiteIds.length === 0
                          ? 'All sites'
                          : jobs
                              .filter((j) => cleaner.assignedSiteIds.includes(j.id))
                              .map((j) => j.clientName)
                              .join(', ') || 'No matching sites';

                      return (
                        <div
                          key={cleaner.id}
                          data-testid={`cleaner-row-${cleaner.id}`}
                          className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                            cleaner.active ? '' : 'bg-slate-50/90'
                          }`}
                        >
                          <div className={`min-w-0 space-y-0.5 ${cleaner.active ? '' : 'opacity-75'}`}>
                            <div className="flex flex-wrap items-center gap-x-2">
                              <h3 className="font-display text-base font-semibold text-slate-900">
                                {cleaner.name}
                              </h3>
                              <span
                                data-testid={`member-role-${cleaner.id}`}
                                className="text-xs font-semibold text-teal-800"
                              >
                                · {memberRole}
                              </span>
                              <span
                                data-testid={`cleaner-status-${cleaner.id}`}
                                className={`text-xs font-semibold ${
                                  cleaner.active ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                · {cleaner.active ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-600 break-all">
                              {cleaner.email}
                              {cleaner.phone ? ` · ${cleaner.phone}` : ''}
                            </p>
                            <p className="text-xs text-slate-500">
                              {assignedNames} ·{' '}
                              <span className="tabular-nums">
                                {submissionCount} photo{submissionCount === 1 ? '' : 's'}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              data-testid={`edit-cleaner-${cleaner.id}`}
                              aria-label={`Edit ${cleaner.name}`}
                              onClick={() => startEditCleaner(cleaner)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`toggle-cleaner-active-${cleaner.id}`}
                              onClick={() => onToggleCleanerActive(cleaner.id)}
                              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                                cleaner.active
                                  ? 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                                  : 'text-teal-800 bg-teal-50 hover:bg-teal-100'
                              }`}
                            >
                              {cleaner.active ? 'Pause' : 'Restore'}
                            </button>

                            {confirmRemoveCleanerId === cleaner.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCleaner(cleaner.id);
                                  if (editingCleanerId === cleaner.id) resetCleanerForm();
                                  setConfirmRemoveCleanerId(null);
                                }}
                                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Remove ${cleaner.name}`}
                                onClick={() => setConfirmRemoveCleanerId(cleaner.id)}
                                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-red-600 bg-red-50 rounded-lg hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <p className="text-xs text-slate-500 flex items-center gap-1.5 pt-1">
                  <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Listed team members sign in on the Team portal to submit photos and notes straight here.
                  </span>
                </p>
              </div>
            </section>
          )}

          {/* TAB 4: EMAIL REPORTS */}
          {activeTab === 'reports' && (
            <section className="space-y-4">
              {!activeJob ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Create a job site first to configure email reports and Drive uploads.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateSite(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>New Job Site</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <label
                      htmlFor="reports-site-select"
                      className="text-sm font-semibold text-slate-900 shrink-0"
                    >
                      Active Site Report
                    </label>
                    <select
                      id="reports-site-select"
                      value={activeJob.id}
                      onChange={(e) => onSelectJob(e.target.value)}
                      className="w-full sm:w-80 min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.clientName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <CloudSummaryView
                    activeJob={activeJob}
                    photos={photos}
                    reports={reports}
                    logoSrc={logoDataUrl}
                    accentColor={getThemeAccentColor(themeSettings)}
                    userEmail={userEmail}
                    hasToken={hasToken}
                    isSigningIn={isSigningIn}
                    isBatchUploading={isBatchUploading}
                    uploadProgressText={uploadProgressText}
                    cloudError={cloudError}
                    onSignIn={onSignIn}
                    onSignOut={onSignOut}
                    onUploadAllPending={onUploadAllPending}
                    onUpdateSiteSchedule={onUpdateSiteSchedule}
                    onSendEmail={onSendEmail}
                  />
                </>
              )}
            </section>
          )}

          {/* TAB 5: SETTINGS (Logo & Color Scheme) */}
          {activeTab === 'settings' && (
            <section className="space-y-6" data-testid="settings-section">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  Settings
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Manage your company logo and color scheme across sign-in, dashboard, team portal, and client emails.
                </p>
              </div>

              {/* Company Logo Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-24 h-16 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                      {logoDataUrl ? (
                        <img
                          src={logoDataUrl}
                          alt="Company logo"
                          data-testid="owner-logo-preview"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <ImageIcon
                          className="w-5 h-5 text-slate-400"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Company Logo
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Shown on the sign-in screen, top bar, and client summary emails.
                      </p>
                    </div>
                  </div>

                  {isOwner ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        aria-label="Upload company logo"
                        data-testid="owner-logo-input"
                        onChange={(e) => void handleLogoFileChange(e)}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        disabled={isSavingLogo}
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isSavingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isSavingLogo
                            ? 'Saving...'
                            : logoDataUrl
                              ? 'Change Logo'
                              : 'Choose Logo'}
                        </span>
                      </button>
                      {logoDataUrl && (
                        <button
                          type="button"
                          disabled={isSavingLogo}
                          onClick={() => void handleRemoveLogo()}
                          className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 shrink-0">
                      Owner only
                    </span>
                  )}
                </div>

                {logoError && (
                  <p
                    role="alert"
                    className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl"
                  >
                    {logoError}
                  </p>
                )}
              </div>

              {/* Color Scheme Card (Default / Dark Mode / Custom) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Palette
                      className="w-5 h-5 text-teal-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Color Scheme
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Use the default light theme, switch to dark mode, or pick your own primary, secondary, and background colors.
                      </p>
                    </div>
                  </div>
                  {!isOwner && (
                    <span className="text-xs font-semibold text-slate-700 shrink-0">
                      {getThemeOptionLabel(themeSettings.mode)}
                    </span>
                  )}
                </div>

                {isOwner ? (
                  <>
                    <div
                      role="radiogroup"
                      aria-label="App color scheme"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      {COLOR_SCHEME_OPTIONS.map((option) => {
                        const selected = isEditingCustomColors
                          ? option.id === 'custom'
                          : option.id === themeSettings.mode;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={isSavingScheme}
                            data-testid={`theme-option-${option.id}`}
                            onClick={() => void handleSelectThemeMode(option.id)}
                            className={`flex items-start gap-3 min-h-[72px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                              selected
                                ? 'bg-teal-50 border-teal-600 ring-1 ring-teal-600'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                                selected
                                  ? 'bg-teal-700 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                              aria-hidden="true"
                            >
                              {option.id === 'default' && <Sun className="w-4 h-4" />}
                              {option.id === 'dark' && <Moon className="w-4 h-4" />}
                              {option.id === 'custom' && <Palette className="w-4 h-4" />}
                            </span>
                            <span className="min-w-0 flex-1 space-y-0.5">
                              <span className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-sm font-semibold ${
                                    selected ? 'text-teal-900' : 'text-slate-900'
                                  }`}
                                >
                                  {option.label}
                                </span>
                                {selected && (
                                  <Check className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                                )}
                              </span>
                              <span className="block text-xs text-slate-500 leading-snug">
                                {option.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {isEditingCustomColors && (
                      <form
                        onSubmit={(e) => void handleSaveCustomColors(e)}
                        data-testid="custom-theme-form"
                        className="pt-4 border-t border-slate-100 space-y-4"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {(
                            [
                              {
                                key: 'primary',
                                label: 'Primary Color',
                                hint: 'Buttons, links, email accent',
                              },
                              {
                                key: 'secondary',
                                label: 'Secondary Color',
                                hint: 'Active nav & secondary actions',
                              },
                              {
                                key: 'background',
                                label: 'Background Color',
                                hint: 'Page backdrop & matched cards',
                              },
                            ] as const
                          ).map(({ key, label, hint }) => (
                            <div key={key} className="space-y-1.5">
                              <label
                                htmlFor={`theme-hex-${key}`}
                                className="block text-xs font-semibold text-slate-700"
                              >
                                {label}
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  aria-label={`Pick ${label}`}
                                  data-testid={`theme-picker-${key}`}
                                  value={draftCustomColors[key]}
                                  onChange={(e) =>
                                    handleDraftColorChange(key, e.target.value)
                                  }
                                  className="theme-color-picker w-11 h-11 shrink-0"
                                />
                                <input
                                  id={`theme-hex-${key}`}
                                  data-testid={`theme-hex-${key}`}
                                  type="text"
                                  maxLength={7}
                                  value={draftCustomHexInputs[key]}
                                  onChange={(e) =>
                                    handleDraftColorChange(key, e.target.value)
                                  }
                                  placeholder="#0f766e"
                                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                                />
                              </div>
                              <p className="text-[11px] text-slate-500">{hint}</p>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isSavingScheme}
                            onClick={handleResetCustomDraft}
                            className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                          >
                            Reset Changes
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingScheme}
                            data-testid="save-custom-theme-button"
                            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                          >
                            {isSavingScheme && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            )}
                            <span>{isSavingScheme ? 'Saving...' : 'Save Colors'}</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {schemeSavedNotice && !schemeError && (
                      <p className="text-xs font-medium text-emerald-700">
                        Color scheme saved for all users.
                      </p>
                    )}

                    {schemeError && (
                      <p
                        role="alert"
                        className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl"
                      >
                        {schemeError}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    Only the company owner can change the color scheme.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 px-1"
      >
        {NAV_ITEMS.map(({ id, mobileLabel, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                active ? 'text-teal-800' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-semibold">{mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Transfer Ownership Confirmation Modal (Owner Only) */}
      {transferTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-ownership-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <h2
              id="transfer-ownership-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Transfer Ownership?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              <strong className="text-slate-900">{transferTarget.name}</strong> ({transferTarget.email}) will become the sole owner. You will stay on as an active Manager and will no longer be able to add/remove managers or transfer ownership.
            </p>
            {transferError && (
              <p
                role="alert"
                className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl"
              >
                {transferError}
              </p>
            )}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isTransferring}
                onClick={() => setTransferTarget(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isTransferring}
                onClick={() => void handleConfirmTransfer()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {isTransferring && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{isTransferring ? 'Transferring...' : 'Transfer Ownership'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {(showCreateSite || editingSite) && (
        <CreateSiteModal
          key={editingSite?.id ?? 'new-site'}
          defaultCrewLead={cleaners.find((c) => c.active)?.name ?? 'Crew Lead'}
          defaultTimezone={defaultTimezone}
          editingSite={editingSite}
          onCreate={onCreateSite}
          onUpdate={onUpdateSite}
          onClose={() => {
            setShowCreateSite(false);
            setEditingSite(null);
          }}
        />
      )}
    </div>
  );
};
