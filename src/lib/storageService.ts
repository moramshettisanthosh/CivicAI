import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { initializeApp, getApps, getApp } from 'firebase/app';
import firebaseConfig from '../../firebase-applet-config.json';

export interface UploadedEvidenceResult {
  backend: 'firebase_storage' | 'firestore_compressed';
  url?: string;
  storagePath?: string;
  warning?: string;
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const storage = getStorage(app);

/**
 * Attempts to upload a validated image to Firebase Storage first.
 * If Storage bucket rules/service are not yet enabled in Firebase Console,
 * callers can fall back transparently to compressed /complaintMedia storage.
 */
export async function tryUploadToFirebaseStorage(params: {
  file: Blob;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ownerId: string;
  complaintId: string;
  fileName: string;
}): Promise<UploadedEvidenceResult> {
  const safeName = params.fileName.replace(/[^\w.\-]/g, '_').slice(0, 80) || 'photo.jpg';
  const storagePath = `complaints/${params.ownerId}/${params.complaintId}/${Date.now()}_${safeName}`;
  try {
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, params.file, { contentType: params.mimeType });
    const url = await getDownloadURL(fileRef);
    return {
      backend: 'firebase_storage',
      url,
      storagePath,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      backend: 'firestore_compressed',
      warning: `Firebase Storage upload unavailable (${msg.includes('storage/') ? msg : 'bucket not configured'}). Using compressed Firestore media attachment instead.`,
    };
  }
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, base64] = dataUrl.split(',');
  const mimeMatch = meta.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
