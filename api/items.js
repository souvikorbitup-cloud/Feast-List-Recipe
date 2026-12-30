const {
  RevisionConflictError,
  getShoppingList,
  saveShoppingList,
} = require("../lib/shopping-list");
const {
  ValidationError,
  validateShoppingList,
} = require("../lib/validation");
const { publishListUpdated } = require("../lib/ably");

function sendJson(response, status, data) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(data));
}

module.exports = async function itemsApi(request, response) {
  if (request.method !== "GET" && request.method !== "PUT") {
    response.setHeader("Allow", "GET, PUT");
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  try {
    if (request.method === "GET") {
      sendJson(response, 200, await getShoppingList());
      return;
    }

    const data =
      typeof request.body === "string"
        ? JSON.parse(request.body)
        : request.body;
    validateShoppingList(data);
    const shoppingList = await saveShoppingList(data);
    try {
      await publishListUpdated(
        shoppingList.syncVersion,
        shoppingList.updatedAt || new Date().toISOString(),
      );
    } catch (error) {
      console.error("Ably notification publish failed:", error);
    }
    sendJson(response, 200, {
      saved: true,
      syncVersion: shoppingList.syncVersion,
      shoppingList,
    });
  } catch (error) {
    if (error instanceof RevisionConflictError) {
      sendJson(response, 409, {
        error: error.message,
        syncVersion: error.latest.syncVersion,
        shoppingList: error.latest,
      });
      return;
    }
    if (
      error instanceof ValidationError ||
      error instanceof SyntaxError
    ) {
      sendJson(response, 400, { error: error.message });
      return;
    }
    console.error("Shopping list API failed:", error);
    sendJson(response, 500, { error: "Unable to access MongoDB." });
  }
};
