const fs = require('fs');
const multer = require('multer');
const { upload, MAX_MB } = require('../config/multer');

async function removeFile(p) {
  try { await fs.promises.unlink(p); } catch (e) { /* ignore */ }
}

// Checks the first bytes of the file ("magic numbers") so a renamed .exe cannot pass as a .pdf
async function hasValidSignature(filePath, ext) {
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const { bytesRead } = await fh.read(buf, 0, 4096, 0);
    const head = buf.subarray(0, bytesRead);
    const startsWith = (hex) => head.length >= hex.length / 2 && head.subarray(0, hex.length / 2).toString('hex') === hex;

    switch (ext) {
      case 'pdf': return startsWith('25504446');
      case 'png': return startsWith('89504e47');
      case 'jpg': case 'jpeg': return startsWith('ffd8ff');
      case 'docx': case 'xlsx': return startsWith('504b0304');
      case 'doc': return startsWith('d0cf11e0a1b11ae1');
      case 'txt': return !head.includes(0); // text files contain no NUL bytes
      default: return false;
    }
  } finally {
    await fh.close();
  }
}

module.exports = function uploadSingle(req, res, next) {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      const message = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum size is ${MAX_MB} MB`
        : err.message;
      return res.status(400).json({ message });
    }
    if (!req.file) return res.status(400).json({ message: 'Please choose a file to upload' });

    try {
      const ext = req.file.filename.split('.').pop();
      if (!(await hasValidSignature(req.file.path, ext))) {
        await removeFile(req.file.path);
        return res.status(400).json({ message: 'File content does not match its type. Upload rejected' });
      }
      next();
    } catch (e) {
      await removeFile(req.file.path);
      next(e);
    }
  });
};
