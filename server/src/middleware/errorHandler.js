import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');

  const message =
    statusCode >= 500 && env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred'
      : err.message || 'An unexpected error occurred';

  const errorPayload = {
    code,
    message,
  };

  if (err.details && env.NODE_ENV !== 'production') {
    errorPayload.details = err.details;
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    console.error(`[${code}]`, err);
  }

  res.status(statusCode).json({
    success: false,
    error: errorPayload,
  });
}
