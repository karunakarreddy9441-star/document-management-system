const mongoose = require('mongoose');
const Category = require('../models/Category');
const DocumentModel = require('../models/Document');
const { asyncHandler } = require('../middleware/errorHandler');

const cleanName = (v) => String(v || '').replace(/[<>]/g, '').trim();

// GET /api/categories  (with number of documents in each)
exports.list = asyncHandler(async (req, res) => {
  const categories = await Category.find({ user: req.user._id }).sort({ name: 1 }).lean();
  const counts = await DocumentModel.aggregate([
    { $match: { user: req.user._id } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({
    categories: categories.map((c) => ({ _id: c._id, name: c.name, documentCount: map.get(String(c._id)) || 0 })),
  });
});

// POST /api/categories
exports.create = asyncHandler(async (req, res) => {
  const name = cleanName(req.body.name);
  if (name.length < 1 || name.length > 50) return res.status(400).json({ message: 'Category name must be 1 to 50 characters' });
  const category = await Category.create({ user: req.user._id, name });
  res.status(201).json({ category: { _id: category._id, name: category.name, documentCount: 0 } });
});

// PUT /api/categories/:id
exports.update = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
  const name = cleanName(req.body.name);
  if (name.length < 1 || name.length > 50) return res.status(400).json({ message: 'Category name must be 1 to 50 characters' });

  const category = await Category.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { name },
    { new: true, runValidators: true }
  );
  if (!category) return res.status(404).json({ message: 'Category not found' });
  res.json({ category: { _id: category._id, name: category.name } });
});

// DELETE /api/categories/:id  (its documents become "Uncategorized")
exports.remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
  const category = await Category.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!category) return res.status(404).json({ message: 'Category not found' });
  await DocumentModel.updateMany({ user: req.user._id, category: category._id }, { category: null });
  res.json({ message: 'Category deleted' });
});
