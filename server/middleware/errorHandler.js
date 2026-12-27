import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const payload = {
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message:
        env.nodeEnv === 'production' && statusCode === 500
          ? 'Internal server error'
          : err.message || 'Internal server error',
    },
  };

  if (env.nodeEnv !== 'production' && statusCode === 500) {
    console.error(err);
  }

  res.status(statusCode).json(payload);
}
