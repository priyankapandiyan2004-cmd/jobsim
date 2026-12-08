class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Wrap async controllers so thrown errors reach the error handler
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function notFound(req, res) {
  res.status(404).json({ message: 'Route not found' });
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(err.errors).map(e => e.message).join(', ') });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id supplied' });
  if (err.code === 11000) return res.status(409).json({ message: 'Duplicate value: record already exists' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') {
    const message = req.path === '/transcribe'
      ? 'The recording is too large to upload. Keep answers under two minutes and select Retry answer.'
      : 'Request body too large';
    return res.status(413).json({ message });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: err instanceof HttpError ? err.message : status >= 500 ? 'Internal server error' : err.message, ...(err.extra || {}) });
}

module.exports = { HttpError, asyncHandler, notFound, errorHandler };
