export const COMPLAINT_CATEGORIES = [
  'Road Potholes',
  'Garbage Accumulation',
  'Water Leakage',
  'Damaged Roads',
  'Drainage Problems',
  'Street Lighting',
  'Other Infrastructure',
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export type ComplaintSeverity = (typeof COMPLAINT_SEVERITIES)[number];

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
  'Rejected',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const DEFAULT_DEPARTMENT_NAMES = [
  'Unassigned',
  'Roads and Infrastructure',
  'Sanitation',
  'Water Supply',
  'Drainage',
  'Electricity and Street Lighting',
  'General Municipal Services',
] as const;

export type LanguageCode = 'en' | 'te';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  ward?: string;
  preferredLanguage: LanguageCode;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description?: string;
  contactEmail?: string;
  active: boolean;
  createdAt: Date | null;
}

export interface Officer {
  id: string;
  fullName: string;
  designation: string;
  departmentId: string;
  departmentName: string;
  email?: string;
  wardCoverage?: string;
  active: boolean;
  createdAt: Date | null;
}

export interface Complaint {
  id: string;
  complaintCode: string;
  ownerId: string;
  ownerName: string;
  title: string;
  category: ComplaintCategory;
  description: string;
  severity: ComplaintSeverity;
  status: ComplaintStatus;
  department: string;
  assignedDepartmentId?: string;
  assignedOfficerId?: string;
  assignedOfficerName?: string;
  locationText: string;
  landmark?: string;
  ward?: string;
  latitude?: number;
  longitude?: number;
  hasImage: boolean;
  hasResolutionImage?: boolean;
  imageUrl?: string;
  resolutionImageUrl?: string;
  sampleImageKey?: string;
  isSampleData: boolean;
  aiSuggestedCategory?: string;
  aiExplanation?: string;
  aiModel?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  resolvedAt?: Date | null;
}

export interface ComplaintUpdate {
  id: string;
  complaintId: string;
  authorId: string;
  authorName: string;
  authorRole: 'Citizen' | 'Authority';
  message: string;
  newStatus: ComplaintStatus;
  createdAt: Date | null;
}

export interface ComplaintMedia {
  complaintId: string;
  ownerId: string;
  kind?: 'before' | 'after';
  fileName: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  dataUrl: string;
  createdAt: Date | null;
}

export interface AiAnalysisRecord {
  id: string;
  complaintId: string;
  ownerId: string;
  predictedCategory: string;
  isCivicIssue: boolean;
  isBlurryOrUnclear: boolean;
  explanation: string;
  suggestedTitle?: string;
  suggestedDescription?: string;
  suggestedUrgency?: ComplaintSeverity;
  modelName: string;
  createdAt: Date | null;
}

export interface YoloBoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface YoloDetection {
  class_id: number;
  class_name: string;
  confidence: number;
  bbox: YoloBoundingBox;
  bbox_normalized: YoloBoundingBox;
}

export interface YoloModelInfo {
  model_file: string;
  architecture: string;
  image_size: number;
  num_classes: number | null;
  classes: Array<{ id: number; name: string }>;
  training_metadata?: {
    architecture?: string;
    trained_image_size?: number;
    epochs?: number;
    early_stopping?: boolean;
    dataset?: string;
    reported_val_map50?: number;
    reported_val_map50_95?: number;
    reported_pothole_val_map50?: number;
  };
}

export interface YoloDetectionResponse {
  status: 'ok';
  image_width: number;
  image_height: number;
  inference_time_ms: number;
  confidence_threshold: number;
  iou_threshold: number;
  detection_count: number;
  detections: YoloDetection[];
  model_info: YoloModelInfo;
}

export interface DuplicateCandidateRecord {
  id: string;
  sourceComplaintId: string;
  sourceComplaintCode: string;
  ownerId: string;
  candidateComplaintId: string;
  candidateComplaintCode: string;
  candidateCategory?: string;
  candidateLocation?: string;
  distanceMeters?: number;
  textSimilarity?: number;
  combinedScore: number;
  reason: string;
  reviewStatus: 'Pending' | 'Confirmed' | 'Dismissed';
  modelName?: string;
  reviewedBy?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  complaintId: string;
  complaintCode: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: Date | null;
}

export interface AuditLogEntry {
  id: string;
  authorityId: string;
  authorityName: string;
  action: string;
  targetType: 'complaint' | 'duplicate' | 'department' | 'officer';
  targetId: string;
  targetLabel?: string;
  previousStatus?: string;
  newStatus?: string;
  remarks?: string;
  createdAt: Date | null;
}

export type AppRoute =
  | { page: 'landing' }
  | { page: 'register' }
  | { page: 'login' }
  | { page: 'dashboard' }
  | { page: 'submit' }
  | { page: 'complaints' }
  | { page: 'complaint-detail'; id: string }
  | { page: 'notifications' }
  | { page: 'profile' }
  | { page: 'authority-login' }
  | { page: 'authority' }
  | { page: 'authority-manage' }
  | { page: 'authority-departments' }
  | { page: 'authority-duplicates' }
  | { page: 'authority-audit' }
  | { page: 'assistant' }
  | { page: 'about' };

// Validation constants synchronized verbatim with firebase-blueprint.json
export const VALIDATION_LIMITS = {
  titleMin: 5,
  titleMax: 140,
  descriptionMin: 15,
  descriptionMax: 2000,
  locationMin: 4,
  locationMax: 240,
  landmarkMax: 160,
  wardMax: 80,
  phoneMax: 24,
  nameMin: 1,
  nameMax: 100,
  remarkMin: 3,
  remarkMax: 1000,
  mediaDataUrlMaxChars: 180000,
  mediaMaxBytes: 140000,
  complaintCodePattern: /^CIV-[0-9]{4}-[A-Z0-9]{4,8}$/,
} as const;
