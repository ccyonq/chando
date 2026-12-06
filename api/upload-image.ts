import crypto from 'node:crypto';

type UploadKind = 'avatar' | 'proof' | 'hall_of_fame';
type AllowedMimeType = 'image/webp' | 'image/jpeg' | 'image/png';

interface UploadPayload {
  kind?: unknown;
  commandId?: unknown;
  mimeType?: unknown;
  dataBase64?: unknown;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email_verified?: boolean;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0490679108';
const MAX_UPLOAD_BYTES = 1024 * 1024; // 1 MB strict server cap
const MAX_BASE64_LENGTH = 1_500_000;

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAtMs > now) {
    return cachedCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public signing certificates.');
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 3600;

  cachedCerts = {
    certs,
    expiresAtMs: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<{ uid: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: FirebaseJwtPayload;

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as FirebaseJwtPayload;
  } catch {
    throw new Error('Malformed authentication token.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    // Refresh certs once in case Google rotated keys
    cachedCerts = null;
    const refreshed = await getGooglePublicCerts();
    certPem = refreshed[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, base64UrlDecode(signatureB64));
  if (!signatureValid) {
    throw new Error('Invalid authentication token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at timestamp.');
  }
  if (typeof payload.sub !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)) {
    throw new Error('Invalid user identifier in token.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Please verify your email address before uploading photos.');
  }

  return { uid: payload.sub };
}

function isValidImageMagicBytes(buffer: Buffer, mimeType: AllowedMimeType): boolean {
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function hmacSha256(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: crypto.BinaryLike): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeR2ObjectKey(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function putObjectToR2(params: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  key: string;
  contentType: AllowedMimeType;
  body: Buffer;
}): Promise<void> {
  const { accountId, accessKeyId, secretAccessKey, bucketName, key, contentType, body } = params;

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const encodedKey = encodeR2ObjectKey(key);
  const canonicalUri = `/${encodeURIComponent(bucketName)}/${encodedKey}`;
  const endpointUrl = `https://${host}${canonicalUri}`;

  const now = new Date();
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const amzDate = iso.slice(0, 15) + 'Z';
  const dateStamp = iso.slice(0, 8);

  const payloadHash = sha256Hex(body);
  const cacheControl = 'public, max-age=31536000, immutable';

  const canonicalHeaders =
    `cache-control:${cacheControl}\n` +
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;

  const signedHeaders = 'cache-control;content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const uploadRes = await fetch(endpointUrl, {
    method: 'PUT',
    headers: {
      'Cache-Control': cacheControl,
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(body),
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`R2 upload failed (${uploadRes.status}): ${errText.slice(0, 200)}`);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
    const bucketName = process.env.R2_BUCKET_NAME?.trim() || '';
    const publicBaseUrl = (process.env.R2_PUBLIC_URL?.trim() || '').replace(/\/+$/, '');
    const firebaseProjectId =
      process.env.FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_PROJECT_ID;

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicBaseUrl) {
      return jsonResponse(
        {
          error:
            'Cloudflare R2 is not configured yet. Add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_PUBLIC_URL to environment variables.',
        },
        503
      );
    }

    if (!publicBaseUrl.startsWith('https://')) {
      return jsonResponse({ error: 'R2_PUBLIC_URL must start with https://' }, 500);
    }

    const authHeader = request.headers.get('authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch) {
      return jsonResponse({ error: 'Missing Authorization Bearer token.' }, 401);
    }

    let uid: string;
    try {
      const verified = await verifyFirebaseIdToken(bearerMatch[1].trim(), firebaseProjectId);
      uid = verified.uid;
    } catch (authErr) {
      return jsonResponse(
        { error: authErr instanceof Error ? authErr.message : 'Unauthorized.' },
        401
      );
    }

    let payload: UploadPayload;
    try {
      payload = (await request.json()) as UploadPayload;
    } catch {
      return jsonResponse({ error: 'Invalid JSON upload payload.' }, 400);
    }

    const kind = payload.kind;
    if (kind !== 'avatar' && kind !== 'proof' && kind !== 'hall_of_fame') {
      return jsonResponse({ error: 'Invalid upload kind.' }, 400);
    }

    let cleanCommandId = '';
    if (kind === 'proof') {
      if (
        typeof payload.commandId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.commandId)
      ) {
        return jsonResponse({ error: 'Invalid commandId for proof upload.' }, 400);
      }
      cleanCommandId = payload.commandId;
    }

    const mimeType = payload.mimeType;
    if (mimeType !== 'image/webp' && mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
      return jsonResponse({ error: 'Only WebP, JPEG, and PNG images are allowed.' }, 400);
    }

    if (typeof payload.dataBase64 !== 'string' || payload.dataBase64.length === 0) {
      return jsonResponse({ error: 'Missing image data.' }, 400);
    }
    if (payload.dataBase64.length > MAX_BASE64_LENGTH) {
      return jsonResponse({ error: 'Image payload exceeds maximum upload size.' }, 413);
    }

    const rawBase64 = payload.dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: 'Image size must be between 1 byte and 1 MB.' }, 413);
    }

    if (!isValidImageMagicBytes(buffer, mimeType)) {
      return jsonResponse({ error: 'File contents do not match declared image type.' }, 400);
    }

    const ext = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/png' ? 'png' : 'jpg';
    const rand = crypto.randomBytes(4).toString('hex');
    const ts = Date.now();

    const objectKey =
      kind === 'avatar'
        ? `avatars/${uid}/avatar_${ts}_${rand}.${ext}`
        : kind === 'hall_of_fame'
        ? `hall_of_fame/${uid}/hof_${ts}_${rand}.${ext}`
        : `proofs/${uid}/${cleanCommandId}/proof_${ts}_${rand}.${ext}`;

    await putObjectToR2({
      accountId,
      accessKeyId,
      secretAccessKey,
      bucketName,
      key: objectKey,
      contentType: mimeType,
      body: buffer,
    });

    const url = `${publicBaseUrl}/${objectKey}`;
    if (url.length > 500) {
      return jsonResponse({ error: 'Generated image URL exceeds maximum length.' }, 500);
    }

    return jsonResponse({ url, key: objectKey }, 200);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected upload error.' },
      500
    );
  }
}

export async function GET(): Promise<Response> {
  return jsonResponse({ error: 'Method Not Allowed' }, 405);
}
