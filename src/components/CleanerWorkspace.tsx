import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  MapPin,
  Plus,
} from 'lucide-react';
import type {
  CleanerMember,
  CleaningJob,
  CleaningPhoto,
  PhotoStatus,
} from '../types/cleaning';
import {
  formatReportDateTime,
  isArchivedSubmission,
  isNoteOnlySubmission,
} from '../utils/reportUtils';
import { getSitesForCleaner, normalizeTeamRole } from '../utils/scheduleUtils';
import { PhotoCaptureView } from './PhotoCaptureView';
import { PhotoGallery } from './PhotoGallery';

type CleanerView = 'sites' | 'report' | 'capture' | 'submitted';

interface CleanerWorkspaceProps {
  jobs: CleaningJob[];
  activeCleaner: CleanerMember | null;
  photos: CleaningPhoto[];
  cloudError?: string | null;
  onSubmitPhoto: (params: {
    jobId: string;
    areaId: string;
    fileName: string;
    originalSrc: string;
    status: PhotoStatus;
    note: string;
    openAnnotator: boolean;
  }) => void;
  onAnnotatePhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
}

function formatEntryCounts(items: CleaningPhoto[]): string {
  const photoCount = items.filter((item) => !isNoteOnlySubmission(item)).length;
  const noteCount = items.length - photoCount;
  if (items.length === 0) return 'No entries yet';
  const parts: string[] = [];
  if (photoCount > 0) {
    parts.push(`${photoCount} photo${photoCount === 1 ? '' : 's'}`);
  }
  if (noteCount > 0) {
    parts.push(`${noteCount} note${noteCount === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

export const CleanerWorkspace: React.FC<CleanerWorkspaceProps> = ({
  jobs,
  activeCleaner,
  photos,
  cloudError = null,
  onSubmitPhoto,
  onAnnotatePhoto,
  onDeletePhoto,
}) => {
  const assignedSites = useMemo(
    () => getSitesForCleaner(jobs, activeCleaner),
    [jobs, activeCleaner]
  );

  const activeRoleTitle = activeCleaner
    ? normalizeTeamRole(activeCleaner.roleTitle)
    : 'Team Member';

  const memberRolesById = useMemo(
    () =>
      activeCleaner
        ? { [activeCleaner.id]: normalizeTeamRole(activeCleaner.roleTitle) }
        : undefined,
    [activeCleaner]
  );

  const [view, setView] = useState<CleanerView>('sites');
  const [expandedReportKey, setExpandedReportKey] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [reportBanner, setReportBanner] = useState<string | null>(null);

  const activeSite = useMemo(() => {
    return assignedSites.find((s) => s.id === selectedSiteId) ?? null;
  }, [assignedSites, selectedSiteId]);

  const cleanerPhotos = useMemo(() => {
    if (!activeCleaner) return [];
    return photos
      .filter((p) => p.cleanerId === activeCleaner.id)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  }, [photos, activeCleaner]);

  const activeCleanerPhotos = useMemo(
    () => cleanerPhotos.filter((p) => !isArchivedSubmission(p)),
    [cleanerPhotos]
  );

  const activeSitePhotos = useMemo(() => {
    if (!activeSite) return [];
    return activeCleanerPhotos.filter((p) => p.jobId === activeSite.id);
  }, [activeCleanerPhotos, activeSite]);

  const archivedCleanerGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; jobId: string; siteName: string; sentAt: string; items: CleaningPhoto[] }
    >();
    for (const item of cleanerPhotos) {
      if (!isArchivedSubmission(item)) continue;
      const key =
        item.reportId ||
        `${item.jobId}-archived-${(item.archivedAt || item.capturedAt).slice(0, 10)}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        const ts = item.archivedAt || item.capturedAt;
        if (ts > existing.sentAt) {
          existing.sentAt = ts;
        }
      } else {
        const siteName =
          jobs.find((j) => j.id === item.jobId)?.clientName ?? 'Job Site';
        map.set(key, {
          key,
          jobId: item.jobId,
          siteName,
          sentAt: item.archivedAt || item.capturedAt,
          items: [item],
        });
      }
    }
    return Array.from(map.values())
      .map((group) => ({
        ...group,
        items: group.items.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
      }))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  }, [cleanerPhotos, jobs]);

  const allSiteAreas = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; checklistDone: boolean; checklistNote: string }
    >();
    for (const s of assignedSites) {
      for (const a of s.areas) {
        map.set(a.id, a);
      }
    }
    return Array.from(map.values());
  }, [assignedSites]);

  const handleOpenSiteReport = (siteId: string) => {
    setSelectedSiteId(siteId);
    setReportBanner(null);
    setView('report');
  };

  const handleOpenCapture = (siteId: string) => {
    setSelectedSiteId(siteId);
    setReportBanner(null);
    setView('capture');
  };

  const handleDeleteEntry = (photoId: string) => {
    onDeletePhoto(photoId);
    setReportBanner('Removed entry from the current report.');
  };

  const isSitesSection = view === 'sites' || view === 'report' || view === 'capture';

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-28 space-y-5">
      {/* Team Member Header */}
      {view === 'sites' || view === 'submitted' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-teal-700" data-testid="team-role-view-label">
            {activeCleaner ? `${activeRoleTitle} View` : 'Team Field View'}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-900 truncate mt-0.5">
            {activeCleaner ? activeCleaner.name : 'Team Member Account'}
          </h1>
          {activeCleaner && (
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {assignedSites.length} assigned site
              {assignedSites.length === 1 ? '' : 's'}
              {archivedCleanerGroups.length > 0 && (
                <>
                  {' '}·{' '}
                  <span className="tabular-nums">
                    {archivedCleanerGroups.length} sent report
                    {archivedCleanerGroups.length === 1 ? '' : 's'}
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      ) : null}

      {cloudError && (
        <div
          role="alert"
          className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl"
        >
          {cloudError}
        </div>
      )}

      {reportBanner && (
        <div
          role="status"
          className="flex items-center gap-2 p-3.5 text-sm font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{reportBanner}</span>
        </div>
      )}

      {!activeCleaner || !activeCleaner.active ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Access paused or unassigned
          </h2>
          <p className="text-sm text-slate-500">
            Ask your manager to enable your team profile in the Management Dashboard to submit photos.
          </p>
        </div>
      ) : assignedSites.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            No job sites assigned yet
          </h2>
          <p className="text-sm text-slate-500">
            Once your manager assigns a site, it will appear here so you can build its report.
          </p>
        </div>
      ) : (
        <>
          {/* VIEW 1: MY SITES (clean list of sites) */}
          {view === 'sites' && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 px-0.5">
                My Sites
              </h2>

              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {assignedSites.map((site) => {
                  const siteEntries = activeCleanerPhotos.filter(
                    (p) => p.jobId === site.id
                  );

                  return (
                    <button
                      key={site.id}
                      type="button"
                      data-testid={`cleaner-site-row-${site.id}`}
                      onClick={() => handleOpenSiteReport(site.id)}
                      className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
                          {site.clientName}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5 min-w-0">
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{site.siteAddress}</span>
                        </p>
                        <p className="text-xs font-medium text-teal-700 tabular-nums">
                          {siteEntries.length > 0
                            ? `${formatEntryCounts(siteEntries)} in current report`
                            : 'Current report empty'}
                        </p>
                      </div>
                      <ChevronRight
                        className="w-5 h-5 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* VIEW 2: SELECTED SITE'S CURRENT REPORT */}
          {view === 'report' && activeSite && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReportBanner(null);
                      setView('sites');
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>My Sites</span>
                  </button>
                  <button
                    type="button"
                    data-testid="add-to-report-button"
                    onClick={() => handleOpenCapture(activeSite.id)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add Entry</span>
                  </button>
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-teal-700">
                    Current Report
                  </p>
                  <h1 className="font-display text-xl font-bold text-slate-900">
                    {activeSite.clientName}
                  </h1>
                  <p className="text-sm text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{activeSite.siteAddress}</span>
                  </p>
                  <p className="text-xs text-slate-500 pt-0.5 tabular-nums">
                    {formatEntryCounts(activeSitePhotos)} · Resets after report is sent to client
                  </p>
                </div>
              </div>

              <PhotoGallery
                photos={activeSitePhotos}
                areas={activeSite.areas}
                isUploadingId={null}
                showManagerActions={false}
                allowDelete
                memberRolesById={memberRolesById}
                emptyTitle="Current report is empty"
                emptyDescription={`Add photos and notes to build the current report for ${activeSite.clientName}. It resets automatically after being sent to the client.`}
                emptyActionLabel="Add Photo or Note"
                onAnnotatePhoto={onAnnotatePhoto}
                onUploadSinglePhoto={() => {}}
                onDeletePhoto={handleDeleteEntry}
                onOpenCapture={() => handleOpenCapture(activeSite.id)}
              />
            </section>
          )}

          {/* VIEW 3: ADD ENTRY TO SITE REPORT */}
          {view === 'capture' && activeSite && (
            <PhotoCaptureView
              activeJob={activeSite}
              initialAreaId="all"
              title="Add to Report"
              cleanerAttribution={`${activeCleaner.name} · ${activeRoleTitle}`}
              backLabel="Back to Report"
              submitLabel="Add Photo to Report"
              submitNoteOnlyLabel="Add Note to Report"
              saveAndAnnotateLabel="Annotate & Add to Report"
              onSavePhoto={(params) => {
                onSubmitPhoto({
                  jobId: activeSite.id,
                  ...params,
                });
                const isNoteOnly = !params.originalSrc.trim();
                setReportBanner(
                  `${isNoteOnly ? 'Note' : 'Photo'} added to ${activeSite.clientName} report.`
                );
                setView('report');
              }}
              onCancel={() => setView('report')}
            />
          )}

          {/* VIEW 4: SENT & ARCHIVED REPORTS */}
          {view === 'submitted' && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Sent Reports
                </h2>
                <p className="text-xs text-slate-500">
                  Archived reports that have already been sent to the client
                </p>
              </div>

              {archivedCleanerGroups.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                    <Archive className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 mt-4">
                    No sent reports yet
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                    After a report containing your entries is sent to the client, it will appear here as an archive.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {archivedCleanerGroups.map((group) => {
                    const isExpanded = expandedReportKey === group.key;

                    return (
                      <article
                        key={group.key}
                        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedReportKey((prev) =>
                              prev === group.key ? null : group.key
                            )
                          }
                          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <Archive
                              className="w-4 h-4 text-teal-700 shrink-0 mt-1"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                                {group.siteName}
                              </h3>
                              <p className="text-xs text-slate-500">
                                Sent {formatReportDateTime(group.sentAt)} ·{' '}
                                <span className="tabular-nums">
                                  {formatEntryCounts(group.items)}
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

                        {isExpanded && (
                          <div className="p-4 pt-0 border-t border-slate-100 bg-slate-50/60">
                            <div className="pt-4">
                              <PhotoGallery
                                photos={group.items}
                                areas={allSiteAreas}
                                isUploadingId={null}
                                showManagerActions={false}
                                memberRolesById={memberRolesById}
                                readOnly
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
            </section>
          )}
        </>
      )}

      {/* Fixed Bottom Navigation */}
      <nav
        aria-label="Team member navigation"
        className="fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4"
      >
        <div className="max-w-md mx-auto h-full grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setReportBanner(null);
              setView('sites');
            }}
            aria-current={isSitesSection ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium cursor-pointer ${
              isSitesSection ? 'text-teal-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-5 h-5" aria-hidden="true" />
            <span>My Sites</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setReportBanner(null);
              setView('submitted');
            }}
            aria-current={view === 'submitted' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium cursor-pointer ${
              view === 'submitted' ? 'text-teal-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Archive className="w-5 h-5" aria-hidden="true" />
            <span>Sent Reports</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
