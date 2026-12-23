import type { DownloadResult } from './downloadPdf';

// MP4 ISO Base Media File Format signature: bytes 4..7 must equal "ftyp"
const FTYP_SIGNATURE = [0x66, 0x74, 0x79, 0x70];

function hasMp4Signature(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  for (let i = 0; i < FTYP_SIGNATURE.length; i += 1) {
    if (bytes[4 + i] !== FTYP_SIGNATURE[i]) return false;
  }
  return true;
}

export async function downloadVerifiedVideo(
  url: string,
  filename: string,
  onProgress?: (percent: number | null) => void
): Promise<DownloadResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, error: `Could not download video (${response.status}).` };
    }

    const totalHeader = response.headers.get('content-length');
    const totalBytes = totalHeader ? Number(totalHeader) : 0;
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let receivedBytes = 0;

    const headerBytes = new Uint8Array(12);
    let headerFilled = 0;

    if (response.body) {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
          copy.set(value);
          chunks.push(copy);
          if (headerFilled < 12) {
            const take = Math.min(12 - headerFilled, copy.byteLength);
            headerBytes.set(copy.subarray(0, take), headerFilled);
            headerFilled += take;
          }
          receivedBytes += value.byteLength;
          if (onProgress) {
            if (totalBytes > 0) {
              onProgress(Math.min(100, Math.round((receivedBytes / totalBytes) * 100)));
            } else {
              onProgress(null);
            }
          }
        }
      }
    } else {
      const buffer = await response.arrayBuffer();
      const copy = new Uint8Array(new ArrayBuffer(buffer.byteLength));
      copy.set(new Uint8Array(buffer));
      chunks.push(copy);
      receivedBytes = copy.byteLength;
      headerFilled = Math.min(12, copy.byteLength);
      headerBytes.set(copy.subarray(0, headerFilled), 0);
    }

    if (chunks.length === 0 || receivedBytes < 12 || headerFilled < 12 || !hasMp4Signature(headerBytes)) {
      return {
        ok: false,
        error: 'The downloaded response was not a valid MP4 video file.',
      };
    }

    const blob = new Blob(chunks, { type: 'video/mp4' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Keep the object URL alive long enough for large mobile/browser saves to finish
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 60_000);

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Download was interrupted. Please use the direct video link below.',
    };
  }
}
