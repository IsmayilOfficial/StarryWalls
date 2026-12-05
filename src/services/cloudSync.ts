import { User, signInWithPopup, signOut } from "firebase/auth";
import {
  DocumentChange,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from "../firebase";
import {
  DeviceCategory,
  StylePresetId,
  WallpaperItem,
} from "../types/wallpaper";
import { extractDominantPalette, loadCachedImage } from "./imageProcessor";

const COLLECTION_NAME = "publicWallpapers";
const MAX_CLOUD_IMAGE_DATA_URL_LENGTH = 780_000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function buildPublicWallpaperUrl(shareId: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("wall", shareId);
  return url.toString();
}

export async function ensureCloudSignedIn(): Promise<User> {
  if (auth.currentUser && auth.currentUser.emailVerified) {
    return auth.currentUser;
  }
  const result = await signInWithPopup(auth, googleProvider);
  if (!result.user.emailVerified) {
    throw new Error("Please use a verified Google account to cloud-sync wallpapers.");
  }
  return result.user;
}

export async function signOutCloudUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Re-encodes any bundled asset or large data URL into a crisp JPEG/WebP data URL
 * strictly under MAX_CLOUD_IMAGE_DATA_URL_LENGTH so Firestore documents stay < 1MB.
 */
async function prepareCloudImageDataUrl(imageUrl: string): Promise<string> {
  const img = await loadCachedImage(imageUrl);
  const srcW = Math.max(1, img.naturalWidth);
  const srcH = Math.max(1, img.naturalHeight);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context unavailable for cloud sync preparation.");
  }

  const maxEdges = [1440, 1200, 960, 760];
  const qualities = [0.86, 0.78, 0.68, 0.56];

  for (const maxEdge of maxEdges) {
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of qualities) {
      const webpUrl = canvas.toDataURL("image/webp", q);
      if (
        webpUrl.startsWith("data:image/webp;base64,") &&
        webpUrl.length <= MAX_CLOUD_IMAGE_DATA_URL_LENGTH
      ) {
        return webpUrl;
      }
      const jpegUrl = canvas.toDataURL("image/jpeg", q);
      if (
        jpegUrl.startsWith("data:image/jpeg;base64,") &&
        jpegUrl.length <= MAX_CLOUD_IMAGE_DATA_URL_LENGTH
      ) {
        return jpegUrl;
      }
    }
  }

  throw new Error("Wallpaper image exceeds cloud sync size limit even after compression.");
}

function generateShareId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `sw-${ts}-${rand}`;
}

