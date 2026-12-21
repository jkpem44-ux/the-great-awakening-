export interface DownloadResult {
  ok: boolean;
  error?: string;
}

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

function hasPdfSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_SIGNATURE.length) return false;
  for (let i = 0; i < PDF_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PDF_SIGNATURE[i]) return false;
  }
  return true;
}

export async function downloadVerifiedPdf(
  url: string,
  filename: string
): Promise<DownloadResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, error: `Could not download PDF (${response.status}).` };
    }

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (!hasPdfSignature(bytes)) {
      return {
        ok: false,
        error: 'The downloaded response was not a valid PDF file.',
      };
    }

    const blob = new Blob([bytes], { type: 'application/pdf' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 5000);

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Download was interrupted. Please use the direct PDF link below.',
    };
  }
}
