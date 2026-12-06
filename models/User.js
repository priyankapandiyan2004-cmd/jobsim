const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin'], default: 'student' },
  profile: {
    college: { type: String, trim: true, maxlength: 120, default: '' },
    course: { type: String, trim: true, maxlength: 80, default: '' },
    graduationYear: { type: Number, min: 1990, max: 2100 },
    preferredRole: { type: String, trim: true, maxlength: 80, default: '' },
    about: { type: String, trim: true, maxlength: 500, default: '' }
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
