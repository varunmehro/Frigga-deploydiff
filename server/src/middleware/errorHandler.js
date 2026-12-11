import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');
  let message = err.message || 'An unexpected error occurred';

  if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body';
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = 'Invalid identifier format';
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with the same unique key already exists';
  }

  if (statusCode >= 500 && env.NODE_ENV === 'production') {
    message = 'An unexpected internal error occurred';
  }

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
