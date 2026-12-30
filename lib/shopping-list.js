const { getShoppingListCollection } = require("./mongodb");

const documentId = "main";

class RevisionConflictError extends Error {
  constructor(latest) {
    super("The shopping list changed before this update was saved.");
    this.latest = latest;
  }
}

function normalizeSyncVersion(document) {
  return Number.isInteger(document?.syncVersion) && document.syncVersion >= 0
    ? document.syncVersion
    : 0;
}

async function getShoppingList() {
  const collection = await getShoppingListCollection();
  const document = await collection.findOne({ _id: documentId });
  if (!document) {
    throw new Error("Shopping list document was not found in MongoDB.");
  }
  const { _id, ...list } = document;
  list.syncVersion = normalizeSyncVersion(document);
  if (list.deletedItems === undefined) {
    list.deletedItems = [];
  } else if (!Array.isArray(list.deletedItems)) {
    throw new Error("Shopping list deletedItems field must be an array.");
  }
  return list;
}

async function getSyncVersion() {
  const collection = await getShoppingListCollection();
  const document = await collection.findOne(
    { _id: documentId },
    { projection: { syncVersion: 1 } },
  );
  return normalizeSyncVersion(document);
}

async function saveShoppingList(list) {
  const collection = await getShoppingListCollection();
  const fields = {
    people: list.people,
    categories: list.categories,
    items: list.items,
    deletedItems: list.deletedItems || [],
  };
  const expectedVersion =
    Number.isInteger(list.syncVersion) && list.syncVersion >= 0
      ? list.syncVersion
      : 0;
  const filter =
    expectedVersion === 0
      ? { _id: documentId, syncVersion: { $in: [0, null] } }
      : { _id: documentId, syncVersion: expectedVersion };

  const result = await collection.updateOne(
    filter,
    { $set: fields, $inc: { syncVersion: 1 } },
    { upsert: expectedVersion === 0 },
  );

  if (result.matchedCount !== 1 && result.upsertedCount !== 1) {
    const latest = await getShoppingList();
    throw new RevisionConflictError(latest);
  }

  return getShoppingList();
}

module.exports = {
  RevisionConflictError,
  getShoppingList,
  getSyncVersion,
  saveShoppingList,
};
