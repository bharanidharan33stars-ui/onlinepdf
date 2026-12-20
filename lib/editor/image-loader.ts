import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES, MAX_IMAGE_SIZE_MB } from "@/lib/config";

/** Longest side (px) that inserted images / signatures are downscaled to. Keeps exports small. */
const MAX_INSERTED_IMAGE_SIDE = 2400;
const MAX_SIGNATURE_SIDE = 1200;

export interface LoadedImage {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  name: string;
  width: number;
  height: number;
}

function isAcceptedImage(file: File): boolean {
  const name = file.name.toLowerCase();
  if ((ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) return true;
  return /\.(png|jpe?g)$/.test(name);
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function decodeImage(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("The image could not be decoded."));
    img.src = src;
  });
}

/**
 * Reads a PNG/JPEG file chosen by the user and returns a data URL plus its natural size.
 * Large images are downscaled (JPEG quality 0.92 / PNG) so they stay light in memory and export.
 * Transparent PNGs keep their alpha channel (used for signatures).
 */
export async function loadImageFile(
  file: File,
  options: { maxSide?: number; maxSizeBytes?: number; allowGifWebp?: boolean } = {},
): Promise<LoadedImage> {
  const maxSide = options.maxSide ?? MAX_INSERTED_IMAGE_SIDE;
  const maxSize = options.maxSizeBytes ?? MAX_IMAGE_SIZE_BYTES;
  const name = file.name || "image";
  if (!isAcceptedImage(file)) {
    if (options.allowGifWebp && /^image\/(gif|webp|bmp)$/.test(file.type)) {
      // Allowed for signature uploads: convert to PNG below.
    } else {
      throw new Error("Unsupported image type. Choose a PNG or JPEG file.");
    }
  }
  if (file.size === 0) throw new Error("This image file is empty.");
  if (file.size > maxSize) {
    throw new Error(`This image is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). The maximum is ${(maxSize / 1024 / 1024).toFixed(0)} MB.`);
  }

  const rawType = file.type || (/\.png$/i.test(name) ? "image/png" : "image/jpeg");
  const rawDataUrl = bytesToDataUrl(new Uint8Array(await file.arrayBuffer()), rawType);
  let natural: { width: number; height: number };
  try {
    natural = await decodeImage(rawDataUrl);
  } catch {
    throw new Error("The image could not be read. It may be corrupted or in an unsupported format.");
  }
  if (natural.width < 1 || natural.height < 1) throw new Error("The image has invalid dimensions.");

  const needsResize = Math.max(natural.width, natural.height) > maxSide;
  const needsFormatFix = !/^image\/(png|jpeg)$/.test(rawType);
  if (!needsResize && !needsFormatFix) {
    return {
      src: rawDataUrl,
      naturalWidth: natural.width,
      naturalHeight: natural.height,
      name,
      width: natural.width,
      height: natural.height,
    };
  }

  // Downscale / normalize via canvas.
  const targetScale = Math.min(1, maxSide / Math.max(natural.width, natural.height));
  const width = Math.max(1, Math.round(natural.width * targetScale));
  const height = Math.max(1, Math.round(natural.height * targetScale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  const img = new Image();
  img.src = rawDataUrl;
  try {
    await img.decode();
  } catch {
    throw new Error("The image could not be decoded.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  const hasAlpha = rawType === "image/png" || rawType === "image/gif" || rawType === "image/webp";
  const src = hasAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.92);
  canvas.width = 0;
  canvas.height = 0;
  return {
    src,
    naturalWidth: natural.width,
    naturalHeight: natural.height,
    name,
    width,
    height,
  };
}

export { MAX_IMAGE_SIZE_MB, MAX_SIGNATURE_SIDE };
