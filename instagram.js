const axios = require('axios');

const GRAPH_API_VERSION = 'v21.0';
const BASE_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createMediaContainer({ igUserId, accessToken, mediaType, mediaUrl, caption }) {
  const endpoint = `${BASE_URL}/${igUserId}/media`;
  const params = {
    access_token: accessToken,
    caption: caption || ''
  };

  if (mediaType === 'REELS') {
    params.media_type = 'REELS';
    params.video_url = mediaUrl;
    params.share_to_feed = true;
  } else {
    params.image_url = mediaUrl;
  }

  const response = await axios.post(endpoint, null, { params });
  return response.data.id;
}

async function waitForContainerReady(creationId, accessToken, maxRetries = 20, intervalMs = 5000) {
  const endpoint = `${BASE_URL}/${creationId}`;

  for (let i = 0; i < maxRetries; i++) {
    const response = await axios.get(endpoint, {
      params: {
        fields: 'status_code,status',
        access_token: accessToken
      }
    });

    const { status_code, status } = response.data;
    if (status_code === 'FINISHED') {
      return true;
    }
    if (status_code === 'ERROR' || status_code === 'EXPIRED') {
      throw new Error(`Instagram media processing failed: ${status_code} (${status || 'unknown error'})`);
    }

    await sleep(intervalMs);
  }

  throw new Error('Timed out waiting for Instagram to process the media.');
}

async function publishMediaContainer(igUserId, creationId, accessToken) {
  const endpoint = `${BASE_URL}/${igUserId}/media_publish`;
  const response = await axios.post(endpoint, null, {
    params: {
      creation_id: creationId,
      access_token: accessToken
    }
  });
  return response.data.id;
}

async function publishToInstagram({ igUserId, accessToken, mediaType, mediaUrl, caption }) {
  const creationId = await createMediaContainer({
    igUserId,
    accessToken,
    mediaType,
    mediaUrl,
    caption
  });

  if (mediaType === 'REELS') {
    await waitForContainerReady(creationId, accessToken);
  } else {
    // Brief pause for images as well
    await sleep(2000);
  }

  const publishedMediaId = await publishMediaContainer(igUserId, creationId, accessToken);
  return { creationId, publishedMediaId };
}

module.exports = { publishToInstagram };
