// Uploaded pictures (Workshop monsters, avatars): stored as files in server/data/uploads.
// The browser sends the picture itself as the request body (PUT, Content-Type: image/...).

import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MAX_IMAGE_BYTES = 1024 * 1024; // 1 MB

/** The whole request body as bytes (pictures are binary, so not as text). */
export function readRaw(req, limit = MAX_IMAGE_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooBig = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (tooBig) {
        // the rest is read and thrown away, so the client still gets our 413 answer;
        // a really huge upload is cut off
        if (size > limit * 16) req.destroy();
        return;
      }
      if (size > limit) {
        tooBig = true;
        chunks.length = 0;
        reject(Object.assign(new Error(`The file is larger than ${Math.round(limit / 1024)} KB.`), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * What the file really is, by its first bytes ("magic numbers"), not by its name or Content-Type,
 * which the sender can fake. Only PNG, JPEG and WebP are accepted.
 */
export function imageType(bytes) {
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createUploads(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return {
    dir,
    /** Saves the picture under a random name; returns the file name. */
    save(prefix, bytes, ext) {
      const name = `${prefix}-${randomBytes(8).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(dir, name), bytes);
      return name;
    },
    remove(name) {
      if (name && /^[a-z0-9-]+\.(png|jpg|webp)$/.test(name)) fs.rmSync(path.join(dir, name), { force: true });
    },
  };
}

export const FILE_NAME_RE = /^[a-z0-9-]+\.(png|jpg|webp)$/;
