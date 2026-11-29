const DocumentModel = require('../models/Document');
const Category = require('../models/Category');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/dashboard
exports.stats = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [totals, typeStats, totalCategories, recent] = await Promise.all([
    DocumentModel.aggregate([
      { $match: { user: userId } },
      { $group: { _id: null, totalDocuments: { $sum: 1 }, totalSize: { $sum: '$fileSize' } } },
    ]),
    DocumentModel.aggregate([
      { $match: { user: userId } },
      { $group: { _id: '$fileType', count: { $sum: 1 }, size: { $sum: '$fileSize' } } },
      { $sort: { count: -1 } },
    ]),
    Category.countDocuments({ user: userId }),
    DocumentModel.find({ user: userId })
      .sort({ uploadDate: -1 })
      .limit(5)
      .select('-storagePath -storedName -user')
      .populate('category', 'name'),
  ]);

  res.json({
    totalDocuments: totals[0] ? totals[0].totalDocuments : 0,
    totalSize: totals[0] ? totals[0].totalSize : 0,
    totalCategories,
    fileTypes: typeStats.map((t) => ({ type: t._id, count: t.count, size: t.size })),
    recentDocuments: recent,
  });
});
