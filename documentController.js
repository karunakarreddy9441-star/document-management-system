const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const DocumentModel = require('../models/Document');
const Category = require('../models/Category');
const { UPLOAD_DIR, ALLOWED, MIME_BY_TYPE } = require('../config/multer');
const { asyncHandler } = require('../middleware/errorHandler');

const PREVIEWABLE = ['pdf', 'jpg', 'png', 'txt'];
const HIDDEN_FIELDS = '-storagePath -storedName -user'; // server paths are never sent to the browser

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cleanFilename = (s) => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim().slice(0, 150);
const removeFile = async (p) => { try { await fs.promises.unlink(p); } catch (e) { /* ignore */ } };

// Builds a safe absolute path inside /uploads (blocks directory traversal)
function safePath(doc) {
  const full = path.resolve(UPLOAD_DIR, path.basename(doc.storedName));
  if (!full.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) throw new Error('Unsafe file path');
  return full;
}

// Finds a document that belongs to the logged-in user (prevents access to other users' files)
async function findOwned(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({ message: 'Invalid ID' }); return null; }
  const doc = await DocumentModel.findOne({ _id: req.params.id, user: req.user._id });
  if (!doc) { res.status(404).json({ message: 'Document not found' }); return null; }
  return doc;
}

async function validCategory(userId, id) {
  if (!id || id === 'none') return { ok: true, value: null };
  if (!mongoose.isValidObjectId(id)) return { ok: false };
  const cat = await Category.findOne({ _id: id, user: userId });
  return cat ? { ok: true, value: cat._id } : { ok: false };
}

// POST /api/documents   (multipart: file, category, description)
exports.upload = asyncHandler(async (req, res) => {
  const file = req.file;
  try {
    const cat = await validCategory(req.user._id, String(req.body.category || ''));
    if (!cat.ok) { await removeFile(file.path); return res.status(400).json({ message: 'Invalid category' }); }

    let ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (ext === 'jpeg') ext = 'jpg';

    const doc = await DocumentModel.create({
      user: req.user._id,
      originalName: cleanFilename(file.originalname) || `document.${ext}`,
      storedName: file.filename,
      fileType: ext,
      mimeType: MIME_BY_TYPE[ext],
      fileSize: file.size,
      category: cat.value,
      description: String(req.body.description || '').replace(/[<>]/g, '').slice(0, 500),
      storagePath: `uploads/${file.filename}`,
    });

    const populated = await DocumentModel.findById(doc._id).select(HIDDEN_FIELDS).populate('category', 'name');
    res.status(201).json({ message: 'Document uploaded', document: populated });
  } catch (err) {
    await removeFile(file.path); // do not leave orphan files if saving failed
    throw err;
  }
});

// GET /api/documents?q=&category=&type=&from=&to=&sort=newest|oldest
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const type = typeof req.query.type === 'string' ? req.query.type.toLowerCase() : '';
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';

  const filter = { user: req.user._id };

  if (q) {
    // Search by filename OR by category name
    const rx = new RegExp(escapeRegex(q), 'i');
    const matchingCats = await Category.find({ user: req.user._id, name: rx }).select('_id');
    filter.$or = [{ originalName: rx }, { category: { $in: matchingCats.map((c) => c._id) } }];
  }

  if (category === 'none') filter.category = null;
  else if (category && mongoose.isValidObjectId(category)) filter.category = category;

  if (type && ALLOWED[type]) filter.fileType = type === 'jpeg' ? 'jpg' : type;

  if (from || to) {
    filter.uploadDate = {};
    const f = new Date(from);
    const t = new Date(to);
    if (from && !isNaN(f)) filter.uploadDate.$gte = f;
    if (to && !isNaN(t)) filter.uploadDate.$lte = new Date(t.getTime() + 24 * 60 * 60 * 1000 - 1);
    if (!Object.keys(filter.uploadDate).length) delete filter.uploadDate;
  }

  const sort = req.query.sort === 'oldest' ? { uploadDate: 1 } : { uploadDate: -1 };

  const documents = await DocumentModel.find(filter).select(HIDDEN_FIELDS).populate('category', 'name').sort(sort);
  res.json({ count: documents.length, documents });
});

// GET /api/documents/:id
exports.getOne = asyncHandler(async (req, res) => {
  const doc = await findOwned(req, res);
  if (!doc) return;
  const full = await DocumentModel.findById(doc._id).select(HIDDEN_FIELDS).populate('category', 'name');
  res.json({ document: full });
});

// PUT /api/documents/:id   (update name, description, category)
exports.update = asyncHandler(async (req, res) => {
  const doc = await findOwned(req, res);
  if (!doc) return;

  if (req.body.originalName !== undefined) {
    let name = cleanFilename(req.body.originalName);
    if (!name) return res.status(400).json({ message: 'Document name cannot be empty' });
    if (path.extname(name).toLowerCase().replace('.', '').replace('jpeg', 'jpg') !== doc.fileType) {
      name = `${name}.${doc.fileType}`; // keep the real extension
    }
    doc.originalName = name;
  }
  if (req.body.description !== undefined) {
    doc.description = String(req.body.description).replace(/[<>]/g, '').slice(0, 500);
  }
  if (req.body.category !== undefined) {
    const cat = await validCategory(req.user._id, String(req.body.category || ''));
    if (!cat.ok) return res.status(400).json({ message: 'Invalid category' });
    doc.category = cat.value;
  }

  await doc.save();
  const updated = await DocumentModel.findById(doc._id).select(HIDDEN_FIELDS).populate('category', 'name');
  res.json({ message: 'Document updated', document: updated });
});

// PATCH /api/documents/:id/rename   { name }
exports.rename = asyncHandler(async (req, res, next) => {
  req.body = { originalName: String(req.body.name || '') };
  return exports.update(req, res, next);
});

// DELETE /api/documents/:id
exports.remove = asyncHandler(async (req, res) => {
  const doc = await findOwned(req, res);
  if (!doc) return;
  await removeFile(safePath(doc));
  await doc.deleteOne();
  res.json({ message: 'Document deleted' });
});

// GET /api/documents/:id/download
exports.download = asyncHandler(async (req, res) => {
  const doc = await findOwned(req, res);
  if (!doc) return;
  const file = safePath(doc);
  if (!fs.existsSync(file)) return res.status(404).json({ message: 'File is missing on the server' });
  res.download(file, doc.originalName);
});

// GET /api/documents/:id/preview  (pdf, jpg, png, txt only)
exports.preview = asyncHandler(async (req, res) => {
  const doc = await findOwned(req, res);
  if (!doc) return;
  if (!PREVIEWABLE.includes(doc.fileType)) return res.status(400).json({ message: 'Preview is not available for this file type' });
  const file = safePath(doc);
  if (!fs.existsSync(file)) return res.status(404).json({ message: 'File is missing on the server' });

  res.setHeader('Content-Type', MIME_BY_TYPE[doc.fileType]);
  res.setHeader('Content-Disposition', 'inline');
  res.sendFile(file);
});
