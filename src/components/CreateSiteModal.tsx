import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { CleaningJob } from '../types/cleaning';
import { validateJobInput } from '../utils/reportUtils';
import { validateScheduleTime } from '../utils/scheduleUtils';

export interface SiteFormInput {
  clientName: string;
  siteAddress: string;
  clientEmail: string;
  crewLead: string;
  initialAreas: string[];
  dailySummaryEnabled: boolean;
  summarySendTime: string;
  summaryTimezone: string;
}

interface CreateSiteModalProps {
  defaultCrewLead: string;
  defaultTimezone: string;
  editingSite?: CleaningJob | null;
  onCreate: (input: SiteFormInput) => void;
  onUpdate?: (siteId: string, input: SiteFormInput) => void;
  onClose: () => void;
}

export const CreateSiteModal: React.FC<CreateSiteModalProps> = ({
  defaultCrewLead,
  defaultTimezone,
  editingSite = null,
  onCreate,
  onUpdate,
  onClose,
}) => {
  const isEditing = Boolean(editingSite);
  const [clientName, setClientName] = useState(editingSite?.clientName ?? '');
  const [siteAddress, setSiteAddress] = useState(editingSite?.siteAddress ?? '');
  const [clientEmail, setClientEmail] = useState(editingSite?.clientEmail ?? '');
  const [crewLead, setCrewLead] = useState(editingSite?.crewLead ?? defaultCrewLead);
  const [areasInput, setAreasInput] = useState(
    editingSite
      ? editingSite.areas.map((a) => a.name).join(', ')
      : 'Reception Lobby, Breakroom, Restrooms'
  );
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(
    editingSite ? editingSite.dailySummaryEnabled : true
  );
  const [summarySendTime, setSummarySendTime] = useState(
    editingSite?.summarySendTime ?? '18:00'
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const jobError = validateJobInput({
      clientName,
      siteAddress,
      clientEmail,
      crewLead,
    });
    if (jobError) {
      setError(jobError);
      return;
    }

    const parsedAreas = areasInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsedAreas.length === 0) {
      setError('Add at least one area or room to clean.');
      return;
    }

    const timeErr = validateScheduleTime(summarySendTime);
    if (timeErr) {
      setError(timeErr);
      return;
    }

    const payload: SiteFormInput = {
      clientName: clientName.trim(),
      siteAddress: siteAddress.trim(),
      clientEmail: clientEmail.trim(),
      crewLead: crewLead.trim(),
      initialAreas: parsedAreas,
      dailySummaryEnabled,
      summarySendTime,
      summaryTimezone: editingSite?.summaryTimezone ?? defaultTimezone,
    };

    if (editingSite && onUpdate) {
      onUpdate(editingSite.id, payload);
    } else {
      onCreate(payload);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-site-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-100 shrink-0">
          <div>
            <h2
              id="create-site-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {isEditing ? 'Edit Job Site' : 'Create New Job Site'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditing
                ? 'Update site details, rooms, or automatic email timing.'
                : 'Set up rooms and automatic email summary timing.'}
            </p>
          </div>
          <button
            type="button"
            aria-label={isEditing ? 'Close edit site dialog' : 'Close create site dialog'}
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="site-client-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Client or Building Name
            </label>
            <input
              id="site-client-name"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Harborview Dental Partners"
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label
              htmlFor="site-address"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Site Address
            </label>
            <input
              id="site-address"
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
                htmlFor="site-client-email"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Client Summary Email
              </label>
              <input
                id="site-client-email"
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="manager@client.com"
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label
                htmlFor="site-crew-lead"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Crew Lead
              </label>
              <input
                id="site-crew-lead"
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
              htmlFor="site-areas"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Areas to Clean (comma-separated)
            </label>
            <input
              id="site-areas"
              type="text"
              value={areasInput}
              onChange={(e) => setAreasInput(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Auto-send summary email
                </p>
                <p className="text-xs text-slate-500 leading-snug">
                  Sends only on days a report or photo is logged for this site.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dailySummaryEnabled}
                aria-label="Enable automatic email summary"
                onClick={() => setDailySummaryEnabled((v) => !v)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  dailySummaryEnabled ? 'bg-teal-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    dailySummaryEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {dailySummaryEnabled && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <label
                  htmlFor="site-send-time"
                  className="text-xs font-medium text-slate-700"
                >
                  Send time ({defaultTimezone})
                </label>
                <input
                  id="site-send-time"
                  type="time"
                  value={summarySendTime}
                  onChange={(e) => setSummarySendTime(e.target.value)}
                  className="w-full sm:w-36 min-h-[42px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
            >
              {isEditing ? 'Save Changes' : 'Create Site'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
