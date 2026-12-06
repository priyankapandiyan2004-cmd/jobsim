// Creates (or updates the password of) the administrator from ADMIN_EMAIL / ADMIN_PASSWORD in .env
// Run with: npm run seed:admin
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function run() {
  if (process.env.STORAGE_MODE !== 'mongodb') {
    console.log('Memory mode: set ADMIN_EMAIL and ADMIN_PASSWORD in .env before starting the server to create an admin account.');
    return;
  }
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) { console.error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in .env first.'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const hash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ email });
  if (existing) { existing.password = hash; existing.role = 'admin'; await existing.save(); console.log('Existing user promoted/updated as admin:', email); }
  else { await User.create({ fullName: 'Administrator', email, password: hash, role: 'admin' }); console.log('Admin created:', email); }
  await mongoose.disconnect();
}
run().catch(e => { console.error('Admin seeding failed:', e.message); process.exit(1); });
