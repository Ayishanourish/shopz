// Image upload widget for the admin product form. Three-step flow:
//
//   1. User picks a file (or drops one).
//   2. We POST /admin/uploads/presign with the content-type → get uploadUrl + publicUrl.
//   3. We PUT the file to uploadUrl (S3/MinIO direct, no proxy through API).
//   4. We POST /admin/product-images to register the image.
//
// Errors are caught at each step and surfaced inline. The UI shows a small
// spinner while uploading; on success it refetches the product so the new
// image appears in the gallery.
import { useState } from 'react';

import { adminApi, uploadFile } from '../lib/admin';

interface Props {
  productId: string;
  onUploaded: () => void; // parent refetches the product
}

const ALLOWED = new Set<'image/jpeg' | 'image/png' | 'image/webp'>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function ImageUpload({ productId, onUploaded }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    if (!ALLOWED.has(file.type as 'image/jpeg' | 'image/png' | 'image/webp')) {
      setError('Only JPEG, PNG, or WebP allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Max 5 MB.');
      return;
    }
    setBusy(true);
    try {
      const presign = await adminApi.presignUpload({
        contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        filename: file.name,
      });
      await uploadFile(presign.uploadUrl, file);
      await adminApi.registerImage({
        productId,
        url: presign.publicUrl,
        altText: '',
        position: 0,
      });
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="block text-sm font-medium text-gray-700">Add image</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
          className="mt-1 block w-full text-sm"
        />
      </label>
      {busy && <p className="text-sm text-gray-500">Uploading…</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
