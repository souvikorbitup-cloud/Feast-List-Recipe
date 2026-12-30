const initialList = require("../data/items.json");
const { getShoppingListCollection } = require("./mongodb");

const documentId = "main";

async function getShoppingList() {
  const collection = await getShoppingListCollection();
  try {
    await collection.updateOne(
      { _id: documentId },
      { $setOnInsert: { ...initialList, _id: documentId } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const document = await collection.findOne({ _id: documentId });
  if (!document) {
    throw new Error("Shopping list document was not found after initialization.");
  }
  const { _id, ...list } = document;
  if (list.deletedItems === undefined) {
    list.deletedItems = [];
  } else if (!Array.isArray(list.deletedItems)) {
    throw new Error("Shopping list deletedItems field must be an array.");
  }
  return list;
}

async function saveShoppingList(list) {
  const collection = await getShoppingListCollection();
  const fields = {
    people: list.people,
    categories: list.categories,
    items: list.items,
  };
  if (list.deletedItems !== undefined) {
    fields.deletedItems = list.deletedItems;
  }
  await collection.updateOne(
    { _id: documentId },
    { $set: fields },
    { upsert: true },
  );
}

module.exports = { getShoppingList, saveShoppingList };