export async function syncWallpaperToCloud(item: WallpaperItem): Promise<{
  shareId: string;
  publicUrl: string;
  syncedAt: string;
  ownerId: string;
}> {
  const user = await ensureCloudSignedIn();
  const safeLocalId = VALID_ID_REGEX.test(item.id)
    ? item.id
    : `wall-${Date.now().toString(36)}`;

  let shareId =
    item.cloudShareId && VALID_ID_REGEX.test(item.cloudShareId)
      ? item.cloudShareId
      : generateShareId();

  const imageDataUrl = await prepareCloudImageDataUrl(item.imageUrl);
  const palette =
    item.palette && item.palette.length > 0
      ? item.palette.slice(0, 5)
      : await extractDominantPalette(item.imageUrl, 5);

  const safeTitle = (item.title.trim() || "Starlit Study").slice(0, 80);
  const safePrompt = (item.prompt.trim() || safeTitle).slice(0, 900);
  const safeEnhanced = (item.enhancedPrompt.trim() || safePrompt).slice(0, 1600);
  const safeDeviceId = (item.deviceId.trim() || "custom").slice(0, 64);
  const safeWidth = Math.min(7680, Math.max(256, Math.round(item.targetWidth || 1920)));
  const safeHeight = Math.min(4320, Math.max(256, Math.round(item.targetHeight || 1080)));

  const docPath = `${COLLECTION_NAME}/${shareId}`;
  const docRef = doc(db, COLLECTION_NAME, shareId);

  let shouldUpdateExisting = false;
  if (item.cloudShareId) {
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        if (existingSnap.data().ownerId === user.uid) {
          shouldUpdateExisting = true;
        } else {
          shareId = generateShareId();
        }
      }
    } catch {
      // If lookup fails, create under a fresh shareId
      shareId = generateShareId();
    }
  }

  const targetRef = doc(db, COLLECTION_NAME, shareId);
  const targetPath = `${COLLECTION_NAME}/${shareId}`;

  try {
    if (shouldUpdateExisting) {
      await updateDoc(targetRef, {
        title: safeTitle,
        prompt: safePrompt,
        enhancedPrompt: safeEnhanced,
        stylePreset: item.stylePreset,
        deviceCategory: item.deviceCategory,
        deviceId: safeDeviceId,
        targetWidth: safeWidth,
        targetHeight: safeHeight,
        imageDataUrl,
        palette,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(targetRef, {
        ownerId: user.uid,
        localWallpaperId: safeLocalId,
        title: safeTitle,
        prompt: safePrompt,
        enhancedPrompt: safeEnhanced,
        stylePreset: item.stylePreset,
        deviceCategory: item.deviceCategory,
        deviceId: safeDeviceId,
        targetWidth: safeWidth,
        targetHeight: safeHeight,
        imageDataUrl,
        palette,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      shouldUpdateExisting ? OperationType.UPDATE : OperationType.CREATE,
      shouldUpdateExisting ? docPath : targetPath
    );
  }

  return {
    shareId,
    publicUrl: buildPublicWallpaperUrl(shareId),
    syncedAt: new Date().toISOString(),
    ownerId: user.uid,
  };
}

export async function fetchPublicWallpaperByShareId(
  shareId: string
): Promise<WallpaperItem | null> {
  if (!VALID_ID_REGEX.test(shareId)) {
    return null;
  }
  const path = `${COLLECTION_NAME}/${shareId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION_NAME, shareId));
    if (!snap.exists()) return null;
    const data = snap.data();

    const createdAt =
      data.createdAt && typeof data.createdAt.toDate === "function"
        ? data.createdAt.toDate().toISOString()
        : new Date().toISOString();

    return {
      id: typeof data.localWallpaperId === "string" ? data.localWallpaperId : shareId,
      title: String(data.title ?? "Shared StarryWalls"),
      prompt: String(data.prompt ?? ""),
      enhancedPrompt: String(data.enhancedPrompt ?? data.prompt ?? ""),
      stylePreset: data.stylePreset as StylePresetId,
      deviceId: String(data.deviceId ?? "win-1440p"),
      deviceCategory: (data.deviceCategory ?? "windows") as DeviceCategory,
      targetWidth: Number(data.targetWidth ?? 2560),
      targetHeight: Number(data.targetHeight ?? 1440),
      imageUrl: String(data.imageDataUrl ?? ""),
      createdAt,
      favorite: false,
      palette: Array.isArray(data.palette) ? data.palette.map(String) : undefined,
      cloudShareId: shareId,
      cloudUrl: buildPublicWallpaperUrl(shareId),
      cloudSyncedAt: createdAt,
      cloudOwnerId: typeof data.ownerId === "string" ? data.ownerId : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function unsyncWallpaperFromCloud(shareId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(shareId)) return;
  const path = `${COLLECTION_NAME}/${shareId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, shareId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserSyncedShareMap(
  uid: string
): Promise<Map<string, { shareId: string; publicUrl: string }>> {
  const path = COLLECTION_NAME;
  try {
    const q = query(collection(db, COLLECTION_NAME), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    const map = new Map<string, { shareId: string; publicUrl: string }>();
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.localWallpaperId === "string") {
        map.set(data.localWallpaperId, {
          shareId: docSnap.id,
          publicUrl: buildPublicWallpaperUrl(docSnap.id),
        });
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CloudSyncedWallpaperRecord {
  shareId: string;
  localWallpaperId: string;
  ownerId: string;
  title: string;
  prompt: string;
  enhancedPrompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  deviceId: string;
  targetWidth: number;
  targetHeight: number;
  imageDataUrl: string;
  palette: string[];
  createdAt: string;
  updatedAt: string;
  publicUrl: string;
}

export interface CloudSnapshotEvent {
  records: CloudSyncedWallpaperRecord[];
  changes: Array<{
    type: DocumentChange["type"];
    shareId: string;
    record: CloudSyncedWallpaperRecord;
  }>;
  fromCache: boolean;
  hasPendingWrites: boolean;
}

function mapSnapshotDoc(
  shareId: string,
  data: Record<string, unknown>
): CloudSyncedWallpaperRecord {
  const createdAtObj = data.createdAt as { toDate?: () => Date } | undefined;
  const updatedAtObj = data.updatedAt as { toDate?: () => Date } | undefined;

  const createdAt =
    createdAtObj && typeof createdAtObj.toDate === "function"
      ? createdAtObj.toDate().toISOString()
      : new Date().toISOString();
  const updatedAt =
    updatedAtObj && typeof updatedAtObj.toDate === "function"
      ? updatedAtObj.toDate().toISOString()
      : createdAt;

  return {
    shareId,
    localWallpaperId:
      typeof data.localWallpaperId === "string" && VALID_ID_REGEX.test(data.localWallpaperId)
        ? data.localWallpaperId
        : shareId,
    ownerId: typeof data.ownerId === "string" ? data.ownerId : "",
    title: String(data.title ?? "Starlit Study"),
    prompt: String(data.prompt ?? ""),
    enhancedPrompt: String(data.enhancedPrompt ?? data.prompt ?? ""),
    stylePreset: (data.stylePreset as StylePresetId) ?? "Van Gogh Swirls",
    deviceCategory: (data.deviceCategory as DeviceCategory) ?? "windows",
    deviceId: String(data.deviceId ?? "win-1440p"),
    targetWidth: Number(data.targetWidth ?? 2560),
    targetHeight: Number(data.targetHeight ?? 1440),
    imageDataUrl: String(data.imageDataUrl ?? ""),
    palette: Array.isArray(data.palette) ? data.palette.map(String) : [],
    createdAt,
    updatedAt,
    publicUrl: buildPublicWallpaperUrl(shareId),
  };
}

export function subscribeToUserCloudWallpapers(
  uid: string,
  onUpdate: (event: CloudSnapshotEvent) => void
): () => void {
  const q = query(collection(db, COLLECTION_NAME), where("ownerId", "==", uid));
  return onSnapshot(
    q,
    (snap) => {
      const records: CloudSyncedWallpaperRecord[] = snap.docs.map((docSnap) =>
        mapSnapshotDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      const changes = snap.docChanges().map((change) => ({
        type: change.type,
        shareId: change.doc.id,
        record: mapSnapshotDoc(change.doc.id, change.doc.data() as Record<string, unknown>),
      }));
      onUpdate({
        records,
        changes,
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }
  );
}

export async function fetchUserCloudWallpapers(
  uid: string
): Promise<CloudSyncedWallpaperRecord[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) =>
      mapSnapshotDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function updateCloudWallpaperTitle(
  shareId: string,
  title: string
): Promise<void> {
  if (!VALID_ID_REGEX.test(shareId)) return;
  const safeTitle = (title.trim() || "Starlit Study").slice(0, 80);
  const path = `${COLLECTION_NAME}/${shareId}`;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, shareId), {
      title: safeTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

