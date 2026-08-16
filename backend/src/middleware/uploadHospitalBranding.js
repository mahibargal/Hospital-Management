const multer = require('multer');
const path = require('path');
const fs = require('fs');

const HOSPITALS_UPLOAD_ROOT = process.env.HOSPITALS_UPLOAD_DIR
  || path.join(__dirname, '../../uploads/hospitals');

function ensureHospitalDir(hospitalId) {
  const dir = path.join(HOSPITALS_UPLOAD_ROOT, hospitalId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function createHospitalUpload(type) {
  const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
      const dir = ensureHospitalDir(req.user.hospital_id);
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
      const safeExt = allowed.includes(ext) ? ext : '.png';
      cb(null, `${type}${safeExt}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(Object.assign(new Error('Only PNG, JPG, or WEBP images are allowed'), { status: 400 }));
    }
  };

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
  }).single(type === 'logo' ? 'logo' : 'cover');
}

const uploadHospitalLogo = createHospitalUpload('logo');
const uploadHospitalCover = createHospitalUpload('cover');

function createBrandingAssetUpload() {
  const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
      const dir = ensureHospitalDir(req.user.hospital_id);
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
      const safeExt = allowed.includes(ext) ? ext : '.png';
      const assetName = String(req.body.assetName || 'asset').replace(/[^a-z0-9_-]/gi, '') || 'asset';
      cb(null, `${assetName}${safeExt}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(Object.assign(new Error('Only PNG, JPG, or WEBP images are allowed'), { status: 400 }));
  };

  return multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } }).single('image');
}

const uploadBrandingAsset = createBrandingAssetUpload();

module.exports = {
  uploadHospitalLogo,
  uploadHospitalCover,
  uploadBrandingAsset,
  HOSPITALS_UPLOAD_ROOT,
};
