import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cloud,
  CloudUpload,
  ExternalLink,
  FileText,
  ImageOff,
  Loader2,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { CleaningArea, CleaningPhoto } from '../types/cleaning';
import {
  formatPhotoTimestamp,
  getStatusLabel,
  getUploadStatusLabel,
  isNoteOnlySubmission,
  OTHER_AREA_ID,
} from '../utils/reportUtils';

interface PhotoGalleryProps {
  photos: CleaningPhoto[];
  areas: CleaningArea[];
  isUploadingId: string | null;
  showManagerActions?: boolean;
  allowDelete?: boolean;
  readOnly?: boolean;
  memberRolesById?: Record<string, string>;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onAnnotatePhoto: (photoId: string) => void;
  onUploadSinglePhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onOpenCapture?: () => void;
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  photos,
  areas,
  isUploadingId,
  showManagerActions = true,
  allowDelete,
  readOnly = false,
  memberRolesById,
  emptyTitle = 'No photos match this filter yet',
  emptyDescription = 'Capture a new room photo or switch to All Areas to inspect and annotate logged photos.',
  emptyActionLabel = 'Take / Add Photo',
  onAnnotatePhoto,
  onUploadSinglePhoto,
  onDeletePhoto,
  onOpenCapture,
}) => {
  const canDelete = allowDelete ?? showManagerActions;
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const getAreaName = (areaId: string) =>
    areas.find((a) => a.id === areaId)?.name ??
    (areaId === OTHER_AREA_ID ? 'Other' : 'General Area');

  if (photos.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <Camera className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="font-display text-base font-semibold text-slate-900 mt-4">
          {emptyTitle}
        </h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
          {emptyDescription}
        </p>
        {onOpenCapture && (
          <button
            type="button"
            onClick={onOpenCapture}
            className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            <span>{emptyActionLabel}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="photo-gallery-grid"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {photos.map((photo) => {
        const areaName = getAreaName(photo.areaId);
        const isNoteOnly = isNoteOnlySubmission(photo);
        const displaySrc = photo.annotatedSrc || photo.originalSrc;
        const isUploading = isUploadingId === photo.id || photo.uploadStatus === 'uploading';
        const isFailed = failedImages[photo.id];
        const statusLabel = getStatusLabel(photo.status);

        return (
          <article
            key={photo.id}
            data-testid={`photo-card-${photo.id}`}
            className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
          >
            {isNoteOnly ? (
              <div className="px-4 pt-4 pb-2 flex items-center gap-2 text-xs font-semibold text-teal-800">
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Note only</span>
              </div>
            ) : readOnly ? (
              <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
            {isFailed ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4">
                  <ImageOff className="w-7 h-7 mb-2" aria-hidden="true" />
                  <span className="text-xs font-medium text-center">{photo.fileName}</span>
                </div>
              ) : (
                <img
                  src={displaySrc}
                  alt={`${areaName} — ${photo.note || photo.fileName}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [photo.id]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              )}
              </div>
            ) : (
            <button
              type="button"
              onClick={() => onAnnotatePhoto(photo.id)}
              aria-label={`Open annotator for ${photo.fileName} in ${areaName}`}
              className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden group text-left cursor-pointer"
            >
              {isFailed ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4">
                  <ImageOff className="w-7 h-7 mb-2" aria-hidden="true" />
                  <span className="text-xs font-medium text-center">{photo.fileName}</span>
                </div>
              ) : (
                <>
                  <img
                    src={displaySrc}
                    alt={`${areaName} — ${photo.note || photo.fileName}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [photo.id]: true }))
                    }
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  {!photo.annotatedSrc && photo.annotations.length > 0 && (
                    <svg
                      viewBox="0 0 400 300"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      {photo.annotations.map((ann, idx) => {
                        if (ann.type === 'circle') {
                          const cx = ((ann.start.x + ann.end.x) / 2) * 400;
                          const cy = ((ann.start.y + ann.end.y) / 2) * 300;
                          const rx = Math.max(8, (Math.abs(ann.end.x - ann.start.x) / 2) * 400);
                          const ry = Math.max(8, (Math.abs(ann.end.y - ann.start.y) / 2) * 300);
                          return (
                            <ellipse
                              key={ann.id}
                              cx={cx}
                              cy={cy}
                              rx={rx}
                              ry={ry}
                              fill="none"
                              stroke={ann.color}
                              strokeWidth="3.5"
                            />
                          );
                        }
                        if (ann.type === 'arrow') {
                          return (
                            <line
                              key={ann.id}
                              x1={ann.start.x * 400}
                              y1={ann.start.y * 300}
                              x2={ann.end.x * 400}
                              y2={ann.end.y * 300}
                              stroke={ann.color}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                            />
                          );
                        }
                        if (ann.type === 'pen' && ann.points.length > 1) {
                          const pts = ann.points
                            .map((pt) => `${pt.x * 400},${pt.y * 300}`)
                            .join(' ');
                          return (
                            <polyline
                              key={ann.id}
                              points={pts}
                              fill="none"
                              stroke={ann.color}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          );
                        }
                        if (ann.type === 'pin') {
                          const px = ann.position.x * 400;
                          const py = ann.position.y * 300;
                          const pinNum = photo.annotations
                            .slice(0, idx + 1)
                            .filter((a) => a.type === 'pin').length;
                          const labelW = Math.min(150, ann.label.length * 6.8 + 16);
                          const boxX = Math.min(px + 16, 400 - labelW - 8);
                          const boxY = Math.max(8, Math.min(py - 11, 300 - 30));
                          return (
                            <g key={ann.id}>
                              <circle
                                cx={px}
                                cy={py}
                                r="11"
                                fill={ann.color}
                                stroke="#ffffff"
                                strokeWidth="2.5"
                              />
                              <text
                                x={px}
                                y={py + 4}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="11"
                                fontWeight="700"
                              >
                                {pinNum}
                              </text>
                              {ann.label.trim() && (
                                <>
                                  <rect
                                    x={boxX}
                                    y={boxY}
                                    width={labelW}
                                    height="22"
                                    rx="5"
                                    fill="rgba(15, 23, 42, 0.88)"
                                  />
                                  <text
                                    x={boxX + 8}
                                    y={boxY + 14.5}
                                    fill="#ffffff"
                                    fontSize="10.5"
                                    fontWeight="600"
                                  >
                                    {ann.label}
                                  </text>
                                </>
                              )}
                            </g>
                          );
                        }
                        return null;
                      })}
                    </svg>
                  )}
                </>
              )}
            </button>
            )}

            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="font-medium text-slate-700 truncate">{areaName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums shrink-0">
                      {formatPhotoTimestamp(photo.capturedAt)}
                    </span>
                    {photo.annotations.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-teal-700 font-medium shrink-0">
                          {photo.annotations.length} mark
                          {photo.annotations.length === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {photo.cleanerName && (
                  <p className="text-xs text-slate-500 truncate">
                    Submitted by{' '}
                    <span className="font-medium text-slate-700">{photo.cleanerName}</span>
                    {memberRolesById?.[photo.cleanerId]
                      ? ` · ${memberRolesById[photo.cleanerId]}`
                      : ''}
                  </p>
                )}

                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {photo.status === 'follow-up' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={
                      photo.status === 'follow-up' ? 'text-amber-800' : 'text-teal-800'
                    }
                  >
                    {statusLabel}
                  </span>
                  {!isNoteOnly && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          photo.uploadStatus === 'uploaded'
                            ? 'text-emerald-700'
                            : photo.uploadStatus === 'error'
                              ? 'text-red-700'
                              : 'text-slate-500 font-normal'
                        }
                      >
                        {getUploadStatusLabel(photo.uploadStatus)}
                      </span>
                    </>
                  )}
                </div>

                <p className={`text-sm text-slate-800 leading-snug ${isNoteOnly ? 'whitespace-pre-line' : 'line-clamp-2'}`}>
                  {photo.note.trim() || photo.fileName}
                </p>

                {photo.uploadError && (
                  <p className="text-xs text-red-600 line-clamp-2">{photo.uploadError}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {readOnly ? (
                  <span className="text-xs text-slate-500">Sent in report</span>
                ) : isNoteOnly ? (
                  <span className="text-xs text-slate-500">Sent to manager</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAnnotatePhoto(photo.id)}
                    aria-label={`Annotate ${photo.fileName}`}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Annotate</span>
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  {isNoteOnly ? null : photo.uploadStatus === 'uploaded' && photo.driveWebViewLink ? (
                    <a
                      href={photo.driveWebViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${photo.fileName} in Google Drive`}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Drive</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  ) : readOnly ? null : showManagerActions ? (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => onUploadSinglePhoto(photo.id)}
                      aria-label={`Upload ${photo.fileName} to Drive`}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                    >
                      {isUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{isUploading ? 'Uploading' : 'Upload'}</span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                      In report
                    </span>
                  )}

                  {canDelete &&
                    !readOnly &&
                    (confirmDeleteId === photo.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePhoto(photo.id);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={`Confirm delete ${photo.fileName}`}
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label={`Cancel delete ${photo.fileName}`}
                          className="min-h-[40px] px-2 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(photo.id)}
                        aria-label={`Delete ${photo.fileName}`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
