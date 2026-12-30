const units = new Set(["kg", "g", "L", "ml", "pcs", "bunch", "pack"]);

class ValidationError extends Error {}

function validateShoppingList(data) {
  if (
    !data ||
    !Array.isArray(data.people) ||
    !Array.isArray(data.categories) ||
    !Array.isArray(data.items) ||
    (data.deletedItems !== undefined && !Array.isArray(data.deletedItems))
  ) {
    throw new ValidationError("Invalid shopping list data.");
  }
  if (
    data.syncVersion !== undefined &&
    (!Number.isInteger(data.syncVersion) || data.syncVersion < 0)
  ) {
    throw new ValidationError("Invalid synchronization version.");
  }

  const people = new Set(data.people);
  const categories = new Set(data.categories);
  const ids = new Set();
  if (
    people.size !== data.people.length ||
    categories.size !== data.categories.length ||
    data.people.some((person) => typeof person !== "string" || !person.trim()) ||
    data.categories.some(
      (category) => typeof category !== "string" || !category.trim(),
    )
  ) {
    throw new ValidationError("People and categories must be unique names.");
  }

  for (const item of [...data.items, ...(data.deletedItems || [])]) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      !categories.has(item.category) ||
      typeof item.quantity !== "number" ||
      !Number.isFinite(item.quantity) ||
      item.quantity < 0 ||
      !units.has(item.unit) ||
      typeof item.checked !== "boolean" ||
      (item.assignedTo !== "" && !people.has(item.assignedTo)) ||
      (item.note !== undefined && typeof item.note !== "string")
    ) {
      throw new ValidationError("An item has invalid or missing fields.");
    }
    ids.add(item.id);
  }
}

module.exports = { ValidationError, validateShoppingList };
