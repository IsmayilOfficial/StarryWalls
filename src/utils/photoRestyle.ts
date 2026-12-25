import { UploadedPhotoReference } from "../types/wallpaper";

/**
 * Validates, compresses if needed, and encodes an uploaded photo reference
 * for Gemini image-to-image painterly restyling.
 */
export async function processUploadedPhotoFile(
  file: File
): Promise<UploadedPhotoReference> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|avif|gif)$/i.test(file.name)) {
    throw new Error("Please select a valid image file (JPEG, PNG, WebP, or AVIF).");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode image data."));
    image.src = rawDataUrl;
  });

  const originalWidth = img.naturalWidth || 1920;
  const originalHeight = img.naturalHeight || 1080;

  // Generate a compact reference dataUrl for the Gemini API (max 1536px edge)
  const maxRefDim = 1536;
  const refScale = Math.min(1, maxRefDim / Math.max(originalWidth, originalHeight));
  const refW = Math.max(1, Math.round(originalWidth * refScale));
  const refH = Math.max(1, Math.round(originalHeight * refScale));

  const refCanvas = document.createElement("canvas");
  refCanvas.width = refW;
  refCanvas.height = refH;
  const refCtx = refCanvas.getContext("2d");
  if (!refCtx) throw new Error("Could not initialize 2D canvas context.");
  refCtx.imageSmoothingEnabled = true;
  refCtx.imageSmoothingQuality = "high";
  refCtx.drawImage(img, 0, 0, refW, refH);
  const dataUrl = refCanvas.toDataURL("image/jpeg", 0.9);

  // Generate lightweight thumbnail (512px max edge) for Before/After comparison & gallery storage
  const thumbDim = 512;
  const thumbScale = Math.min(1, thumbDim / Math.max(originalWidth, originalHeight));
  const thumbW = Math.max(1, Math.round(originalWidth * thumbScale));
  const thumbH = Math.max(1, Math.round(originalHeight * thumbScale));

  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext("2d");
  let thumbnailDataUrl = dataUrl;
  if (thumbCtx) {
    thumbCtx.imageSmoothingEnabled = true;
    thumbCtx.imageSmoothingQuality = "high";
    thumbCtx.drawImage(img, 0, 0, thumbW, thumbH);
    thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.82);
  }

  return {
    dataUrl,
    thumbnailDataUrl,
    name: file.name,
    sizeBytes: file.size,
    width: originalWidth,
    height: originalHeight,
  };
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
