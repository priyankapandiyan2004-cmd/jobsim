const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const { ensureProgress } = require('../services/scoringService');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sign = user => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
const publicUser = u => ({ id: u._id, fullName: u.fullName, email: u.email, role: u.role, profile: u.profile, createdAt: u.createdAt });
const str = v => (typeof v === 'string' ? v.trim() : '');

exports.register = asyncHandler(async (req, res) => {
  const fullName = str(req.body.fullName);
  const email = str(req.body.email).toLowerCase();
  const { password, confirmPassword } = req.body;
  if (fullName.length < 2) throw new HttpError(400, 'Full name must be at least 2 characters');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
  if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new HttpError(400, 'Password must be at least 8 characters and contain a letter and a number');
  }
  if (password !== confirmPassword) throw new HttpError(400, 'Passwords do not match');
  if (await User.findOne({ email })) throw new HttpError(409, 'An account with this email already exists');

  // role is NEVER read from the request: public registration always creates a student
  const user = await User.create({ fullName, email, password: await bcrypt.hash(password, 10), role: 'student' });
  await ensureProgress(user._id);
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const password = req.body.password;
  if (!email || typeof password !== 'string' || !password) throw new HttpError(400, 'Email and password are required');
  const user = await User.findOne({ email }).select('+password');
  const ok = user && await bcrypt.compare(password, user.password);
  if (!ok) throw new HttpError(401, 'Incorrect email or password');
  if (user.role === 'student') await ensureProgress(user._id);
  res.json({ token: sign(user), user: publicUser(user) });
});

exports.getProfile = asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const u = req.user;
  if (b.fullName !== undefined) {
    if (str(b.fullName).length < 2) throw new HttpError(400, 'Full name must be at least 2 characters');
    u.fullName = str(b.fullName);
  }
  const p = b.profile || {};
  ['college', 'course', 'preferredRole', 'about'].forEach(k => { if (p[k] !== undefined) u.profile[k] = str(p[k]); });
  if (p.graduationYear !== undefined && p.graduationYear !== '' && p.graduationYear !== null) {
    const y = Number(p.graduationYear);
    if (!Number.isInteger(y) || y < 1990 || y > 2100) throw new HttpError(400, 'Graduation year must be between 1990 and 2100');
    u.profile.graduationYear = y;
  } else if (p.graduationYear === '' || p.graduationYear === null) {
    u.profile.graduationYear = undefined;
  }
  await u.save(); // email, password and role cannot be changed here
  res.json({ user: publicUser(u) });
});
