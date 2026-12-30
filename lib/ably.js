const CHANNEL_NAME = "shopping-list:main";
const LIST_UPDATED_EVENT = "list-updated";
const ANONYMOUS_CLIENT_ID_PATTERN = /^anon-[0-9a-f]{32}$/i;

let httpClient = null;
let httpClientKey = null;

function getApiKey() {
  return process.env.ABLY_API_KEY?.trim() || null;
}

function validateApiKey(apiKey) {
  if (!apiKey || !apiKey.includes(":")) {
    throw new Error("ABLY_API_KEY is missing or invalid.");
  }
}

function getHttpClient() {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("ABLY_API_KEY is not configured.");
  }
  validateApiKey(apiKey);

  if (!httpClient || httpClientKey !== apiKey) {
    const { createHttpClient } = require("@ably/pubsub-server");
    httpClient = createHttpClient({
      key: apiKey,
      httpOpenTimeout: 3000,
      httpRequestTimeout: 5000,
      httpMaxRetryDuration: 5000,
    });
    httpClientKey = apiKey;
  }
  return httpClient;
}

function isValidAnonymousClientId(clientId) {
  return (
    typeof clientId === "string" &&
    ANONYMOUS_CLIENT_ID_PATTERN.test(clientId)
  );
}

async function createSubscriberTokenRequest(clientId) {
  if (!isValidAnonymousClientId(clientId)) {
    throw new Error("A valid anonymous client ID is required.");
  }
  const client = getHttpClient();
  return client.auth.createTokenRequest({
    ttl: 15 * 60 * 1000,
    clientId,
    capability: {
      [CHANNEL_NAME]: ["subscribe"],
    },
  });
}

async function publishListUpdated(syncVersion, updatedAt) {
  const client = getHttpClient();
  await client.channels
    .get(CHANNEL_NAME)
    .publish(LIST_UPDATED_EVENT, {
      type: LIST_UPDATED_EVENT,
      syncVersion,
      updatedAt,
    });
}

module.exports = {
  CHANNEL_NAME,
  LIST_UPDATED_EVENT,
  createSubscriberTokenRequest,
  getApiKey,
  isValidAnonymousClientId,
  publishListUpdated,
};
