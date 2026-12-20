import type { CleaningArea, CleaningJob, CleaningPhoto } from '../types/cleaning';
import { sourceToBlob } from '../utils/canvasAnnotations';

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

interface DriveFileResponse {
  id: string;
  name: string;
  webViewLink?: string;
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<DriveFileResponse> {
  const safeName = escapeDriveQueryValue(folderName);
  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false${parentClause}`;

  const searchUrl = `${DRIVE_FILES_URL}?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,webViewLink)&pageSize=1`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Google Drive folder lookup failed (${searchRes.status}): ${errText}`);
  }

  const searchData = (await searchRes.json()) as { files?: DriveFileResponse[] };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0];
  }

  const createRes = await fetch(`${DRIVE_FILES_URL}?fields=id,name,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Google Drive folder creation failed (${createRes.status}): ${errText}`);
  }

  return (await createRes.json()) as DriveFileResponse;
}

export async function ensureRootDriveFolder(
  accessToken: string
): Promise<{ folderId: string; folderUrl: string }> {
  const rootFolder = await findOrCreateFolder(accessToken, 'ClearSweep Field Reports');
  const folderUrl =
    rootFolder.webViewLink || `https://drive.google.com/drive/folders/${rootFolder.id}`;
  return {
    folderId: rootFolder.id,
    folderUrl,
  };
}

export async function ensureJobDriveFolder(
  accessToken: string,
  job: CleaningJob,
  rootFolderId?: string
): Promise<{ folderId: string; folderUrl: string }> {
  const parentRootId = rootFolderId
    ? rootFolderId
    : (await ensureRootDriveFolder(accessToken)).folderId;
  const jobFolderName = `${job.serviceDate} - ${job.clientName}`;
  const jobFolder = await findOrCreateFolder(accessToken, jobFolderName, parentRootId);
  const folderUrl =
    jobFolder.webViewLink || `https://drive.google.com/drive/folders/${jobFolder.id}`;

  return {
    folderId: jobFolder.id,
    folderUrl,
  };
}

export async function uploadPhotoToDrive(
  accessToken: string,
  params: {
    photo: CleaningPhoto;
    area?: CleaningArea;
    jobFolderId: string;
    shareWithLink: boolean;
  }
): Promise<{ fileId: string; webViewLink: string }> {
  const { photo, area, jobFolderId, shareWithLink } = params;
  const areaPrefix = area ? `${area.name.replace(/[^a-zA-Z0-9-_ ]/g, '').trim()} - ` : '';
  const targetName = photo.fileName.startsWith(areaPrefix)
    ? photo.fileName
    : `${areaPrefix}${photo.fileName}`;

  const areaFolder = area
    ? await findOrCreateFolder(accessToken, area.name, jobFolderId)
    : null;
  const parentFolderId = areaFolder ? areaFolder.id : jobFolderId;

  const imageSource = photo.annotatedSrc || photo.originalSrc;
  const blob = await sourceToBlob(imageSource);

  const metadata = {
    name: targetName,
    parents: [parentFolderId],
    description: [
      area ? `Area: ${area.name}` : '',
      `Status: ${photo.status}`,
      photo.note ? `Notes: ${photo.note}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
  };

  const boundary = `clearsweep_drive_${Date.now().toString(36)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${blob.type || 'image/jpeg'}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metadataPart, blob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploadRes = await fetch(
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Drive upload failed (${uploadRes.status}): ${errText}`);
  }

  const uploaded = (await uploadRes.json()) as DriveFileResponse;

  if (shareWithLink) {
    await fetch(`${DRIVE_FILES_URL}/${uploaded.id}/permissions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }).catch(() => {
      // Non-fatal if organization restricts anyone-with-link sharing
    });
  }

  const webViewLink =
    uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

  return {
    fileId: uploaded.id,
    webViewLink,
  };
}
