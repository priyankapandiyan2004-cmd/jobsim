
require('dotenv').config();
const mongoose = require('mongoose');
const Question = require('../models/Question');
(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const qs = await Question.find({});
  const out = {};
  qs.forEach(q => { out[q.question] = { c: q.correctAnswer, k: q.keywords, t: q.roundType }; });
  require('fs').writeFileSync('/tmp/keys.json', JSON.stringify(out));
  await mongoose.disconnect();
})();
