import multer from 'multer';
import { ZodError } from 'zod';

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error);

  let status = error.status >= 400 && error.status < 500 ? error.status : 500;
  let message = status === 500 ? 'Internal server error.' : error.message;
  if (error instanceof ZodError) {
    status = 400;
    message = error.issues[0]?.message ?? 'Invalid request.';
  } else if (error instanceof multer.MulterError) {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = status === 413 ? 'Each image must be 5 MB or smaller.' : 'Invalid image upload.';
  }

  if (status === 500) console.error(error);

  response.status(status).json({
    success: false,
    data: null,
    message,
  });
}
