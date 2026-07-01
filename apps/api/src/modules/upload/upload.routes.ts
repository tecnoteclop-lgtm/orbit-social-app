import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';
import { enqueueMediaProcessing } from '../../jobs/media.js';

export const uploadRouter = Router();

const uploadDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const uploader = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => cb(null, allowed.has(file.mimetype)),
});

uploadRouter.post('/media', requireAuth, uploader.array('media', 4), async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files?.length) throw new HttpError(400, 'Yüklenecek medya bulunamadı.');
    const created = await Promise.all(files.map(file => prisma.media.create({
      data: {
        url: `/uploads/${file.filename}`,
        type: file.mimetype.startsWith('video/') ? 'video' : 'image',
      },
    })));
    await Promise.all(created.map(item => enqueueMediaProcessing({ mediaId: item.id, url: item.url, type: item.type }).catch(() => undefined)));
    res.status(201).json({ media: created.map(item => ({ id: item.id, url: item.url, type: item.type, alt: item.alt })) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
