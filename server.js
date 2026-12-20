require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const os = require('os');
const { pool, initDB } = require('./db');
const { uploadMediaToCloud } = require('./storage');
const { publishToInstagram } = require('./instagram');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: process.env.ALLOWED_ORIGIN || 'https://teal-dieffenbachia-2e75ef.netlify.app' }));
app.use(express.json());

// Multer config for temporary file uploads
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

// Optional API key middleware
function requireApiKey(req, res, next) {
  const configuredKey = process.env.API_KEY;
  if (!configuredKey) return next();
  const providedKey = req.headers['x-api-key'];
  if (providedKey !== configuredKey) {
    return res.status(401).json({ error: 'Unauthorized: Invalid API Key' });
  }
  next();
}

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Instagram Render Backend is running.' });
});

// 1. Save or update an Instagram account (persistent in Postgres)
app.post('/api/instagram/account', requireApiKey, async (req, res) => {
  try {
    const { label, ig_user_id, access_token } = req.body;
    if (!ig_user_id || !access_token) {
      return res.status(400).json({ error: 'ig_user_id and access_token are required.' });
    }

    const query = `
      INSERT INTO instagram_accounts (label, ig_user_id, access_token, updated_at)
      VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
      ON CONFLICT (ig_user_id)
      DO UPDATE SET
        label = COALESCE(EXCLUDED.label, instagram_accounts.label),
        access_token = EXCLUDED.access_token,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, label, ig_user_id, updated_at;
    `;
    const result = await pool.query(query, [label || 'Default Account', ig_user_id, access_token]);
    res.json({ success: true, account: result.rows[0] });
  } catch (err) {
    console.error('Error saving account:', err);
    res.status(500).json({ error: err.message });
  }
});

// 2. List connected Instagram accounts (without exposing raw tokens)
app.get('/api/instagram/accounts', requireApiKey, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, label, ig_user_id, created_at, updated_at FROM instagram_accounts ORDER BY updated_at DESC'
    );
    res.json({ accounts: result.rows });
  } catch (err) {
    console.error('Error fetching accounts:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3. Delete a saved Instagram account
app.delete('/api/instagram/account/:ig_user_id', requireApiKey, async (req, res) => {
  try {
    const { ig_user_id } = req.params;
    await pool.query('DELETE FROM instagram_accounts WHERE ig_user_id = $1', [ig_user_id]);
    res.json({ success: true, message: 'Account deleted.' });
  } catch (err) {
    console.error('Error deleting account:', err);
    res.status(500).json({ error: err.message });
  }
});

// 4. Publish a Reel (video file) or Post (image file) directly from upload
app.post('/api/reels/publish', requireApiKey, upload.single('file'), async (req, res) => {
  try {
    const { ig_user_id, caption } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'Media file (video or image) is required under field name "file".' });
    }

    // Find account in PostgreSQL
    let account;
    if (ig_user_id) {
      const result = await pool.query('SELECT * FROM instagram_accounts WHERE ig_user_id = $1', [ig_user_id]);
      account = result.rows[0];
    } else {
      const result = await pool.query('SELECT * FROM instagram_accounts ORDER BY updated_at DESC LIMIT 1');
      account = result.rows[0];
    }

    if (!account) {
      return res.status(404).json({ error: 'No connected Instagram account found. Please save one first.' });
    }

    const isVideo = file.mimetype.startsWith('video/');
    const mediaType = isVideo ? 'REELS' : 'IMAGE';

    // Step 1: Upload local file to Cloudinary to get a public HTTPS URL
    const cloudResult = await uploadMediaToCloud(file.path, isVideo ? 'video' : 'image');

    // Step 2: Publish to Instagram Graph API
    const igResult = await publishToInstagram({
      igUserId: account.ig_user_id,
      accessToken: account.access_token,
      mediaType,
      mediaUrl: cloudResult.url,
      caption: caption || ''
    });

    // Step 3: Log published post in PostgreSQL
    await pool.query(
      `INSERT INTO published_posts (ig_user_id, media_type, caption, media_url, ig_media_id, status)
       VALUES ($1, $2, $3, $4, $5, 'PUBLISHED')`,
      [account.ig_user_id, mediaType, caption || '', cloudResult.url, igResult.publishedMediaId]
    );

    res.json({
      success: true,
      media_type: mediaType,
      public_url: cloudResult.url,
      ig_media_id: igResult.publishedMediaId
    });
  } catch (err) {
    console.error('Publish error:', err.response?.data || err.message);
    res.status(500).json({
      error: 'Failed to publish to Instagram',
      details: err.response?.data || err.message
    });
  }
});

// 5. Get recent publish history
app.get('/api/posts', requireApiKey, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM published_posts ORDER BY created_at DESC LIMIT 50');
    res.json({ posts: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server after DB init
initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
