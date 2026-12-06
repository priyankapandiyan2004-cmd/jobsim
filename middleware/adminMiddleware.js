const { HttpError } = require('./errorHandler');

// Must run after `protect`. Role comes from the database, never from the client.
function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return next(new HttpError(403, 'Administrator access required'));
  next();
}
module.exports = { adminOnly };
