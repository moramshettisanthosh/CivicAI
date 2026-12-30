import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { SAMPLE_COMPLAINT_SEEDS } from './sampleData';
import type {
  AiAnalysisRecord,
  AuditLogEntry,
  Complaint,
  ComplaintCategory,
  ComplaintMedia,
  ComplaintSeverity,
  ComplaintStatus,
  ComplaintUpdate,
  Department,
  DuplicateCandidateRecord,
  LanguageCode,
  NotificationItem,
  Officer,
  UserProfile,
} from '../types/civic';
import { VALIDATION_LIMITS } from '../types/civic';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

export function generateComplaintCode(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `CIV-${year}-${suffix}`;
}

export function makeSafeDocId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  return `${prefix}_${Date.now()}_${rand}`;
}

function mapComplaintDoc(id: string, data: Record<string, unknown>): Complaint {
  return {
    id,
    complaintCode: String(data.complaintCode || ''),
    ownerId: String(data.ownerId || ''),
    ownerName: String(data.ownerName || 'Citizen'),
    title: String(data.title || ''),
    category: data.category as ComplaintCategory,
    description: String(data.description || ''),
    severity: data.severity as ComplaintSeverity,
    status: data.status as ComplaintStatus,
    department: String(data.department || 'Unassigned'),
    assignedDepartmentId: data.assignedDepartmentId ? String(data.assignedDepartmentId) : undefined,
    assignedOfficerId: data.assignedOfficerId ? String(data.assignedOfficerId) : undefined,
    assignedOfficerName: data.assignedOfficerName ? String(data.assignedOfficerName) : undefined,
    locationText: String(data.locationText || ''),
    landmark: data.landmark ? String(data.landmark) : undefined,
    ward: data.ward ? String(data.ward) : undefined,
    latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
    longitude: typeof data.longitude === 'number' ? data.longitude : undefined,
    hasImage: Boolean(data.hasImage),
    hasResolutionImage: Boolean(data.hasResolutionImage),
    imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
    resolutionImageUrl: data.resolutionImageUrl ? String(data.resolutionImageUrl) : undefined,
    sampleImageKey: data.sampleImageKey ? String(data.sampleImageKey) : undefined,
    isSampleData: Boolean(data.isSampleData),
    aiSuggestedCategory: data.aiSuggestedCategory ? String(data.aiSuggestedCategory) : undefined,
    aiExplanation: data.aiExplanation ? String(data.aiExplanation) : undefined,
    aiModel: data.aiModel ? String(data.aiModel) : undefined,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    resolvedAt: toDate(data.resolvedAt),
  };
}

