# DocuVault - Document Management System (Node.js)

A web-based Document Management System where users register, log in, upload documents, organize them into categories, search/filter, preview, download, rename and delete them. Each user can only see their own documents.

**Stack:** HTML, CSS, JavaScript, Bootstrap 5 | Node.js + Express | MongoDB (Mongoose) | Multer | JWT + bcrypt | local file storage

---

## 1. Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Node.js | 18 or newer | `node -v` |
| MongoDB Community Server | 6 or newer, running locally | `mongod --version` |

Internet is needed once in the browser for the Bootstrap CDN (CSS, icons, JS).

## 2. Installation

```bash
cd document-management-system
npm install
```

## 3. Configuration

The `.env` file is already provided. Edit it if needed:

```
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/document_management_system
JWT_SECRET=change_this_to_a_long_random_secret_before_your_demo_123456
JWT_EXPIRES_IN=1d
MAX_FILE_SIZE_MB=10
```

Generate a strong secret with:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

If you change `MAX_FILE_SIZE_MB`, also change `MAX_MB` at the top of `public/js/app.js` and the hint text in `views/app.html`.

## 4. Run

1. Start MongoDB (Windows: it usually runs as a service; otherwise run `mongod`).
2. Start the app:
   ```bash
   npm start          # normal
   npm run dev        # auto-restart on changes (nodemon)
   ```
3. Open **http://localhost:3000** and click "Create an account".

The database and collections are created automatically on first use.

## 5. Project structure

```
document-management-system/
├── config/
│   ├── db.js              MongoDB connection
│   └── multer.js          Upload rules (allowed types, size limit, random file names)
├── controllers/
│   ├── authController.js        register, login, me
│   ├── documentController.js    upload, list/search/filter, update, rename, delete, download, preview
│   ├── categoryController.js    category CRUD
│   └── dashboardController.js   statistics
├── middleware/
│   ├── auth.js            JWT check
│   ├── upload.js          Multer wrapper + file signature (magic byte) check
│   └── errorHandler.js    asyncHandler + central error handler
├── models/                User.js, Document.js, Category.js
├── routes/                authRoutes, documentRoutes, categoryRoutes, dashboardRoutes
├── uploads/               Stored files (random names, never served directly)
├── public/
│   ├── css/style.css
│   ├── js/api.js          fetch/XHR helper (adds JWT, upload progress)
│   ├── js/auth.js         login & register pages
│   ├── js/app.js          dashboard, documents, categories, upload, preview
│   └── images/logo.svg
├── views/                 login.html, register.html, app.html
├── .env  server.js  package.json  README.md
```

## 6. How each module works

1. **server.js** - loads `.env`, sets security headers (helmet + CSP), serves `/public`, mounts the API routes, serves the three pages, connects to MongoDB, then listens.
2. **Auth** - `register` validates input, hashes the password with bcrypt (12 rounds), saves the user, creates the 5 default categories and returns a JWT. `login` compares the hash and returns a JWT. The browser keeps the token in `localStorage` and sends it as `Authorization: Bearer <token>`. `middleware/auth.js` verifies it on every protected route.
3. **Upload** - Multer saves the file under a random name in `uploads/`. Then three checks run: extension + MIME type, size limit, and the file's first bytes (so a renamed `.exe` is rejected). Valid files get a record in the `documents` collection.
4. **Document management** - every query includes `user: req.user._id`, so one user can never open, download or delete another user's file. Downloads and previews go through the API (not static files), using a path that is forced to stay inside `uploads/`.
5. **Categories** - create, rename, delete. Deleting a category keeps its documents and marks them "Uncategorized".
6. **Search/filter** - one endpoint `GET /api/documents` accepts `q` (file name or category name), `category`, `type`, `from`, `to`, `sort`.
7. **Dashboard** - MongoDB aggregation returns totals, storage used, category count, file-type stats and the 5 latest uploads.
8. **Frontend** - one dashboard page with a sidebar; the Dashboard, My Documents and Categories sections switch without reloading. Bootstrap modals are used for upload, edit, categories, preview and delete confirmation.

## 7. API reference

All routes except register/login need the `Authorization: Bearer <token>` header.

| Method | Route | Purpose |
|--------|-------|---------|
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Log in |
| GET | /api/auth/me | Current user |
| POST | /api/documents | Upload (multipart: `category`, `description`, `file`) |
| GET | /api/documents | List with `q, category, type, from, to, sort` |
| GET | /api/documents/:id | One document |
| PUT | /api/documents/:id | Update name, description, category |
| PATCH | /api/documents/:id/rename | Rename (`{ "name": "..." }`) |
| DELETE | /api/documents/:id | Delete record and file |
| GET | /api/documents/:id/download | Download |
| GET | /api/documents/:id/preview | Preview (PDF, JPG, PNG, TXT) |
| GET/POST | /api/categories | List / create |
| PUT/DELETE | /api/categories/:id | Edit / delete |
| GET | /api/dashboard | Statistics |

## 8. Security features

- Passwords hashed with bcrypt (the `bcryptjs` package is used because it installs on every OS without a C++ compiler; the API is identical to `bcrypt`)
- JWT authentication, secrets in `.env`, `.env` ignored by git
- Per-user ownership check on every document and category query
- Allowed-type whitelist, size limit, MIME check and magic-byte check
- Random stored file names + `path.basename` + path prefix check (no directory traversal)
- `storagePath` and `storedName` are never returned by the API
- Input validation and trimming, regex escaping in search, query values forced to strings (NoSQL injection protection)
- Helmet security headers with a Content Security Policy; HTML escaping on the frontend (XSS)
- Login/register rate limiting
- Uploads folder is not exposed as a static folder

## 9. Demo script (about 5 minutes)

1. Register a new user, show you land on the dashboard.
2. Upload a PDF, a JPG and a DOCX (show the progress bar). Try a `.exe` renamed to `.pdf` to show rejection.
3. Open My Documents: preview the PDF and the image, download one, rename one, change its category.
4. Search by name, search by a category name, filter by type and date, switch Newest/Oldest.
5. Categories: create, edit, delete one, show documents become Uncategorized.
6. Dashboard: show totals, storage, type statistics.
7. Log out, register a second user, show the first user's files are not visible.
8. Resize the window to show the mobile layout.

## 10. Troubleshooting

| Problem | Fix |
|---------|-----|
| `MongoDB connection failed` | Start MongoDB; check `MONGO_URI`. Use `127.0.0.1`, not `localhost`, on Node 18+. |
| `Missing JWT_SECRET` | `.env` must be in the project root (next to `server.js`). |
| Port already in use | Change `PORT` in `.env`. |
| Page has no styling/icons | The browser is offline (Bootstrap CDN). |
| Upload rejected | Check type, size under 10 MB, and that the file is a genuine document. |

## 11. Ideas to extend

Pagination, folders, document sharing links, version history, admin role, cloud storage (S3), Word/Excel preview.
