const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  const model = require('../config/memoryStore').createMemoryModel('PlatformSettings');
  model.get = async function () {
    let settings = await this.findOne({ key: 'global' });
    if (!settings) settings = await this.create({ key: 'global' });
    return settings;
  };
  module.exports = model;
  return;
}

const settingsSchema = new mongoose.Schema({
  key: { type: String, default: 'global', unique: true },
  passingPercentage: { type: Number, default: 60, min: 1, max: 100 },
  assessmentSettings: {
    aptitudeMinutes: { type: Number, default: 20, min: 1, max: 180 },
    aptitudeQuestionCount: { type: Number, default: 20, min: 5, max: 100 },
    codingProblemCount: { type: Number, default: 5, min: 1, max: 10 }
  }
});

settingsSchema.statics.get = async function () {
  let s = await this.findOne({ key: 'global' });
  if (!s) s = await this.create({ key: 'global' });
  return s;
};

module.exports = mongoose.model('PlatformSettings', settingsSchema);
