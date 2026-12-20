# Instagram Render Backend

Persistent backend for uploading and publishing Instagram Reels & Posts directly from a Netlify frontend (`https://teal-dieffenbachia-2e75ef.netlify.app`).

## Features
- **Persistent PostgreSQL Storage**: Connected Instagram User IDs and Access Tokens never disappear on server restart or across mobile devices.
- **Direct File Upload via Cloudinary**: Upload local video or image files directly; the backend uploads them to Cloudinary to get a public HTTPS URL automatically.
- **Instagram Graph API Publishing**: Automatically creates media containers, polls processing status for Reels, and publishes.

## Setup on Render
1. Create a **PostgreSQL** database on Render and copy its **Internal Database URL**.
2. Create a free **Cloudinary** account and copy your `Cloud Name`, `API Key`, and `API Secret`.
3. Push this folder to GitHub and create a new **Web Service** on Render.
4. Set **Build Command**: `npm install`
5. Set **Start Command**: `npm start`
6. Add Environment Variables from `.env.example`:
   - `DATABASE_URL`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `API_KEY` (optional, recommended)
   - `ALLOWED_ORIGIN` (`https://teal-dieffenbachia-2e75ef.netlify.app` — pre-set in code as default too)

## API Endpoints
- `POST /api/instagram/account` — Save/update `{ label, ig_user_id, access_token }`
- `GET /api/instagram/accounts` — List saved accounts
- `DELETE /api/instagram/account/:ig_user_id` — Delete an account
- `POST /api/reels/publish` — `multipart/form-data` with `file` (video/image), `caption`, and optional `ig_user_id`
- `GET /api/posts` — View publish history
