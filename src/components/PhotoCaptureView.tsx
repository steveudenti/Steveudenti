import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Pencil, Upload, VideoOff, X } from 'lucide-react';
import type { CleaningArea, CleaningJob, PhotoStatus } from '../types/cleaning';
import { fileToResizedDataUrl } from '../utils/canvasAnnotations';
import { getDefaultOtherAreaId, OTHER_AREA_ID } from '../utils/reportUtils';

interface PhotoCaptureViewProps {
  activeJob: CleaningJob;
  initialAreaId: string | 'all';
  title?: string;
  cleanerAttribution?: string;
  backLabel?: string;
  submitLabel?: string;
  submitNoteOnlyLabel?: string;
  saveAndAnnotateLabel?: string;
  onSavePhoto: (params: {
    areaId: string;
    fileName: string;
    originalSrc: string;
    status: PhotoStatus;
    note: string;
    openAnnotator: boolean;
  }) => void;
  onCancel: () => void;
}

export const PhotoCaptureView: React.FC<PhotoCaptureViewProps> = ({
  activeJob,
  initialAreaId,
  title = 'Add Photo or Note',
  cleanerAttribution,
  backLabel = 'Back',
  submitLabel = 'Save Photo to Report',
  submitNoteOnlyLabel = 'Save Note to Report',
  saveAndAnnotateLabel = 'Annotate & Save Photo',
  onSavePhoto,
  onCancel,
}) => {
  const hasCustomOther = activeJob.areas.some(
    (a) => a.name.trim().toLowerCase() === 'other'
  );
  const selectableAreas: CleaningArea[] = hasCustomOther
    ? activeJob.areas
    : [
        ...activeJob.areas,
        { id: OTHER_AREA_ID, name: 'Other', checklistDone: false, checklistNote: '' },
      ];

  const resolveDefaultAreaId = () =>
    initialAreaId !== 'all' && selectableAreas.some((a) => a.id === initialAreaId)
      ? initialAreaId
      : getDefaultOtherAreaId(activeJob.areas);

  const [areaId, setAreaId] = useState(resolveDefaultAreaId);
  const [status, setStatus] = useState<PhotoStatus>('cleaned');
  const [note, setNote] = useState('');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState('cleaned-area.jpg');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAreaId(
      initialAreaId !== 'all' && selectableAreas.some((a) => a.id === initialAreaId)
        ? initialAreaId
        : getDefaultOtherAreaId(activeJob.areas)
    );
  }, [activeJob, initialAreaId]);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera preview is not available in this browser. Use Upload Photo below instead.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        'Camera access was blocked or unavailable. Use Upload Photo below to pick an existing photo.'
      );
    }
  };

  const captureFromLiveVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const areaName =
      selectableAreas.find((a) => a.id === areaId)?.name ?? 'area';
    const slug = areaName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setPreviewSrc(dataUrl);
    setFileName(`${slug}-${Date.now().toString().slice(-4)}.jpg`);
    setFormError(null);
    stopCamera();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFormError(null);
    setIsProcessingFile(true);
    stopCamera();
    try {
      if (files.length === 1) {
        const file = files[0];
        const dataUrl = await fileToResizedDataUrl(file);
        setPreviewSrc(dataUrl);
        setFileName(file.name.replace(/\.[^.]+$/, '') + '.jpg');
      } else {
        for (let i = 0; i < files.length; i += 1) {
          const file = files[i];
          const dataUrl = await fileToResizedDataUrl(file);
          onSavePhoto({
            areaId,
            fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
            originalSrc: dataUrl,
            status,
            note: note.trim(),
            openAnnotator: false,
          });
        }
        onCancel();
      }
    } catch {
      setFormError('Unable to read the selected image file. Please try a JPEG or PNG photo.');
    } finally {
      setIsProcessingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = (openAnnotator: boolean) => {
    const trimmedNote = note.trim();
    if (!previewSrc && !trimmedNote) {
      setFormError('Take a photo, upload an image, or enter a note before saving.');
      return;
    }
    if (!areaId) {
      setFormError('Select an area for this entry.');
      return;
    }
    const hasPhoto = Boolean(previewSrc);
    onSavePhoto({
      areaId,
      fileName: hasPhoto ? fileName : 'note-entry.txt',
      originalSrc: previewSrc ?? '',
      status,
      note: trimmedNote,
      openAnnotator: hasPhoto && openAnnotator,
    });
  };

  const statusOptions: { value: PhotoStatus; label: string }[] = [
    { value: 'cleaned', label: 'Cleaned' },
    { value: 'follow-up', label: 'Needs Follow-up' },
    { value: 'before', label: 'Before' },
    { value: 'after', label: 'After' },
  ];

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            {title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 truncate">
            {activeJob.clientName} · {activeJob.serviceDate}
            {cleanerAttribution ? ` · ${cleanerAttribution}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onCancel();
          }}
          className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          {backLabel}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Simplified Camera Square & Upload Button */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          {cameraActive ? (
            <>
              <div className="relative aspect-square max-w-sm mx-auto w-full bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="max-w-sm mx-auto w-full flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={captureFromLiveVideo}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  <VideoOff className="w-4 h-4" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </>
          ) : previewSrc ? (
            <div className="relative aspect-square max-w-sm mx-auto w-full bg-slate-900 rounded-2xl overflow-hidden">
              <img
                src={previewSrc}
                alt="Captured area preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setPreviewSrc(null)}
                aria-label="Remove photo"
                className="absolute top-3 right-3 min-w-[36px] min-h-[36px] rounded-full bg-slate-900/75 text-white hover:bg-slate-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startLiveCamera}
              aria-label="Open camera"
              data-testid="open-camera-square"
              className="aspect-square max-w-sm mx-auto w-full bg-slate-900 hover:bg-slate-800 active:scale-[0.99] rounded-2xl flex items-center justify-center text-white transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-600"
            >
              <Camera className="w-16 h-16 text-white" aria-hidden="true" />
            </button>
          )}

          {cameraError && (
            <p
              role="alert"
              className="max-w-sm mx-auto text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3"
            >
              {cameraError}
            </p>
          )}

          {!cameraActive && (
            <div className="max-w-sm mx-auto w-full">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                data-testid="upload-existing-photo-button"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{isProcessingFile ? 'Processing...' : 'Upload Photo'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                aria-label="Upload existing photos"
                className="sr-only"
              />
            </div>
          )}
        </div>

        {/* Right: Organization & Notes Form */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Entry Details
          </h2>

          {formError && (
            <div
              role="alert"
              className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
            >
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="capture-area-select"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Cleaned Area / Room
            </label>
            <select
              id="capture-area-select"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {selectableAreas.map((area: CleaningArea) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Inspection Status
            </span>
            <div className="grid grid-cols-2 gap-2">
              {statusOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                    status === opt.value
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="capture-note-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Note
            </label>
            <textarea
              id="capture-note-input"
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. Restocked paper towels or note an issue needing follow-up."
              className="w-full px-3 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            {previewSrc ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                  <span>{saveAndAnnotateLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit(false)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{submitLabel}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="submit-note-only-button"
                onClick={() => handleSubmit(false)}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{submitNoteOnlyLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
