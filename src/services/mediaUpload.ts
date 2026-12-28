export interface MediaStorageStatus {
  configured: boolean;
  mode: 'r2' | 'local_fallback';
  source: 'env' | 'settings' | 'none';
  accountId: string;
  bucketName: string;
  publicBaseUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
  hasAccessKey: boolean;
  hasSecretKey: boolean;
  maxUploadBytes: number;
}

export interface UploadedPhotoResult {
  url: string;
  key?: string;
  storage: 'r2' | 'local';
}

export async function fetchMediaStatus(): Promise<MediaStorageStatus | null> {
  try {
    const res = await fetch('/api/media/status');
    if (!res.ok) return null;
    return (await res.json()) as MediaStorageStatus;
  } catch {
    return null;
  }
}

export async function saveR2Settings(payload: {
  accountId: string;
  bucketName: string;
  publicBaseUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
}): Promise<MediaStorageStatus> {
  const res = await fetch('/api/media/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('Could not save Cloudflare R2 configuration.');
  }
  return (await res.json()) as MediaStorageStatus;
}

export async function testR2Settings(): Promise<{ ok: boolean; error?: string; bucketName?: string }> {
  const res = await fetch('/api/media/test', { method: 'POST' });
  return (await res.json()) as { ok: boolean; error?: string; bucketName?: string };
}

export async function compressImageFile(
  file: File,
  { maxWidth = 1280, quality = 0.8 } = {}
): Promise<{ blob: Blob; dataUrl: string; contentType: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = bitmapUrl;
    });
    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, w, h);

    // Prefer WebP when supported for optimal Cloudflare R2 bandwidth
    const preferType = 'image/webp';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else {
            canvas.toBlob(
              (fb) => (fb ? resolve(fb) : reject(new Error('Compression failed.'))),
              'image/jpeg',
              quality
            );
          }
        },
        preferType,
        quality
      );
    });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
      reader.readAsDataURL(blob);
    });

    return { blob, dataUrl, contentType: blob.type || 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadPropertyPhoto(
  file: File,
  propertyId: string,
  role: 'cover' | 'gallery',
  onProgress?: (pct: number) => void
): Promise<UploadedPhotoResult> {
  onProgress?.(15);
  const compressed = await compressImageFile(file);
  onProgress?.(45);

  const status = await fetchMediaStatus();
  if (status?.configured) {
    try {
      const presignRes = await fetch('/api/media/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          role,
          contentType: compressed.contentType,
          sizeBytes: compressed.blob.size,
        }),
      });
      if (!presignRes.ok) {
        const errBody = (await presignRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Presign failed');
      }
      const { uploadUrl, publicUrl, key } = (await presignRes.json()) as {
        uploadUrl: string;
        publicUrl: string;
        key: string;
      };
      onProgress?.(70);

      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': compressed.contentType },
        body: compressed.blob,
      });
      if (!putRes.ok) {
        throw new Error(`R2 upload failed (HTTP ${putRes.status})`);
      }
      onProgress?.(100);
      return { url: publicUrl, key, storage: 'r2' };
    } catch {
      // Graceful fallback so users are never blocked if CORS/keys aren't ready
    }
  }

  onProgress?.(100);
  return { url: compressed.dataUrl, storage: 'local' };
}

export async function uploadPropertyDocument(
  file: File,
  propertyId: string,
  role: 'brochure' | 'floorplan',
  onProgress?: (pct: number) => void
): Promise<UploadedPhotoResult> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const status = await fetchMediaStatus();

  if (isPdf) {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('PDF exceeds 10 MB limit.');
    }
    onProgress?.(25);
    if (status?.configured) {
      const presignRes = await fetch('/api/media/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          role,
          contentType: 'application/pdf',
          sizeBytes: file.size,
        }),
      });
      if (!presignRes.ok) {
        const errBody = (await presignRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Presign failed for PDF');
      }
      const { uploadUrl, publicUrl, key } = (await presignRes.json()) as {
        uploadUrl: string;
        publicUrl: string;
        key: string;
      };
      onProgress?.(65);
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
      });
      if (!putRes.ok) throw new Error(`R2 upload failed (HTTP ${putRes.status})`);
      onProgress?.(100);
      return { url: publicUrl, key, storage: 'r2' };
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new Error(
        'PDF is over 2 MB. Configure Cloudflare R2 in Settings → Data & Admin or paste an external URL.'
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });
    onProgress?.(100);
    return { url: dataUrl, storage: 'local' };
  }

  // Image brochure / floor plan -> reuse compression + R2/fallback pipeline
  onProgress?.(15);
  const compressed = await compressImageFile(file);
  onProgress?.(45);
  if (status?.configured) {
    try {
      const presignRes = await fetch('/api/media/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          role,
          contentType: compressed.contentType,
          sizeBytes: compressed.blob.size,
        }),
      });
      if (presignRes.ok) {
        const { uploadUrl, publicUrl, key } = (await presignRes.json()) as {
          uploadUrl: string;
          publicUrl: string;
          key: string;
        };
        onProgress?.(75);
        const putRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': compressed.contentType },
          body: compressed.blob,
        });
        if (putRes.ok) {
          onProgress?.(100);
          return { url: publicUrl, key, storage: 'r2' };
        }
      }
    } catch {
      // fall through to local fallback
    }
  }
  onProgress?.(100);
  return { url: compressed.dataUrl, storage: 'local' };
}

export async function deletePropertyPhotoIfR2(url: string): Promise<void> {
  if (!url || url.startsWith('data:')) return;
  try {
    await fetch('/api/media/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyOrUrl: url }),
    });
  } catch {
    // non-fatal
  }
}
