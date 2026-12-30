const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  RevisionConflictError,
  getShoppingList,
  getSyncVersion,
  saveShoppingList,
} = require("./lib/shopping-list");
const {
  ValidationError,
  validateShoppingList,
} = require("./lib/validation");
const {
  createSubscriberTokenRequest,
  isValidAnonymousClientId,
  publishListUpdated,
} = require("./lib/ably");

const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/cooking-guide", ["guide.html", "text/html; charset=utf-8"]],
  ["/guide.html", ["guide.html", "text/html; charset=utf-8"]],
  ["/components.js", ["components.js", "text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
  ["/script.js", ["script.js", "text/javascript; charset=utf-8"]],
  ["/favicon.svg", ["favicon.svg", "image/svg+xml"]],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

async function readRequestJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      throw new RequestError(413, "Request body is too large.");
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Request body must be valid JSON.");
  }
}

function createServer() {
  return http.createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (pathname === "/api/items") {
        if (request.method === "GET") {
          sendJson(response, 200, await getShoppingList());
          return;
        }
        if (request.method === "PUT") {
          const data = await readRequestJson(request);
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
          return;
        }
        response.setHeader("Allow", "GET, PUT");
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      if (pathname === "/api/ably-token") {
        if (request.method !== "GET") {
          response.setHeader("Allow", "GET");
          sendJson(response, 405, { error: "Method not allowed." });
          return;
        }
        try {
          const clientId = new URL(request.url, "http://localhost")
            .searchParams.get("clientId");
          if (!isValidAnonymousClientId(clientId)) {
            sendJson(response, 400, {
              error: "A valid anonymous client ID is required.",
            });
            return;
          }
          sendJson(
            response,
            200,
            await createSubscriberTokenRequest(clientId),
          );
        } catch (error) {
          if (
            error?.message === "ABLY_API_KEY is not configured." ||
            error?.message === "ABLY_API_KEY is missing or invalid."
          ) {
            sendJson(response, 503, {
              error: "Realtime synchronization is unavailable.",
            });
          } else {
            console.error("Ably token request failed:", error);
            sendJson(response, 502, {
              error: "Unable to issue a realtime subscription token.",
            });
          }
        }
        return;
      }
      if (pathname === "/api/sync") {
        if (request.method === "GET") {
          sendJson(response, 200, { syncVersion: await getSyncVersion() });
          return;
        }
        response.setHeader("Allow", "GET");
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }

      if (request.method !== "GET") {
        response.setHeader("Allow", "GET");
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      const staticFile = staticFiles.get(pathname);
      if (!staticFile) {
        response.writeHead(404);
        response.end("Not found.");
        return;
      }
      const [fileName, contentType] = staticFile;
      const content = await fs.readFile(path.join(__dirname, fileName));
      response.writeHead(200, { "Content-Type": contentType });
      response.end(content);
    } catch (error) {
      if (error instanceof RevisionConflictError) {
        sendJson(response, 409, {
          error: error.message,
          syncVersion: error.latest.syncVersion,
          shoppingList: error.latest,
        });
        return;
      }
      if (error instanceof RequestError || error instanceof ValidationError) {
        const status = error.status || 400;
        sendJson(response, status, { error: error.message });
        return;
      }
      if (error instanceof SyntaxError) {
        sendJson(response, 400, { error: error.message });
        return;
      }
      console.error("Request failed:", error);
      sendJson(response, 500, { error: "Unable to access MongoDB." });
    }
  });
}

const server = createServer();

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, "127.0.0.1", () => {
    console.log(`Shopping list available at http://localhost:${port}`);
  });
}

module.exports = { createServer };
