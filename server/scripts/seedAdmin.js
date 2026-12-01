// Creates (or promotes) the admin account from ADMIN_EMAIL / ADMIN_PASSWORD in .env:  npm run seed:admin
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');

(async () => {
  const { ADMIN_NAME = 'Admin', ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in .env first.');
  await connectDB();
  const email = ADMIN_EMAIL.toLowerCase();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const user = await User.findOneAndUpdate({ email }, { $set: { role: 'admin', emailVerified: true, passwordHash, passwordChangedAt: new Date() }, $setOnInsert: { name: ADMIN_NAME, email } }, { upsert: true, new: true });
  console.log(`Admin ready: ${user.email}`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
