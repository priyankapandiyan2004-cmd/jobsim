const crypto = require('crypto');

const collections = new Map();
const references = {
  Result: { userId: 'User' },
  CodingSubmission: { problemId: 'CodingProblem' }
};

function clone(value) {
  if (value instanceof Date) return new Date(value);
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    const copy = {};
    for (const [key, item] of Object.entries(value)) copy[key] = clone(item);
    return copy;
  }
  return value;
}

function valueAt(object, path) {
  return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object);
}

function comparable(value) {
  return value instanceof Date ? value.getTime() : String(value);
}

function matches(document, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = key.split('.').reduce((value, part) => value == null ? undefined : value[part], document);
    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      return Object.entries(expected).every(([operator, operand]) => {
        if (operator === '$in') {
          const candidates = Array.isArray(actual) ? actual : [actual];
          return candidates.some(value => operand.some(item => comparable(value) === comparable(item)));
        }
        if (operator === '$gte') return actual != null && comparable(actual) >= comparable(operand);
        if (operator === '$ne') return comparable(actual) !== comparable(operand);
        return false;
      });
    }
    if (Array.isArray(actual)) return actual.some(value => comparable(value) === comparable(expected));
    return comparable(actual) === comparable(expected);
  });
}

function assignPath(target, path, value) {
  const parts = path.split('.');
  let current = target;
  for (const part of parts.slice(0, -1)) current = current[part] || (current[part] = {});
  current[parts[parts.length - 1]] = clone(value);
}

function applyProjection(document, projection, modelName) {
  const fields = projection.trim().split(/\s+/).filter(Boolean);
  if (!fields.length) return document;
  const excluded = fields.filter(field => field.startsWith('-')).map(field => field.slice(1));
  const included = fields.filter(field => !field.startsWith('+') && !field.startsWith('-'));
  const includePassword = fields.includes('+password');

  if (included.length) {
    const result = { _id: document._id };
    for (const field of included) {
      const value = valueAt(document, field);
      if (value !== undefined) assignPath(result, field, value);
    }
    if (document.__v !== undefined && !excluded.includes('__v')) result.__v = document.__v;
    document = result;
  }
  for (const field of excluded) {
    const parts = field.split('.');
    let current = document;
    for (const part of parts.slice(0, -1)) current = current && current[part];
    if (current) delete current[parts[parts.length - 1]];
  }
  if (modelName === 'User' && !includePassword) delete document.password;
  return document;
}

class MemoryDocument {
  constructor(model, values = {}) {
    Object.defineProperty(this, '_model', { value: model });
    Object.assign(this, clone(values));
  }

  async save() {
    if (!this._id) this._id = crypto.randomBytes(12).toString('hex');
    const values = {};
    for (const [key, value] of Object.entries(this)) values[key] = clone(value);
    this._model._store.set(String(this._id), values);
    return this;
  }
}

class MemoryQuery {
  constructor(model, operation, filter = {}, options = {}) {
    this.model = model;
    this.operation = operation;
    this.filter = filter;
    this.options = options;
    this.sortSpec = null;
    this.maxResults = null;
    this.projection = '';
    this.populateSpec = null;
    this.asPlainObject = false;
  }

  sort(spec) { this.sortSpec = spec; return this; }
  limit(count) { this.maxResults = count; return this; }
  select(projection) { this.projection = projection; return this; }
  populate(path, projection) { this.populateSpec = { path, projection }; return this; }
  lean() { this.asPlainObject = true; return this; }

  async exec() {
    let found = [...this.model._store.values()].filter(item => matches(item, this.filter));
    if (this.sortSpec) {
      const entries = Object.entries(this.sortSpec);
      found.sort((a, b) => {
        for (const [path, direction] of entries) {
          const left = valueAt(a, path), right = valueAt(b, path);
          if (left == null && right == null) continue;
          if (left == null) return -1 * direction;
          if (right == null) return direction;
          const comparison = left instanceof Date || right instanceof Date
            ? new Date(left).getTime() - new Date(right).getTime()
            : typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
          if (comparison) return comparison * direction;
        }
        return 0;
      });
    }
    if (this.maxResults != null) found = found.slice(0, this.maxResults);
    if (this.operation === 'findOne') found = found.slice(0, 1);
    const docs = [];
    for (const item of found) {
      let copy = clone(item);
      if (this.populateSpec) {
        const targetName = (references[this.model.modelName] || {})[this.populateSpec.path];
        if (targetName) {
          const targetModel = require(`../models/${targetName}`);
          const referenced = targetModel._store.get(String(copy[this.populateSpec.path]));
          copy[this.populateSpec.path] = referenced
            ? applyProjection(clone(referenced), this.populateSpec.projection || '', targetName)
            : null;
        }
      }
      copy = applyProjection(copy, this.projection, this.model.modelName);
      docs.push(this.asPlainObject ? copy : new MemoryDocument(this.model, copy));
    }
    return this.operation === 'findOne' ? docs[0] || null : docs;
  }

