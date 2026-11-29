const mongoose = require('mongoose');

// _id acts as the Document ID
const documentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: { type: String, required: true, trim: true, maxlength: 200 },
    storedName: { type: String, required: true },   // random name on disk
    fileType: { type: String, required: true },     // pdf, docx, jpg ...
    mimeType: { type: String },
    fileSize: { type: Number, required: true },     // bytes
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    uploadDate: { type: Date, default: Date.now },
    storagePath: { type: String, required: true },  // relative path, never sent to the browser
  },
  { timestamps: true }
);

documentSchema.index({ user: 1, uploadDate: -1 });

module.exports = mongoose.model('Document', documentSchema);
