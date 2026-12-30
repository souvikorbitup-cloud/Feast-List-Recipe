const {
  createSubscriberTokenRequest,
  isValidAnonymousClientId,
} = require("../lib/ably");

function sendJson(response, status, data) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(data));
}

module.exports = async function ablyTokenApi(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const url = new URL(request.url || "/", "http://localhost");
    const clientId = url.searchParams.get("clientId");
    if (!isValidAnonymousClientId(clientId)) {
      sendJson(response, 400, { error: "A valid anonymous client ID is required." });
      return;
    }
    const tokenRequest = await createSubscriberTokenRequest(clientId);
    sendJson(response, 200, tokenRequest);
  } catch (error) {
    const missingKey =
      error?.message === "ABLY_API_KEY is not configured." ||
      error?.message === "ABLY_API_KEY is missing or invalid.";
    if (missingKey) {
      sendJson(response, 503, {
        error: "Realtime synchronization is unavailable.",
      });
      return;
    }
    console.error("Ably token request failed:", error);
    sendJson(response, 502, {
      error: "Unable to issue a realtime subscription token.",
    });
  }
}
