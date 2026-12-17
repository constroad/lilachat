import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { FORM_PHOTO_MAX_BYTES, tooHeavyText } from '@lilachat/shared';

const formFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: FORM_PHOTO_MAX_BYTES },
  // The type is known before the bytes: a file cut by its weight never reaches the route.
  fileFilter: (req, file, accept) => {
    (req as Request).res!.locals.formFileMime = file.mimetype;
    accept(null, true);
  },
}).single('file');

/** The photo or the PDF of a form. Over 10 MB it says so: a phone does not always know the size of what it picks. */
export function receiveFormFile(req: Request, res: Response, next: NextFunction): void {
  formFile(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ message: tooHeavyText(String(res.locals.formFileMime)) });
    next(error);
  });
}
