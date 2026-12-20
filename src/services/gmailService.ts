import {
  base64UrlEncodeUtf8,
  buildMimeEmail,
  type CompiledSummaryEmail,
  type EmbeddedEmailImage,
} from '../utils/reportUtils';
import { sourceToCompressedBase64Jpeg } from '../utils/canvasAnnotations';

const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export async function sendSummaryEmailViaGmail(
  accessToken: string,
  compiledEmail: CompiledSummaryEmail,
  logoSrc?: string | null
): Promise<{ id: string; threadId?: string }> {
  const embeddedImages: EmbeddedEmailImage[] = [];

  if (compiledEmail.logoCid && logoSrc && logoSrc.trim()) {
    try {
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(logoSrc.trim());
      if (match) {
        const mimeType = match[1];
        const ext = mimeType.includes('png')
          ? 'png'
          : mimeType.includes('webp')
            ? 'webp'
            : 'jpg';
        embeddedImages.push({
          cid: compiledEmail.logoCid,
          fileName: `logo.${ext}`,
          contentType: mimeType,
          base64Data: match[2],
        });
      } else {
        const compressed = await sourceToCompressedBase64Jpeg(logoSrc, 400, 0.85);
        embeddedImages.push({
          cid: compiledEmail.logoCid,
          fileName: 'logo.jpg',
          contentType: compressed.contentType,
          base64Data: compressed.base64Data,
        });
      }
    } catch {
      // Skip unreadable logo rather than blocking the summary email
    }
  }

  for (const ref of compiledEmail.embeddedImageRefs) {
    const src = ref.photo.annotatedSrc || ref.photo.originalSrc;
    if (!src) continue;
    try {
      const compressed = await sourceToCompressedBase64Jpeg(src, 960, 0.78);
      embeddedImages.push({
        cid: ref.cid,
        fileName: ref.photo.fileName,
        contentType: compressed.contentType,
        base64Data: compressed.base64Data,
      });
    } catch {
      // Skip unreadable image rather than blocking the entire summary email
    }
  }

  const mime = buildMimeEmail(compiledEmail, embeddedImages);
  const raw = base64UrlEncodeUtf8(mime);

  const response = await fetch(GMAIL_SEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gmail send failed (${response.status}): ${errorText}`);
  }

  return (await response.json()) as { id: string; threadId?: string };
}
