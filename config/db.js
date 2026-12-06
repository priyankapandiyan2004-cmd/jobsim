const mongoose = require('mongoose');

async function connectDB() {
  if (process.env.STORAGE_MODE !== 'mongodb') {
    const Question = require('../models/Question');
    const CodingProblem = require('../models/CodingProblem');
    const PlatformSettings = require('../models/PlatformSettings');
    const { aptitude, technical, hr, problems } = require('../seed/seedQuestions');
    const questions = [...aptitude, ...technical, ...hr];
    for (const question of questions) {
      await Question.findOneAndUpdate(
        { roundType: question.roundType, question: question.question },
        question,
        { upsert: true, new: true }
      );
    }
    for (const problem of problems) {
      await CodingProblem.findOneAndUpdate({ slug: problem.slug }, problem, { upsert: true, new: true });
    }
    await PlatformSettings.get();

    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || '';
    if (adminEmail && adminEmail !== 'your_admin_email' && adminPassword.length >= 8 && adminPassword !== 'your_secure_admin_password') {
      const bcrypt = require('bcryptjs');
      const User = require('../models/User');
      const existing = await User.findOne({ email: adminEmail }).select('+password');
      const values = { role: 'admin', password: await bcrypt.hash(adminPassword, 10) };
      if (existing) {
        Object.assign(existing, values);
        await existing.save();
      } else {
        await User.create({ fullName: 'Administrator', email: adminEmail, ...values });
      }
    }
    console.log('In-memory data store ready (data resets when the server restarts)');
    return;
  }

  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('MONGO_URI is missing. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log('MongoDB connected');
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    console.error('Check MONGO_URI, your Atlas user/password, and Network Access (IP allow-list).');
    process.exit(1);
  }
}
module.exports = connectDB;
