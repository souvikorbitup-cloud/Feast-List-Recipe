const { getSyncVersion } = require("../lib/shopping-list");

function sendJson(response, status, data) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(data));
}

module.exports = async function syncApi(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  try {
    sendJson(response, 200, { syncVersion: await getSyncVersion() });
  } catch (error) {
    console.error("Shopping list sync API failed:", error);
    sendJson(response, 500, { error: "Unable to access MongoDB." });
  }
};
