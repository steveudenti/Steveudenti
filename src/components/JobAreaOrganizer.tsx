import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Circle,
  Plus,
  X,
} from 'lucide-react';
import type { CleaningArea, CleaningJob, CleaningPhoto, PhotoStatus } from '../types/cleaning';
import type { JobStats } from '../utils/reportUtils';
import { validateJobInput } from '../utils/reportUtils';

interface JobAreaOrganizerProps {
  jobs: CleaningJob[];
  activeJob: CleaningJob;
  photos: CleaningPhoto[];
  stats: JobStats;
  selectedAreaId: string | 'all';
  statusFilter: PhotoStatus | 'all' | 'pending-upload';
  onSelectJob: (jobId: string) => void;
  onSelectArea: (areaId: string | 'all') => void;
  onSelectStatusFilter: (status: PhotoStatus | 'all' | 'pending-upload') => void;
  onAddArea: (name: string) => void;
  onToggleAreaChecklist: (areaId: string) => void;
  onUpdateAreaNote: (areaId: string, note: string) => void;
  onCreateJob: (job: {
    clientName: string;
    siteAddress: string;
    clientEmail: string;
    crewLead: string;
    initialAreas: string[];
  }) => void;
  onOpenCapture: () => void;
}

export const JobAreaOrganizer: React.FC<JobAreaOrganizerProps> = ({
  jobs,
  activeJob,
  photos,
  stats,
  selectedAreaId,
  statusFilter,
  onSelectJob,
  onSelectArea,
  onSelectStatusFilter,
  onAddArea,
  onToggleAreaChecklist,
  onUpdateAreaNote,
  onCreateJob,
  onOpenCapture,
}) => {
  const [showAddArea, setShowAddArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [areaError, setAreaError] = useState<string | null>(null);

  const [showNewJobModal, setShowNewJobModal] = useState(false);
  const [clientName, setClientName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [crewLead, setCrewLead] = useState(activeJob.crewLead);
  const [areasInput, setAreasInput] = useState('Reception Lobby, Breakroom, Restrooms');
  const [jobFormError, setJobFormError] = useState<string | null>(null);

  const activeArea: CleaningArea | undefined =
    selectedAreaId === 'all'
      ? undefined
      : activeJob.areas.find((a) => a.id === selectedAreaId);

  const handleCreateAreaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAreaName.trim();
    if (!trimmed) {
      setAreaError('Enter an area or room name.');
      return;
    }
    if (
      activeJob.areas.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      setAreaError('That area already exists on this job.');
      return;
    }
    onAddArea(trimmed);
    setNewAreaName('');
    setAreaError(null);
    setShowAddArea(false);
  };

  const handleCreateJobSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateJobInput({
      clientName,
      siteAddress,
      clientEmail,
      crewLead,
    });
    if (validationErr) {
      setJobFormError(validationErr);
      return;
    }
    const parsedAreas = areasInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsedAreas.length === 0) {
      setJobFormError('Add at least one cleaned area.');
      return;
    }

    onCreateJob({
      clientName: clientName.trim(),
      siteAddress: siteAddress.trim(),
      clientEmail: clientEmail.trim(),
      crewLead: crewLead.trim(),
      initialAreas: parsedAreas,
    });

    setClientName('');
    setSiteAddress('');
    setClientEmail('');
    setJobFormError(null);
    setShowNewJobModal(false);
  };

  const photoCountForArea = (areaId: string) =>
    photos.filter((p) => p.jobId === activeJob.id && p.areaId === areaId).length;

  const statusTabs: { id: PhotoStatus | 'all' | 'pending-upload'; label: string }[] = [
    { id: 'all', label: 'All Photos' },
    { id: 'cleaned', label: 'Cleaned' },
    { id: 'follow-up', label: 'Follow-up' },
    { id: 'pending-upload', label: 'Pending Upload' },
  ];

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="active-job-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Active Cleaning Site
            </label>
            <div className="flex items-center gap-2">
              <select
                id="active-job-select"
                value={activeJob.id}
                onChange={(e) => onSelectJob(e.target.value)}
                className="min-h-[44px] min-w-0 flex-1 max-w-md px-3 py-2 text-sm sm:text-base font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.clientName} ({job.serviceDate})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowNewJobModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 sm:px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span>New Job</span>
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              <span>{activeJob.siteAddress}</span>
              <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
              <span className="break-all sm:break-normal">{activeJob.clientEmail}</span>
              <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
              <span>Lead: {activeJob.crewLead}</span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={onOpenCapture}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Take / Add Photo</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Areas Verified</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.areasCompleted} / {stats.totalAreas}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Photos Logged</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.totalPhotos}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Saved in Drive</p>
            <p className="text-lg font-bold text-teal-700 tabular-nums mt-0.5">
              {stats.uploadedCount} / {stats.totalPhotos}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Follow-ups Flagged</p>
            <p
              className={`text-lg font-bold tabular-nums mt-0.5 ${
                stats.followUpCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {stats.followUpCount}
            </p>
          </div>
        </div>
      </div>

      {/* Area Tabs + Add Area */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => onSelectArea('all')}
            className={`min-h-[44px] px-4 py-2 text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedAreaId === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Areas ({stats.totalPhotos})
          </button>

          {activeJob.areas.map((area) => {
            const count = photoCountForArea(area.id);
            const isSelected = selectedAreaId === area.id;
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => onSelectArea(area.id)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {area.checklistDone ? (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-teal-300' : 'text-teal-700'
                    }`}
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-slate-400' : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{area.name}</span>
                <span
                  className={`tabular-nums text-xs ${
                    isSelected ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowAddArea((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Area</span>
          </button>
        </div>

        {showAddArea && (
          <form
            onSubmit={handleCreateAreaSubmit}
            className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <div className="flex-1">
              <label htmlFor="new-area-input" className="sr-only">
                New room or area name
              </label>
              <input
                id="new-area-input"
                type="text"
                value={newAreaName}
                onChange={(e) => {
                  setNewAreaName(e.target.value);
                  setAreaError(null);
                }}
                placeholder="e.g. Exam Room 2, Elevator Lobby, Warehouse"
                className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              {areaError && (
                <p className="text-xs text-red-600 mt-1" role="alert">
                  {areaError}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save Area
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddArea(false);
                  setAreaError(null);
                }}
                className="min-h-[44px] px-3 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Selected Area Checklist & Notes */}
        {activeArea && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onToggleAreaChecklist(activeArea.id)}
                  aria-pressed={activeArea.checklistDone}
                  className={`inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeArea.checklistDone
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {activeArea.checklistDone ? (
                    <CheckCircle2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  )}
                  <span>
                    {activeArea.checklistDone
                      ? `${activeArea.name} Verified`
                      : `Mark ${activeArea.name} Verified`}
                  </span>
                </button>
              </div>

              <div>
                <label
                  htmlFor={`area-note-${activeArea.id}`}
                  className="block text-xs font-medium text-slate-500 mb-1"
                >
                  Area Inspection Note (included in daily report)
                </label>
                <input
                  id={`area-note-${activeArea.id}`}
                  type="text"
                  value={activeArea.checklistNote}
                  onChange={(e) => onUpdateAreaNote(activeArea.id, e.target.value)}
                  placeholder="Add summary notes for this room or zone..."
                  className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* Status Filter Bar */}
        <div
          role="group"
          aria-label="Filter photos by status"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar"
        >
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectStatusFilter(tab.id)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* New Job Modal */}
      {showNewJobModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-job-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2
                id="new-job-dialog-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Create Cleaning Job
              </h2>
              <button
                type="button"
                aria-label="Close new job dialog"
                onClick={() => setShowNewJobModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateJobSubmit} className="p-5 space-y-4">
              {jobFormError && (
                <div
                  role="alert"
                  className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
                >
                  {jobFormError}
                </div>
              )}

              <div>
                <label
                  htmlFor="new-job-client"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Client or Building Name
                </label>
                <input
                  id="new-job-client"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Harborview Dental Partners"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="new-job-address"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Site Address
                </label>
                <input
                  id="new-job-address"
                  type="text"
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  placeholder="e.g. 210 Pier Ave, Floor 3"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-job-email"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Client Summary Email
                  </label>
                  <input
                    id="new-job-email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="manager@client.com"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-job-lead"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Crew Lead
                  </label>
                  <input
                    id="new-job-lead"
                    type="text"
                    value={crewLead}
                    onChange={(e) => setCrewLead(e.target.value)}
                    placeholder="Crew lead name"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-job-areas"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Areas to Clean (comma-separated)
                </label>
                <input
                  id="new-job-areas"
                  type="text"
                  value={areasInput}
                  onChange={(e) => setAreasInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewJobModal(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                >
                  Create Job
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
