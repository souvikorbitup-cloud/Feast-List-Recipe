const { MongoClient } = require("mongodb");

const globalForMongo = globalThis;

async function getShoppingListCollection() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }

  if (!globalForMongo.mongoClientPromise) {
    const client = new MongoClient(uri);
    globalForMongo.mongoClientPromise = client.connect().catch((error) => {
      globalForMongo.mongoClientPromise = undefined;
      throw error;
    });
  }

  const client = await globalForMongo.mongoClientPromise;
  const database = process.env.MONGODB_DB || "feast_list";
  return client.db(database).collection("shopping_lists");
}

async function closeMongoClient() {
  const clientPromise = globalForMongo.mongoClientPromise;
  if (!clientPromise) return;
  try {
    const client = await clientPromise;
    await client.close();
  } finally {
    globalForMongo.mongoClientPromise = undefined;
  }
}

module.exports = { closeMongoClient, getShoppingListCollection };