// ---- User Profiles ----
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid),
      displayName: String(d.displayName || ''),
      email: String(d.email || ''),
      phone: d.phone ? String(d.phone) : undefined,
      ward: d.ward ? String(d.ward) : undefined,
      preferredLanguage: d.preferredLanguage === 'te' ? 'te' : 'en',
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function upsertUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  ward?: string;
  preferredLanguage: LanguageCode;
  isNew: boolean;
}): Promise<void> {
  const path = `users/${params.uid}`;
  const cleanName = params.displayName.trim().slice(0, VALIDATION_LIMITS.nameMax);
  const cleanWard = params.ward?.trim().slice(0, VALIDATION_LIMITS.wardMax);
  const cleanPhone = params.phone?.trim().slice(0, VALIDATION_LIMITS.phoneMax);
  try {
    if (params.isNew) {
      const payload: Record<string, unknown> = {
        uid: params.uid,
        displayName: cleanName || 'Citizen',
        email: params.email.trim(),
        preferredLanguage: params.preferredLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanWard) payload.ward = cleanWard;
      if (cleanPhone) payload.phone = cleanPhone;
      await setDoc(doc(db, 'users', params.uid), payload);
    } else {
      const payload: Record<string, unknown> = {
        displayName: cleanName || 'Citizen',
        preferredLanguage: params.preferredLanguage,
        updatedAt: serverTimestamp(),
      };
      if (cleanWard !== undefined) payload.ward = cleanWard;
      if (cleanPhone !== undefined) payload.phone = cleanPhone;
      await setDoc(doc(db, 'users', params.uid), payload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkAdminDocExists(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---- Image Compression ----
export async function compressImageForFirestore(
  file: File,
  maxWidth = 640,
): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  fileName: string;
}> {
  const accepted = ['image/jpeg', 'image/png', 'image/webp'];
  if (!accepted.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP photograph.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 12 MB.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxWidth / img.width);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.72;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > VALIDATION_LIMITS.mediaDataUrlMaxChars && quality > 0.3) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > VALIDATION_LIMITS.mediaDataUrlMaxChars) {
      throw new Error('Image is too complex to attach within storage limits. Please choose a simpler or cropped photo.');
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const sizeBytes = Math.ceil((base64Part.length * 3) / 4);
    const safeName = file.name.replace(/[^\w.\- ]/g, '_').slice(0, 120) || 'evidence.jpg';

    return { dataUrl, mimeType: 'image/jpeg', sizeBytes, fileName: safeName };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Prepares a higher-detail copy of the uploaded photo for YOLOv11n inference (up to 1024px),
 * keeping crack and pothole textures sharper than the compact Firestore thumbnail fallback.
 */
export async function prepareImageForYolo(
  file: File,
  maxWidth = 1024,
): Promise<string> {
  const accepted = ['image/jpeg', 'image/png', 'image/webp'];
  if (!accepted.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP photograph.');
  }
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image for YOLOv11.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxWidth / img.width);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas processing is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.88;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 2_400_000 && quality > 0.5) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

// ---- Complaints ----
export interface AiImageAnalysisPayload {
  isCivicIssue: boolean;
  isBlurryOrUnclear: boolean;
  predictedCategory: string;
  suggestedUrgency: ComplaintSeverity;
  explanation: string;
  suggestedTitle: string;
  suggestedDescription: string;
  modelName: string;
}

export interface DuplicateMatchInput {
  candidateComplaintId: string;
  candidateComplaintCode: string;
  candidateCategory: string;
  candidateLocation: string;
  distanceMeters?: number;
  textSimilarity: number;
  combinedScore: number;
  reason: string;
  modelName: string;
}

export interface CreateComplaintInput {
  ownerId: string;
  ownerName: string;
  title: string;
  category: ComplaintCategory;
  description: string;
  severity: ComplaintSeverity;
  locationText: string;
  landmark?: string;
  ward?: string;
  latitude?: number;
  longitude?: number;
  imageUrl?: string;
  aiSuggestedCategory?: string;
  aiExplanation?: string;
  aiModel?: string;
  aiAnalysis?: AiImageAnalysisPayload | null;
  duplicateMatches?: DuplicateMatchInput[];
  media?: {
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    fileName: string;
  } | null;
}

export async function createComplaint(
  input: CreateComplaintInput,
): Promise<{ id: string; complaintCode: string }> {
  const id = makeSafeDocId('cmp');
  const complaintCode = generateComplaintCode();
  const updateId = makeSafeDocId('upd');
  const notifId = makeSafeDocId('ntf');

  const batch = writeBatch(db);
  const complaintPayload: Record<string, unknown> = {
    complaintCode,
    ownerId: input.ownerId,
    ownerName: input.ownerName.trim().slice(0, VALIDATION_LIMITS.nameMax),
    title: input.title.trim().slice(0, VALIDATION_LIMITS.titleMax),
    category: input.category,
    description: input.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
    severity: input.severity,
    status: 'Submitted',
    department: 'Unassigned',
    locationText: input.locationText.trim().slice(0, VALIDATION_LIMITS.locationMax),
    hasImage: Boolean(input.media || input.imageUrl),
    isSampleData: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.landmark?.trim()) complaintPayload.landmark = input.landmark.trim().slice(0, VALIDATION_LIMITS.landmarkMax);
  if (input.ward?.trim()) complaintPayload.ward = input.ward.trim().slice(0, VALIDATION_LIMITS.wardMax);
  if (typeof input.latitude === 'number' && Number.isFinite(input.latitude)) {
    complaintPayload.latitude = Number(input.latitude.toFixed(6));
  }
  if (typeof input.longitude === 'number' && Number.isFinite(input.longitude)) {
    complaintPayload.longitude = Number(input.longitude.toFixed(6));
  }
  if (input.imageUrl) complaintPayload.imageUrl = input.imageUrl.slice(0, 600);
  if (input.aiSuggestedCategory) complaintPayload.aiSuggestedCategory = input.aiSuggestedCategory.slice(0, 64);
  if (input.aiExplanation) complaintPayload.aiExplanation = input.aiExplanation.slice(0, 600);
  if (input.aiModel) complaintPayload.aiModel = input.aiModel.slice(0, 64);

  batch.set(doc(db, 'complaints', id), complaintPayload);

  batch.set(doc(db, 'complaints', id, 'updates', updateId), {
    complaintId: id,
    authorId: input.ownerId,
    authorName: input.ownerName.trim().slice(0, VALIDATION_LIMITS.nameMax),
    authorRole: 'Citizen',
    message: 'Complaint registered and awaiting municipal authority review.',
    newStatus: 'Submitted',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    recipientId: input.ownerId,
    complaintId: id,
    complaintCode,
    title: 'Complaint Submitted',
    message: `Your complaint ${complaintCode} (${input.category}) has been registered and is awaiting review.`,
    read: false,
    createdAt: serverTimestamp(),
  });

  if (input.media && !input.imageUrl) {
    batch.set(doc(db, 'complaintMedia', id), {
      complaintId: id,
      ownerId: input.ownerId,
      kind: 'before',
      fileName: input.media.fileName,
      mimeType: input.media.mimeType,
      sizeBytes: input.media.sizeBytes,
      dataUrl: input.media.dataUrl,
      createdAt: serverTimestamp(),
    });
  }

  if (input.aiAnalysis) {
    const analysisId = makeSafeDocId('aia');
    batch.set(doc(db, 'ai_analysis', analysisId), {
      complaintId: id,
      ownerId: input.ownerId,
      predictedCategory: input.aiAnalysis.predictedCategory.slice(0, 64),
      isCivicIssue: input.aiAnalysis.isCivicIssue,
      isBlurryOrUnclear: input.aiAnalysis.isBlurryOrUnclear,
      explanation: input.aiAnalysis.explanation.slice(0, 1000),
      suggestedTitle: input.aiAnalysis.suggestedTitle.slice(0, 140),
      suggestedDescription: input.aiAnalysis.suggestedDescription.slice(0, 2000),
      suggestedUrgency: input.aiAnalysis.suggestedUrgency,
      modelName: input.aiAnalysis.modelName.slice(0, 64),
      createdAt: serverTimestamp(),
    });
  }

  if (input.duplicateMatches && input.duplicateMatches.length > 0) {
    for (const match of input.duplicateMatches.slice(0, 5)) {
      const dupId = makeSafeDocId('dup');
      const dupPayload: Record<string, unknown> = {
        sourceComplaintId: id,
        sourceComplaintCode: complaintCode,
        ownerId: input.ownerId,
        candidateComplaintId: match.candidateComplaintId,
        candidateComplaintCode: match.candidateComplaintCode,
        candidateCategory: match.candidateCategory.slice(0, 64),
        candidateLocation: match.candidateLocation.slice(0, 240),
        textSimilarity: Number(match.textSimilarity.toFixed(4)),
        combinedScore: Number(Math.max(0, Math.min(1, match.combinedScore)).toFixed(4)),
        reason: match.reason.slice(0, 500),
        reviewStatus: 'Pending',
        modelName: match.modelName.slice(0, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof match.distanceMeters === 'number') {
        dupPayload.distanceMeters = match.distanceMeters;
      }
      batch.set(doc(db, 'duplicate_candidates', dupId), dupPayload);
    }
  }

  try {
    await batch.commit();
    return { id, complaintCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `complaints/${id}`);
  }
}

export async function updateComplaintByCitizen(params: {
  complaintId: string;
  title: string;
  description: string;
  locationText: string;
  landmark?: string;
  ward?: string;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      title: params.title.trim().slice(0, VALIDATION_LIMITS.titleMax),
      description: params.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
      locationText: params.locationText.trim().slice(0, VALIDATION_LIMITS.locationMax),
      updatedAt: serverTimestamp(),
    };
    if (params.landmark !== undefined) payload.landmark = params.landmark.trim().slice(0, VALIDATION_LIMITS.landmarkMax);
    if (params.ward !== undefined) payload.ward = params.ward.trim().slice(0, VALIDATION_LIMITS.wardMax);
    await updateDoc(doc(db, 'complaints', params.complaintId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${params.complaintId}`);
  }
}

export async function cancelComplaintByCitizen(complaintId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'complaints', complaintId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `complaints/${complaintId}`);
  }
}

export async function listMyComplaints(uid: string): Promise<Complaint[]> {
  try {
    const q = query(
      collection(db, 'complaints'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapComplaintDoc(d.id, d.data()));
  } catch {
    try {
      const qFallback = query(
        collection(db, 'complaints'),
        where('ownerId', '==', uid),
        limit(150),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => mapComplaintDoc(d.id, d.data()));
      return items.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'complaints');
    }
  }
}

export async function listAllComplaints(): Promise<Complaint[]> {
  try {
    const q = query(collection(db, 'complaints'), orderBy('createdAt', 'desc'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapComplaintDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'complaints');
  }
}

export async function getComplaintDetail(id: string): Promise<{
  complaint: Complaint | null;
  updates: ComplaintUpdate[];
  media: ComplaintMedia | null;
  resolutionMedia: ComplaintMedia | null;
  aiAnalyses: AiAnalysisRecord[];
}> {
  let complaint: Complaint | null = null;
  try {
    const snap = await getDoc(doc(db, 'complaints', id));
    if (!snap.exists()) {
      return { complaint: null, updates: [], media: null, resolutionMedia: null, aiAnalyses: [] };
    }
    complaint = mapComplaintDoc(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `complaints/${id}`);
  }

  let updates: ComplaintUpdate[] = [];
  try {
    const uq = query(collection(db, 'complaints', id, 'updates'), orderBy('createdAt', 'asc'), limit(100));
    const uSnap = await getDocs(uq);
    updates = uSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        complaintId: String(data.complaintId),
        authorId: String(data.authorId),
        authorName: String(data.authorName || 'System'),
        authorRole: data.authorRole === 'Authority' ? 'Authority' : 'Citizen',
        message: String(data.message || ''),
        newStatus: data.newStatus as ComplaintStatus,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `complaints/${id}/updates`);
  }

  let media: ComplaintMedia | null = null;
  if (complaint.hasImage && !complaint.sampleImageKey && !complaint.imageUrl) {
    try {
      const mSnap = await getDoc(doc(db, 'complaintMedia', id));
      if (mSnap.exists()) {
        const md = mSnap.data();
        media = {
          complaintId: String(md.complaintId),
          ownerId: String(md.ownerId),
          kind: 'before',
          fileName: String(md.fileName),
          mimeType: md.mimeType as 'image/jpeg' | 'image/webp' | 'image/png',
          sizeBytes: Number(md.sizeBytes),
          dataUrl: String(md.dataUrl),
          createdAt: toDate(md.createdAt),
        };
      }
    } catch {
      media = null;
    }
  }

  let resolutionMedia: ComplaintMedia | null = null;
  if (complaint.hasResolutionImage && !complaint.resolutionImageUrl) {
    try {
      const rSnap = await getDoc(doc(db, 'complaintMedia', `${id}_after`));
      if (rSnap.exists()) {
        const md = rSnap.data();
        resolutionMedia = {
          complaintId: String(md.complaintId),
          ownerId: String(md.ownerId),
          kind: 'after',
          fileName: String(md.fileName),
          mimeType: md.mimeType as 'image/jpeg' | 'image/webp' | 'image/png',
          sizeBytes: Number(md.sizeBytes),
          dataUrl: String(md.dataUrl),
          createdAt: toDate(md.createdAt),
        };
      }
    } catch {
      resolutionMedia = null;
    }
  }

  let aiAnalyses: AiAnalysisRecord[] = [];
  try {
    const aq = query(collection(db, 'ai_analysis'), where('complaintId', '==', id), limit(5));
    const aSnap = await getDocs(aq);
    aiAnalyses = aSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        complaintId: String(data.complaintId),
        ownerId: String(data.ownerId),
        predictedCategory: String(data.predictedCategory),
        isCivicIssue: Boolean(data.isCivicIssue),
        isBlurryOrUnclear: Boolean(data.isBlurryOrUnclear),
        explanation: String(data.explanation),
        suggestedTitle: data.suggestedTitle ? String(data.suggestedTitle) : undefined,
        suggestedDescription: data.suggestedDescription ? String(data.suggestedDescription) : undefined,
        suggestedUrgency: data.suggestedUrgency as ComplaintSeverity | undefined,
        modelName: String(data.modelName),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch {
    aiAnalyses = [];
  }

  return { complaint, updates, media, resolutionMedia, aiAnalyses };
}

export async function authorityUpdateComplaint(params: {
  complaintId: string;
  complaintCode: string;
  ownerId: string;
  previousStatus: ComplaintStatus;
  authorityId: string;
  authorityName: string;
  status: ComplaintStatus;
  department: string;
  assignedDepartmentId?: string;
  assignedOfficerId?: string;
  assignedOfficerName?: string;
  severity: ComplaintSeverity;
  remark: string;
  resolutionMedia?: {
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    fileName: string;
  } | null;
  resolutionImageUrl?: string;
}): Promise<void> {
  const updateId = makeSafeDocId('upd');
  const notifId = makeSafeDocId('ntf');
  const auditId = makeSafeDocId('aud');

  const batch = writeBatch(db);
  const patch: Record<string, unknown> = {
    status: params.status,
    department: params.department,
    severity: params.severity,
    updatedAt: serverTimestamp(),
  };

  if (params.assignedDepartmentId !== undefined) patch.assignedDepartmentId = params.assignedDepartmentId;
  if (params.assignedOfficerId !== undefined) patch.assignedOfficerId = params.assignedOfficerId;
  if (params.assignedOfficerName !== undefined) patch.assignedOfficerName = params.assignedOfficerName;
  if (params.status === 'Resolved') patch.resolvedAt = serverTimestamp();

  if (params.resolutionImageUrl) {
    patch.hasResolutionImage = true;
    patch.resolutionImageUrl = params.resolutionImageUrl.slice(0, 600);
  } else if (params.resolutionMedia) {
    patch.hasResolutionImage = true;
    batch.set(doc(db, 'complaintMedia', `${params.complaintId}_after`), {
      complaintId: params.complaintId,
      ownerId: params.ownerId,
      kind: 'after',
      fileName: params.resolutionMedia.fileName,
      mimeType: params.resolutionMedia.mimeType,
      sizeBytes: params.resolutionMedia.sizeBytes,
      dataUrl: params.resolutionMedia.dataUrl,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'complaints', params.complaintId), patch);

  batch.set(doc(db, 'complaints', params.complaintId, 'updates', updateId), {
    complaintId: params.complaintId,
    authorId: params.authorityId,
    authorName: params.authorityName.trim().slice(0, VALIDATION_LIMITS.nameMax),
    authorRole: 'Authority',
    message: params.remark.trim().slice(0, VALIDATION_LIMITS.remarkMax),
    newStatus: params.status,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    recipientId: params.ownerId,
    complaintId: params.complaintId,
    complaintCode: params.complaintCode,
    title: `Status updated to ${params.status}`,
    message: `${params.complaintCode} (${params.department}): ${params.remark.trim().slice(0, 420)}`,
    read: false,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'authority_audit_logs', auditId), {
    authorityId: params.authorityId,
    authorityName: params.authorityName.trim().slice(0, VALIDATION_LIMITS.nameMax),
    action: params.previousStatus !== params.status ? 'STATUS_UPDATED' : 'COMPLAINT_UPDATED',
    targetType: 'complaint',
    targetId: params.complaintId,
    targetLabel: params.complaintCode,
    previousStatus: params.previousStatus,
    newStatus: params.status,
    remarks: params.remark.trim().slice(0, VALIDATION_LIMITS.remarkMax),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${params.complaintId}`);
  }
}

export async function deleteComplaintAdmin(
  complaintId: string,
  complaintCode: string,
  authorityId: string,
  authorityName: string,
): Promise<void> {
  const auditId = makeSafeDocId('aud');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'complaints', complaintId));
  batch.set(doc(db, 'authority_audit_logs', auditId), {
    authorityId,
    authorityName: authorityName.trim().slice(0, 100),
    action: 'COMPLAINT_DELETED',
    targetType: 'complaint',
    targetId: complaintId,
    targetLabel: complaintCode,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `complaints/${complaintId}`);
  }
}

// ---- Departments & Officers ----
export async function listDepartments(): Promise<Department[]> {
  try {
    const snap = await getDocs(query(collection(db, 'departments'), orderBy('name', 'asc'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name),
        code: String(data.code),
        description: data.description ? String(data.description) : undefined,
        contactEmail: data.contactEmail ? String(data.contactEmail) : undefined,
        active: Boolean(data.active),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'departments');
  }
}

export async function createDepartment(params: {
  name: string;
  code: string;
  description?: string;
  contactEmail?: string;
  authorityId: string;
  authorityName: string;
}): Promise<string> {
  const id = makeSafeDocId('dept');
  const auditId = makeSafeDocId('aud');
  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    name: params.name.trim().slice(0, 100),
    code: params.code.trim().toUpperCase().slice(0, 20),
    active: true,
    createdAt: serverTimestamp(),
  };
  if (params.description?.trim()) payload.description = params.description.trim().slice(0, 400);
  if (params.contactEmail?.trim()) payload.contactEmail = params.contactEmail.trim().slice(0, 160);
  batch.set(doc(db, 'departments', id), payload);
  batch.set(doc(db, 'authority_audit_logs', auditId), {
    authorityId: params.authorityId,
    authorityName: params.authorityName,
    action: 'DEPARTMENT_CREATED',
    targetType: 'department',
    targetId: id,
    targetLabel: params.name.trim().slice(0, 100),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `departments/${id}`);
  }
}

export async function seedStandardDepartments(authorityId: string, authorityName: string): Promise<number> {
  const defaults = [
    { id: 'dept_roads', name: 'Roads and Infrastructure', code: 'ROADS', description: 'Potholes, resurfacing, footpaths, and road safety defects.' },
    { id: 'dept_sanitation', name: 'Sanitation', code: 'SANIT', description: 'Garbage collection, bins, and public cleanliness.' },
    { id: 'dept_water', name: 'Water Supply', code: 'WATER', description: 'Drinking water pipelines, valves, and leakages.' },
    { id: 'dept_drainage', name: 'Drainage', code: 'DRAIN', description: 'Stormwater drains, grates, and street flooding mitigation.' },
    { id: 'dept_electric', name: 'Electricity and Street Lighting', code: 'ELEC', description: 'Streetlights, poles, and public illumination.' },
    { id: 'dept_general', name: 'General Municipal Services', code: 'GEN', description: 'Other civic utilities and cross-department issues.' },
  ];
  const batch = writeBatch(db);
  for (const d of defaults) {
    batch.set(doc(db, 'departments', d.id), {
      name: d.name,
      code: d.code,
      description: d.description,
      active: true,
      createdAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'authority_audit_logs', makeSafeDocId('aud')), {
    authorityId,
    authorityName,
    action: 'DEPARTMENTS_INITIALIZED',
    targetType: 'department',
    targetId: 'dept_standard_set',
    targetLabel: '6 Standard Municipal Departments',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return defaults.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'departments');
  }
}

export async function listOfficers(): Promise<Officer[]> {
  try {
    const snap = await getDocs(query(collection(db, 'officers'), orderBy('fullName', 'asc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fullName: String(data.fullName),
        designation: String(data.designation),
        departmentId: String(data.departmentId),
        departmentName: String(data.departmentName),
        email: data.email ? String(data.email) : undefined,
        wardCoverage: data.wardCoverage ? String(data.wardCoverage) : undefined,
        active: Boolean(data.active),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'officers');
  }
}

export async function createOfficer(params: {
  fullName: string;
  designation: string;
  departmentId: string;
  departmentName: string;
  email?: string;
  wardCoverage?: string;
  authorityId: string;
  authorityName: string;
}): Promise<string> {
  const id = makeSafeDocId('off');
  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    fullName: params.fullName.trim().slice(0, 100),
    designation: params.designation.trim().slice(0, 100),
    departmentId: params.departmentId,
    departmentName: params.departmentName.trim().slice(0, 100),
    active: true,
    createdAt: serverTimestamp(),
  };
  if (params.email?.trim()) payload.email = params.email.trim().slice(0, 160);
  if (params.wardCoverage?.trim()) payload.wardCoverage = params.wardCoverage.trim().slice(0, 120);
  batch.set(doc(db, 'officers', id), payload);
  batch.set(doc(db, 'authority_audit_logs', makeSafeDocId('aud')), {
    authorityId: params.authorityId,
    authorityName: params.authorityName,
    action: 'OFFICER_CREATED',
    targetType: 'officer',
    targetId: id,
    targetLabel: params.fullName.trim().slice(0, 100),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `officers/${id}`);
  }
}

// ---- Notifications ----
export async function listNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        recipientId: String(data.recipientId),
        complaintId: String(data.complaintId),
        complaintCode: String(data.complaintCode),
        title: String(data.title),
        message: String(data.message),
        read: Boolean(data.read),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch {
    try {
      const qFallback = query(
        collection(db, 'notifications'),
        where('recipientId', '==', uid),
        limit(60),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          recipientId: String(data.recipientId),
          complaintId: String(data.complaintId),
          complaintCode: String(data.complaintCode),
          title: String(data.title),
          message: String(data.message),
          read: Boolean(data.read),
          createdAt: toDate(data.createdAt),
        };
      });
      return items.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'notifications');
    }
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((i) => !i.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const item of unread) {
    batch.update(doc(db, 'notifications', item.id), { read: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

// ---- Duplicate Candidates & Audit Logs ----
export async function listDuplicateCandidates(): Promise<DuplicateCandidateRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'duplicate_candidates'), orderBy('createdAt', 'desc'), limit(100)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sourceComplaintId: String(data.sourceComplaintId),
        sourceComplaintCode: String(data.sourceComplaintCode),
        ownerId: String(data.ownerId),
        candidateComplaintId: String(data.candidateComplaintId),
        candidateComplaintCode: String(data.candidateComplaintCode),
        candidateCategory: data.candidateCategory ? String(data.candidateCategory) : undefined,
        candidateLocation: data.candidateLocation ? String(data.candidateLocation) : undefined,
        distanceMeters: typeof data.distanceMeters === 'number' ? data.distanceMeters : undefined,
        textSimilarity: typeof data.textSimilarity === 'number' ? data.textSimilarity : undefined,
        combinedScore: Number(data.combinedScore || 0),
        reason: String(data.reason || ''),
        reviewStatus: data.reviewStatus as 'Pending' | 'Confirmed' | 'Dismissed',
        modelName: data.modelName ? String(data.modelName) : undefined,
        reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'duplicate_candidates');
  }
}

export async function reviewDuplicateCandidate(params: {
  id: string;
  sourceComplaintCode: string;
  candidateComplaintCode: string;
  status: 'Confirmed' | 'Dismissed';
  authorityId: string;
  authorityName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'duplicate_candidates', params.id), {
    reviewStatus: params.status,
    reviewedBy: params.authorityId,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'authority_audit_logs', makeSafeDocId('aud')), {
    authorityId: params.authorityId,
    authorityName: params.authorityName,
    action: params.status === 'Confirmed' ? 'DUPLICATE_CONFIRMED' : 'DUPLICATE_DISMISSED',
    targetType: 'duplicate',
    targetId: params.id,
    targetLabel: `${params.sourceComplaintCode} vs ${params.candidateComplaintCode}`,
    remarks: `Marked duplicate candidate as ${params.status}.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `duplicate_candidates/${params.id}`);
  }
}

export async function listAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'authority_audit_logs'), orderBy('createdAt', 'desc'), limit(150)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorityId: String(data.authorityId),
        authorityName: String(data.authorityName),
        action: String(data.action),
        targetType: data.targetType as AuditLogEntry['targetType'],
        targetId: String(data.targetId),
        targetLabel: data.targetLabel ? String(data.targetLabel) : undefined,
        previousStatus: data.previousStatus ? String(data.previousStatus) : undefined,
        newStatus: data.newStatus ? String(data.newStatus) : undefined,
        remarks: data.remarks ? String(data.remarks) : undefined,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'authority_audit_logs');
  }
}

// ---- Optional Demo Sample Data Loader (Admin click only) ----
export async function seedSampleComplaintsForDemo(adminName: string): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as an administrator to load sample records.');

  const batch = writeBatch(db);
  let count = 0;

  for (const seed of SAMPLE_COMPLAINT_SEEDS) {
    const id = `sample_${seed.complaintCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const updId = `upd_${id}_init`;
    const payload: Record<string, unknown> = {
      complaintCode: seed.complaintCode,
      ownerId: uid,
      ownerName: `${adminName} (Sample Record)`,
      title: seed.title,
      category: seed.category,
      description: seed.description,
      severity: seed.severity,
      status: seed.status,
      department: seed.department,
      locationText: seed.locationText,
      ward: seed.ward,
      latitude: seed.latitude,
      longitude: seed.longitude,
      hasImage: Boolean(seed.sampleImageKey),
      isSampleData: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (seed.sampleImageKey) payload.sampleImageKey = seed.sampleImageKey;

    batch.set(doc(db, 'complaints', id), payload);
    batch.set(doc(db, 'complaints', id, 'updates', updId), {
      complaintId: id,
      authorId: uid,
      authorName: adminName,
      authorRole: 'Authority',
      message: 'Loaded as a clearly marked demonstration sample record for CivicAI evaluation.',
      newStatus: seed.status,
      createdAt: serverTimestamp(),
    });
    count += 1;
  }

  try {
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'complaints');
  }
}