  then(resolve, reject) { return this.exec().then(resolve, reject); }
  catch(reject) { return this.exec().catch(reject); }
}

function defaults(modelName, values) {
  const now = new Date();
  const data = clone(values);
  if (modelName === 'User') {
    data.role = data.role || 'student';
    data.profile = { college: '', course: '', preferredRole: '', about: '', ...data.profile };
    data.createdAt = data.createdAt || now;
  } else if (modelName === 'RoundProgress') {
    Object.assign(data, { status: 'unlocked', attempts: 0, bestScore: 0, latestScore: 0, isQualified: false, history: [], savedAnswers: {}, ...data });
    data.updatedAt = data.updatedAt || now;
  } else if (modelName === 'PlatformSettings') {
    Object.assign(data, { key: 'global', passingPercentage: 70, assessmentSettings: { aptitudeMinutes: 20, aptitudeQuestionCount: 20, codingProblemCount: 5 }, ...data });
  } else if (modelName === 'Question') {
    Object.assign(data, { options: [], explanation: '', keywords: [], difficulty: 'easy', active: true, ...data });
  } else if (modelName === 'CodingProblem') {
    Object.assign(data, { inputDescription: '', outputDescription: '', supportedLanguages: ['java', 'javascript', 'python'], sampleInput: '', sampleOutput: '', difficulty: 'easy', active: true, ...data });
  } else if (modelName === 'Result') {
    data.kind = data.kind || 'round';
    data.mode = data.mode || 'complete';
    data.completedAt = data.completedAt || now;
  } else if (modelName === 'CodingSubmission' || modelName === 'InterviewAnswer') {
    data.mode = data.mode || 'complete';
    data.createdAt = data.createdAt || now;
  } else if (modelName === 'PracticeAttempt') {
    Object.assign(data, { mode: 'practice', activeQuestionIds: [], savedAnswers: {}, startedAt: now, ...data });
  }
  return data;
}

function createMemoryModel(modelName) {
  const store = collections.get(modelName) || new Map();
  collections.set(modelName, store);
  const model = {
    modelName,
    _store: store,
    find(filter) { return new MemoryQuery(this, 'find', filter); },
    findOne(filter) { return new MemoryQuery(this, 'findOne', filter); },
    findById(id) { return new MemoryQuery(this, 'findOne', { _id: id }); },
    async create(values) {
      const document = new MemoryDocument(this, defaults(modelName, values));
      await document.save();
      return document;
    },
    async insertMany(items) {
      return Promise.all(items.map(item => this.create(item)));
    },
    async countDocuments(filter) {
      return [...store.values()].filter(item => matches(item, filter)).length;
    },
    async exists(filter) {
      return [...store.values()].some(item => matches(item, filter)) ? { _id: 'exists' } : null;
    },
    async updateOne(filter, update) {
      const current = [...store.values()].find(item => matches(item, filter));
      if (!current) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(current, clone(update.$set || update));
      store.set(String(current._id), current);
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async findOneAndUpdate(filter, update, options = {}) {
      let current = [...store.values()].find(item => matches(item, filter));
      if (!current && options.upsert) {
        current = defaults(modelName, Object.fromEntries(Object.entries(filter).filter(([, value]) => typeof value !== 'object')));
        current._id = crypto.randomBytes(12).toString('hex');
      }
      if (!current) return null;
      Object.assign(current, clone(update.$set || update));
      store.set(String(current._id), current);
      return new MemoryDocument(this, current);
    },
    async findByIdAndUpdate(id, update) {
      return this.findOneAndUpdate({ _id: id }, update);
    },
    async findByIdAndDelete(id) {
      const current = store.get(String(id));
      if (!current) return null;
      store.delete(String(id));
      return new MemoryDocument(this, current);
    }
  };
  return model;
}

function reset() {
  for (const store of collections.values()) store.clear();
}

module.exports = { createMemoryModel, reset };
