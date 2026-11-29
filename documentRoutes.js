const router = require('express').Router();
const auth = require('../middleware/auth');
const uploadSingle = require('../middleware/upload');
const d = require('../controllers/documentController');

router.use(auth); // every document route requires login

router.post('/', uploadSingle, d.upload);
router.get('/', d.list);
router.get('/:id', d.getOne);
router.put('/:id', d.update);
router.patch('/:id/rename', d.rename);
router.delete('/:id', d.remove);
router.get('/:id/download', d.download);
router.get('/:id/preview', d.preview);

module.exports = router;
