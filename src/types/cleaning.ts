export type PhotoStatus = 'cleaned' | 'follow-up' | 'before' | 'after';

export type UploadStatus = 'local' | 'uploading' | 'uploaded' | 'error';

export type AnnotationTool = 'pen' | 'arrow' | 'circle' | 'pin';

export type WeekdayCode = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type AuthenticatedRole = 'owner' | 'manager' | 'cleaner';

export type ColorSchemeId = 'default' | 'dark' | 'custom';

export interface CustomThemeColors {
  primary: string;
  secondary: string;
  background: string;
}

export interface ThemeSettings {
  mode: ColorSchemeId;
  custom: CustomThemeColors;
}

export interface NormalizedPoint {
  x: number; // 0..1 relative to image width
  y: number; // 0..1 relative to image height
}

export interface PenStrokeAnnotation {
  id: string;
  type: 'pen';
  color: string;
  strokeWidth: number;
  points: NormalizedPoint[];
}

export interface ShapeAnnotation {
  id: string;
  type: 'arrow' | 'circle';
  color: string;
  strokeWidth: number;
  start: NormalizedPoint;
  end: NormalizedPoint;
}

export interface PinAnnotation {
  id: string;
  type: 'pin';
  color: string;
  position: NormalizedPoint;
  label: string;
}

export type PhotoAnnotation = PenStrokeAnnotation | ShapeAnnotation | PinAnnotation;

export interface CleaningArea {
  id: string;
  name: string;
  checklistDone: boolean;
  checklistNote: string;
}

export interface OrganizationConfig {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  driveRootFolderId?: string;
  driveRootFolderUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagerMember {
  id: string; // normalized email key
  ownerId: string;
  uid?: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  addedByEmail: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CleanerMember {
  id: string;
  ownerId?: string;
  name: string;
  email: string;
  phone: string;
  roleTitle: string;
  active: boolean;
  assignedSiteIds: string[]; // Empty array means assigned to all sites
  createdAt: string;
  updatedAt?: string;
}

export interface CleaningPhoto {
  id: string;
  ownerId?: string;
  jobId: string;
  areaId: string;
  cleanerId: string;
  cleanerName: string;
  cleanerEmail: string;
  submittedByUid?: string;
  fileName: string;
  originalSrc: string;
  annotatedSrc?: string;
  annotations: PhotoAnnotation[];
  status: PhotoStatus;
  note: string;
  capturedAt: string; // ISO timestamp
  uploadStatus: UploadStatus;
  driveFileId?: string;
  driveWebViewLink?: string;
  uploadError?: string;
  reportId?: string;
  archivedAt?: string;
}

export interface CleaningJob {
  id: string;
  ownerId?: string;
  clientName: string;
  siteAddress: string;
  clientEmail: string;
  crewLead: string;
  serviceDate: string; // YYYY-MM-DD
  areas: CleaningArea[];
  dailySummaryEnabled: boolean;
  summarySendTime: string; // HH:mm 24-hour format
  summaryTimezone: string;
  summaryDays?: WeekdayCode[]; // Deprecated optional legacy field
  lastSummarySentAt?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SentReportLog {
  id: string;
  ownerId?: string;
  jobId: string;
  clientName: string;
  recipientEmail: string;
  subject: string;
  photoCount: number;
  noteCount?: number;
  uploadedCount: number;
  sentAt: string;
  gmailMessageId?: string;
}

export interface ManagerProfile {
  ownerId: string;
  email: string;
  displayName: string;
  driveRootFolderId?: string;
  driveRootFolderUrl?: string;
  updatedAt?: string;
}

export type WorkspaceMode = 'manager' | 'cleaner';

export type ManagerTab = 'sites' | 'submissions' | 'cleaners' | 'reports' | 'settings';

export type AppView = 'photos' | 'capture' | 'summary';
