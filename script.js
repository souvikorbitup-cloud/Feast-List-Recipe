const list = document.getElementById("list");
const filter = document.getElementById("userFilter");
if (list && filter) {
  const itemForm = document.getElementById("itemForm");
  const itemDialog = document.getElementById("itemDialog");
  const itemDialogTitle = document.getElementById("itemDialogTitle");
  const confirmDialog = document.getElementById("confirmDialog");
  const confirmMessage = document.getElementById("confirmMessage");
  const confirmActionButton = document.getElementById("confirmAction");
  const cancelConfirmationButton =
    document.getElementById("cancelConfirmation");
  const closeConfirmDialogButton =
    document.getElementById("closeConfirmDialog");
  const openItemModalButton = document.getElementById("openItemModal");
  const closeItemDialogButton = document.getElementById("closeItemDialog");
  const notifications = document.querySelector("toast-notifications");
  const cancelEdit = document.getElementById("cancelEdit");
  const saveItemButton = document.getElementById("saveItem");
  const categoryInput = document.getElementById("itemCategory");
  const unitInput = document.getElementById("itemUnit");
  const assigneeLegend = document.getElementById("assigneeLegend");
  const recycleBinButton = document.querySelector("recycle-bin-button");
  const trashPanel = document.getElementById("trashPanel");
  const trashCount = document.getElementById("trashCount");
  const trashItems = document.getElementById("trashItems");
  const unitLabels = {
    kg: "kg",
    g: "g",
    L: "L",
    ml: "ml",
    pcs: "pcs",
    bunch: "bunch",
    pack: "pack",
  };
  const categoryIcons = {
    মাংস: "drumstick",
    সবজি: "carrot",
    মুদিখানা: "shopping-basket",
    অন্যান্য: "tag",
  };
  let data;
  let editingId = null;
  let uncheckedOnly = false;
  let trashOpen = false;
  let confirmationResolver = null;
  let saveQueue = Promise.resolve();
  let localSyncVersion = 0;
  let refreshInProgress = false;
  let refreshPending = false;
  let desiredSyncVersion = 0;
  let realtimeClient = null;
  let realtimeChannel = null;
  let anonymousRealtimeClientId = null;
  let realtimeSafetyInterval = null;
  let dirtyItems = new Map();
  let syncVisibilityHandler = null;
  let syncPageHideHandler = null;
  filter.disabled = true;
  openItemModalButton.disabled = true;
  itemForm
    .querySelectorAll("input, select, button")
    .forEach((control) => (control.disabled = true));

  function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }

  function createButton(label, className, onClick, iconName) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.append(
      window.createLucideIcon(iconName),
      document.createTextNode(label),
    );
    button.addEventListener("click", onClick);
    return button;
  }

  function setButtonContent(button, iconName, label) {
    button.replaceChildren(
      window.createLucideIcon(iconName),
      document.createTextNode(label),
    );
    window.renderLucideIcons?.(button);
  }

  function updateProgress() {
    const total = data.items.length;
    const done = data.items.filter((item) => item.checked).length;
    const pct = total ? (done / total) * 100 : 0;
    document.getElementById("progressFill").style.width = pct + "%";
    document.getElementById("progressText").textContent =
      `${done} / ${total} items (${Math.round(pct)}%)`;
  }

  function getAssigneeClass(personName) {
    const personIndex = data.people.indexOf(personName);
    return personIndex < 0 ? "" : `assignee-${(personIndex % 6) + 1}`;
  }

  function renderAssigneeLegend() {
    assigneeLegend.replaceChildren();
    const getAssignedCount = (person) =>
      person === "__all__"
        ? data.items.length
        : data.items.filter((item) => item.assignedTo === person).length;
    const getDoneCount = (person) =>
      person === "__all__"
        ? data.items.filter((item) => item.checked).length
        : data.items.filter(
            (item) => item.assignedTo === person && item.checked,
          ).length;
    const options = [
      {
        value: "__all__",
        label: "Everyone",
        count: getAssignedCount("__all__"),
        done: getDoneCount("__all__"),
      },
      {
        value: "__unchecked__",
        label: "Unchecked",
        count: data.items.filter((item) => !item.checked).length,
        countOnly: true,
      },
      ...data.people.map((person, index) => ({
        value: person,
        label: person,
        count: data.items.filter((item) => item.assignedTo === person).length,
        done: data.items.filter(
          (item) => item.assignedTo === person && item.checked,
        ).length,
        index,
      })).filter((option) => option.count > 0),
    ];
    options.forEach(({ value, label, count, done, countOnly, index }) => {
      const entry = document.createElement("li");
      entry.className = "assignee-legend-item";
      if (index !== undefined) {
        entry.classList.add(`assignee-${(index % 6) + 1}`);
      } else {
        entry.classList.add("assignee-legend-all");
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "assignee-legend-button";
      button.setAttribute(
        "aria-pressed",
        String(
          value === "__unchecked__"
            ? uncheckedOnly
            : !uncheckedOnly && filter.value === value,
        ),
      );
      button.addEventListener("click", () => {
        uncheckedOnly = value === "__unchecked__";
        filter.value = uncheckedOnly ? "__all__" : value;
        render();
      });
      const swatch = document.createElement("span");
      swatch.className = "assignee-swatch";
      swatch.setAttribute("aria-hidden", "true");
      button.append(
        swatch,
        document.createTextNode(
          countOnly ? `${label} (${count})` : `${label} (${done}/${count})`,
        ),
      );
      entry.appendChild(button);
      assigneeLegend.appendChild(entry);
    });
  }

  function render() {
    renderAssigneeLegend();
    list.replaceChildren();
    const person = filter.value;
    data.categories.forEach((category) => {
      const categoryItems = data.items.filter(
        (item) =>
          item.category === category &&
          (!uncheckedOnly || !item.checked) &&
          (uncheckedOnly || person === "__all__" || item.assignedTo === person),
      );
      if (!categoryItems.length) return;

      const section = document.createElement("section");
      section.className = "category";
      const heading = document.createElement("h2");
      const categoryName = document.createElement("span");
      categoryName.append(
        window.createLucideIcon(categoryIcons[category] || "tag"),
        document.createTextNode(` ${category}`),
      );
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = `${categoryItems.length} items`;
      heading.append(categoryName, count);
      section.appendChild(heading);

      categoryItems.forEach((item) => {
        const row = document.createElement("div");
        row.className = "item" + (item.checked ? " done" : "");
        const assigneeClass = getAssigneeClass(item.assignedTo);
        if (assigneeClass) row.classList.add(assigneeClass);

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = item.checked;
        checkbox.setAttribute("aria-label", `Mark ${item.name} as purchased`);
        checkbox.addEventListener("change", () => {
          item.checked = checkbox.checked;
          row.classList.toggle("done", item.checked);
          assignment.disabled = item.checked;
          actions.hidden = item.checked;
          updateProgress();
          markDirty(item, "item");
          saveData("Purchase status saved.");
          if (uncheckedOnly) {
            render();
          } else {
            renderAssigneeLegend();
          }
        });

        const description = document.createElement("div");
        description.className = "item-description";
        const name = document.createElement("div");
        name.className = "name";
        name.textContent = item.name;
        description.appendChild(name);
        if (item.note) {
          const note = document.createElement("div");
          note.className = "item-note";
          note.textContent = item.note;
          description.appendChild(note);
        }

        const quantity = document.createElement("div");
        quantity.className = "qty";
        quantity.textContent = `${item.quantity} ${unitLabels[item.unit]}`;

        const assignment = document.createElement("select");
        assignment.setAttribute(
          "aria-label",
          `Assign ${item.name} to a person`,
        );
        addOption(assignment, "", "Assign to");
        data.people.forEach((personName) =>
          addOption(assignment, personName, personName),
        );
        assignment.value = item.assignedTo;
        assignment.disabled = item.checked;
        assignment.addEventListener("change", () => {
          item.assignedTo = assignment.value;
          markDirty(item, "item");
          render();
          saveData("Assignment saved.");
        });

        const actions = document.createElement("div");
        actions.className = "item-actions";
        actions.append(
          createButton("Edit", "edit-item", () => startEdit(item), "pencil"),
          createButton(
            "Delete",
            "delete-item",
            () => deleteItem(item),
            "trash-2",
          ),
        );
        actions.hidden = item.checked;
        row.append(checkbox, description, quantity, assignment, actions);
        section.appendChild(row);
      });
      list.appendChild(section);
    });

    if (!list.children.length) {
      const empty = document.createElement("div");
      empty.className = "panel empty";
      empty.append(
        window.createLucideIcon("list-checks"),
        document.createTextNode(
          person === "__all__"
            ? "There are no items in the list."
            : "No items are assigned to this person yet.",
        ),
      );
      list.appendChild(empty);
    }
    window.renderLucideIcons?.(list);
  }

  function renderTrash() {
    trashPanel.hidden = !trashOpen;
    recycleBinButton.setRecycleBinCount(data.deletedItems.length);
    recycleBinButton.setRecycleBinExpanded(trashOpen);
    trashCount.textContent = `${data.deletedItems.length} deleted`;
    trashItems.replaceChildren();
    if (data.deletedItems.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "The recycle bin is empty.";
      trashItems.appendChild(empty);
    } else {
      data.deletedItems.forEach((item) => {
        const row = document.createElement("div");
        row.className = "trash-item";
        const details = document.createElement("div");
        const name = document.createElement("div");
        name.className = "name";
        name.textContent = item.name;
        const description = document.createElement("div");
        description.className = "trash-description";
        description.textContent =
          `${item.category} · ${item.quantity} ${unitLabels[item.unit]} · ` +
          `${item.assignedTo ? `Assigned to ${item.assignedTo}` : "Unassigned"} · ` +
          `${item.checked ? "Purchased" : "Not purchased"}`;
        details.append(name, description);
        if (item.note) {
          const note = document.createElement("div");
          note.className = "item-note";
          note.textContent = item.note;
          details.appendChild(note);
        }
        row.append(
          details,
          createButton(
            "Restore",
            "restore-item",
            () => restoreItem(item),
            "rotate-ccw",
          ),
        );
        trashItems.appendChild(row);
      });
    }
    window.renderLucideIcons?.(trashItems);
  }

  function clone(value) {
    return typeof structuredClone === "function"
      ? structuredClone(value)
      : JSON.parse(JSON.stringify(value));
  }

  function markDirty(item, kind) {
    dirtyItems.set(item.id, {
      kind,
      item: clone(item),
      token: {},
    });
  }

  function clearCapturedDirty(captured) {
    captured.forEach((entry, id) => {
      const current = dirtyItems.get(id);
      if (current?.token === entry.token) {
        dirtyItems.delete(id);
      }
    });
  }

  function mergeRemoteWithDirty(remote, remainingDirty) {
    const next = clone(remote);
    if (!Array.isArray(next.items)) next.items = [];
    if (!Array.isArray(next.deletedItems)) next.deletedItems = [];
    next.syncVersion =
      Number.isInteger(next.syncVersion) && next.syncVersion >= 0
        ? next.syncVersion
        : 0;

    for (const [id, entry] of remainingDirty) {
      next.items = next.items.filter((item) => item.id !== id);
      next.deletedItems = next.deletedItems.filter((item) => item.id !== id);
      if (entry.kind === "deleted") {
        next.deletedItems.push(clone(entry.item));
      } else {
        next.items.push(clone(entry.item));
      }
    }
    return next;
  }

  function applyRemoteData(remote) {
    const selectedPerson = filter.value;
    data = mergeRemoteWithDirty(remote, dirtyItems);
    localSyncVersion = data.syncVersion;
    if (!Array.isArray(data.deletedItems)) data.deletedItems = [];

    filter.replaceChildren();
    addOption(filter, "__all__", "Everyone");
    data.people.forEach((person) => addOption(filter, person, person));
    const selectedStillExists =
      selectedPerson === "__all__" ||
      data.people.includes(selectedPerson);
    filter.value = selectedStillExists ? selectedPerson : "__all__";

    categoryInput.replaceChildren();
    data.categories.forEach((category) =>
      addOption(categoryInput, category, category),
    );
    unitInput.replaceChildren();
    Object.entries(unitLabels).forEach(([unit, label]) =>
      addOption(unitInput, unit, label),
    );
    render();
    updateProgress();
    renderTrash();
  }

  async function putShoppingList(snapshot) {
    const response = await fetch("/api/items", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    const result = await response.json();
    if (response.status === 409) {
      return { conflict: true, result };
    }
    if (!response.ok) {
      throw new Error(result.error || "Could not save the list.");
    }
    return { conflict: false, result };
  }

  function saveData(successMessage = "Saved.") {
    const snapshot = clone(data);
    const capturedDirty = new Map(
      [...dirtyItems].map(([id, entry]) => [
        id,
        { ...entry, item: clone(entry.item) },
      ]),
    );

    saveQueue = saveQueue
      .then(async () => {
        let pendingSnapshot = snapshot;
        let conflictAttempts = 0;
        while (true) {
          const outcome = await putShoppingList(pendingSnapshot);
          if (outcome.conflict) {
            conflictAttempts += 1;
            if (conflictAttempts >= 5) {
              throw new Error("The list changed repeatedly. Please try again.");
            }
            const latest = outcome.result.shoppingList;
            pendingSnapshot = mergeRemoteWithDirty(latest, capturedDirty);
            pendingSnapshot.syncVersion =
              outcome.result.syncVersion ?? latest.syncVersion ?? 0;
            continue;
          }

          const savedList =
            outcome.result.shoppingList ||
            mergeRemoteWithDirty(pendingSnapshot, dirtyItems);
          clearCapturedDirty(capturedDirty);
          applyRemoteData(savedList);
          notifications.show(successMessage);
          return;
        }
      })
      .catch((error) => {
        console.error("Could not save shopping list:", error);
        notifications.show(`Could not save: ${error.message}`, "error");
      });
    return saveQueue;
  }

  function resetItemForm() {
    editingId = null;
    itemForm.reset();
    itemDialogTitle.textContent = "Add item";
    setButtonContent(saveItemButton, "plus", "Add item");
    cancelEdit.hidden = true;
  }

  function startEdit(item) {
    editingId = item.id;
    itemForm.elements.name.value = item.name;
    itemForm.elements.category.value = item.category;
    itemForm.elements.quantity.value = item.quantity;
    itemForm.elements.unit.value = item.unit;
    itemForm.elements.note.value = item.note || "";
    itemDialogTitle.textContent = "Edit item";
    setButtonContent(saveItemButton, "check", "Save changes");
    cancelEdit.hidden = false;
    itemDialog.showModal();
  }

  function finishConfirmation(confirmed) {
    if (!confirmationResolver) return;
    const resolve = confirmationResolver;
    confirmationResolver = null;
    resolve(confirmed);
    if (confirmDialog.open) confirmDialog.close();
  }

  function confirmMoveToBin(itemName) {
    confirmMessage.textContent =
      `Move “${itemName}” to the recycle bin? You can restore it later.`;
    return new Promise((resolve) => {
      confirmationResolver = resolve;
      confirmDialog.showModal();
      cancelConfirmationButton.focus();
    });
  }

  async function deleteItem(item) {
    if (!(await confirmMoveToBin(item.name))) return;
    data.items = data.items.filter((existing) => existing.id !== item.id);
    data.deletedItems.push(item);
    markDirty(item, "deleted");
    if (editingId === item.id) resetItemForm();
    render();
    updateProgress();
    renderTrash();
    saveData("Item moved to recycle bin.");
  }

  function restoreItem(item) {
    data.deletedItems = data.deletedItems.filter(
      (existing) => existing.id !== item.id,
    );
    data.items.push(item);
    markDirty(item, "item");
    render();
    updateProgress();
    renderTrash();
    saveData("Item restored.");
  }

  itemForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!itemForm.reportValidity()) return;
    const values = new FormData(itemForm);
    const itemFields = {
      name: values.get("name").trim(),
      category: values.get("category"),
      quantity: Number(values.get("quantity")),
      unit: values.get("unit"),
      note: values.get("note").trim(),
    };
    const wasEditing = editingId !== null;
    if (wasEditing) {
      const item = data.items.find((entry) => entry.id === editingId);
      if (!item) {
        notifications.show("This item changed remotely. Reload it before editing.", "error");
        itemDialog.close();
        return;
      }
      Object.assign(item, itemFields);
      markDirty(item, "item");
    } else {
      const item = {
        id: crypto.randomUUID(),
        ...itemFields,
        assignedTo: "",
        checked: false,
      };
      data.items.push(item);
      markDirty(item, "item");
    }
    resetItemForm();
    itemDialog.close();
    render();
    updateProgress();
    saveData(wasEditing ? "Changes saved." : "Item added.");
  });
  openItemModalButton.addEventListener("click", () => {
    resetItemForm();
    itemDialog.showModal();
    itemForm.elements.name.focus();
  });
  closeItemDialogButton.addEventListener("click", () => itemDialog.close());
  cancelEdit.addEventListener("click", () => itemDialog.close());
  itemDialog.addEventListener("cancel", resetItemForm);
  itemDialog.addEventListener("close", resetItemForm);
  itemDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      itemDialog.close();
    }
  });
  itemDialog.addEventListener("click", (event) => {
    if (event.target === itemDialog) itemDialog.close();
  });
  confirmActionButton.addEventListener("click", () =>
    finishConfirmation(true),
  );
  cancelConfirmationButton.addEventListener("click", () =>
    finishConfirmation(false),
  );
  closeConfirmDialogButton.addEventListener("click", () =>
    finishConfirmation(false),
  );
  confirmDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishConfirmation(false);
  });
  confirmDialog.addEventListener("close", () => {
    if (confirmationResolver) finishConfirmation(false);
  });
  confirmDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finishConfirmation(false);
    }
  });
  confirmDialog.addEventListener("click", (event) => {
    if (event.target === confirmDialog) finishConfirmation(false);
  });
  filter.addEventListener("change", () => {
    uncheckedOnly = false;
    render();
  });
  recycleBinButton.addEventListener("recycle-bin-toggle", () => {
    trashOpen = !trashOpen;
    renderTrash();
  });

  function setRealtimeStatus(state, text) {
    const status = document.getElementById("realtimeStatus");
    const statusText = document.getElementById("realtimeStatusText");
    if (!status || !statusText) return;
    status.dataset.state = state;
    statusText.textContent = text;
  }

  function getAnonymousRealtimeClientId() {
    if (anonymousRealtimeClientId) return anonymousRealtimeClientId;

    const storageKey = "feast-list-realtime-client-id";
    try {
      const storedId = window.localStorage.getItem(storageKey);
      if (/^anon-[0-9a-f]{32}$/i.test(storedId || "")) {
        anonymousRealtimeClientId = storedId;
        return storedId;
      }
    } catch (error) {
      console.warn("Could not read the realtime client ID from storage:", error);
    }

    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const randomId = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    anonymousRealtimeClientId = `anon-${randomId}`;
    try {
      window.localStorage.setItem(storageKey, anonymousRealtimeClientId);
    } catch (error) {
      console.warn("Could not persist the realtime client ID:", error);
    }
    return anonymousRealtimeClientId;
  }

  async function refreshShoppingListFromServer() {
    if (refreshInProgress) {
      refreshPending = true;
      return;
    }
    refreshInProgress = true;
    try {
      await saveQueue;
      const response = await fetch("/api/items", {
        cache: "no-store",
        headers: { "Cache-Control": "no-store" },
      });
      const latest = await response.json();
      if (!response.ok) {
        throw new Error(latest.error || "Could not load the latest list.");
      }
      const receivedVersion =
        Number.isInteger(latest.syncVersion) && latest.syncVersion >= 0
          ? latest.syncVersion
          : 0;
      if (receivedVersion >= localSyncVersion) {
        applyRemoteData(latest);
        desiredSyncVersion = Math.max(desiredSyncVersion, receivedVersion);
      }
    } catch (error) {
      console.error("Shopping list recovery refresh failed:", error);
      setRealtimeStatus("offline", "Offline");
    } finally {
      refreshInProgress = false;
      if (refreshPending) {
        refreshPending = false;
        if (desiredSyncVersion > localSyncVersion) {
          refreshShoppingListFromServer();
        }
      }
    }
  }

  async function checkForUpdates() {
    if (document.hidden) return;
    try {
      await saveQueue;
      const response = await fetch("/api/sync", {
        headers: { "Cache-Control": "no-store" },
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not check for updates.");
      }
      const serverVersion =
        Number.isInteger(result.syncVersion) && result.syncVersion >= 0
          ? result.syncVersion
          : 0;
      if (serverVersion > localSyncVersion) {
        desiredSyncVersion = Math.max(desiredSyncVersion, serverVersion);
        await refreshShoppingListFromServer();
      }
    } catch (error) {
      console.error("Shopping list synchronization check failed:", error);
      setRealtimeStatus("offline", "Offline");
    }
  }

  function handleRealtimeEvent(message) {
    const event = message?.data;
    if (!event || event.type !== "list-updated") return;
    const eventVersion =
      Number.isInteger(event.syncVersion) && event.syncVersion >= 0
        ? event.syncVersion
        : null;
    if (eventVersion === null) return;
    if (eventVersion <= localSyncVersion) return;
    if (eventVersion <= desiredSyncVersion) return;
    desiredSyncVersion = eventVersion;
    refreshShoppingListFromServer();
  }

  function stopRealtimeSynchronization() {
    if (realtimeSafetyInterval !== null) {
      window.clearInterval(realtimeSafetyInterval);
      realtimeSafetyInterval = null;
    }
    if (realtimeChannel) {
      realtimeChannel.unsubscribe();
      realtimeChannel = null;
    }
    if (realtimeClient) {
      realtimeClient.close();
      realtimeClient = null;
    }
  }

  function startRealtimeSynchronization() {
    stopRealtimeSynchronization();
    if (syncVisibilityHandler) {
      document.removeEventListener("visibilitychange", syncVisibilityHandler);
    }
    if (syncPageHideHandler) {
      window.removeEventListener("pagehide", syncPageHideHandler);
    }

    syncVisibilityHandler = () => {
      if (!document.hidden) {
        checkForUpdates();
        startSafetyCheck();
      } else if (realtimeSafetyInterval !== null) {
        window.clearInterval(realtimeSafetyInterval);
        realtimeSafetyInterval = null;
      }
    };
    syncPageHideHandler = () => {
      stopRealtimeSynchronization();
    };
    document.addEventListener("visibilitychange", syncVisibilityHandler);
    window.addEventListener("pagehide", syncPageHideHandler);

    if (window.AblyPubSub?.createClient) {
      setRealtimeStatus("reconnecting", "Reconnecting");
      try {
        realtimeClient = window.AblyPubSub.createClient({
          authUrl: "/api/ably-token",
          authMethod: "GET",
          authParams: {
            clientId: getAnonymousRealtimeClientId(),
          },
          autoConnect: true,
          echoMessages: false,
        });
        realtimeChannel = realtimeClient.channels.get("shopping-list:main");
        realtimeChannel
          .subscribe("list-updated", handleRealtimeEvent)
          .catch((error) => {
            console.error("Could not subscribe to Ably updates:", error);
            setRealtimeStatus("offline", "Realtime unavailable");
          });
        realtimeClient.connection.on((stateChange) => {
          const state = stateChange.current;
          if (state === "connected") {
            setRealtimeStatus("connected", "Connected");
            checkForUpdates();
          } else if (state === "connecting") {
            setRealtimeStatus("reconnecting", "Reconnecting");
          } else if (state === "disconnected" || state === "suspended") {
            setRealtimeStatus("reconnecting", "Reconnecting");
          } else if (state === "failed" || state === "closed") {
            setRealtimeStatus("offline", "Realtime unavailable");
          }
        });
      } catch (error) {
        console.error("Could not initialize Ably realtime:", error);
        setRealtimeStatus("offline", "Realtime unavailable");
      }
    } else {
      setRealtimeStatus("offline", "Realtime unavailable");
    }

    startSafetyCheck();
    checkForUpdates();
  }

  function startSafetyCheck() {
    if (realtimeSafetyInterval !== null) {
      window.clearInterval(realtimeSafetyInterval);
    }
    if (document.hidden) return;
    realtimeSafetyInterval = window.setInterval(checkForUpdates, 60000);
  }

  async function loadData() {
    try {
      const response = await fetch("/api/items");
      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.error || `HTTP ${response.status}`);
      }
      data = responseData;
      localSyncVersion =
        Number.isInteger(data.syncVersion) && data.syncVersion >= 0
          ? data.syncVersion
          : 0;
      if (!Array.isArray(data.deletedItems)) data.deletedItems = [];
      filter.replaceChildren();
      addOption(filter, "__all__", "Everyone");
      data.people.forEach((person) => addOption(filter, person, person));
      categoryInput.replaceChildren();
      data.categories.forEach((category) =>
        addOption(categoryInput, category, category),
      );
      unitInput.replaceChildren();
      Object.entries(unitLabels).forEach(([unit, label]) =>
        addOption(unitInput, unit, label),
      );
      filter.disabled = false;
      openItemModalButton.disabled = false;
      itemForm
        .querySelectorAll("input, select, button")
        .forEach((control) => (control.disabled = false));
      render();
      updateProgress();
      renderTrash();
      startRealtimeSynchronization();
    } catch (error) {
      console.error("Could not load shopping list:", error);
      notifications.show(
        `Could not load shopping list: ${error.message}. Start the app with “npm start” and configure MONGODB_URI.`,
        "error",
      );
      list.textContent = "The shopping list could not be loaded.";
    }
  }

  loadData();
}

if (document.querySelector(".guide-page")) {
  const tabs = [...document.querySelectorAll(".tab")];
  const panels = [...document.querySelectorAll(".panel")];
  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.toggle("active", t === tab));
      panels.forEach((panel) =>
        panel.classList.toggle("active", panel.id === tab.dataset.tab),
      );
    }),
  );

  function updateGuideProgress() {
    const boxes = [
      ...document.querySelectorAll('.step input[type="checkbox"]'),
    ];
    const done = boxes.filter((box) => box.checked).length;
    const total = boxes.length;
    const pct = total ? (done / total) * 100 : 0;
    const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
    document.getElementById("progressText").textContent =
      `${bn(done)} / ${bn(total)} ধাপ (${bn(Math.round(pct))}%)`;
    document.getElementById("progressFill").style.width = pct + "%";
    document
      .querySelectorAll(".step")
      .forEach((step) =>
        step.classList.toggle("done", step.querySelector("input").checked),
      );
  }

  document
    .querySelectorAll(".step input")
    .forEach((box) => box.addEventListener("change", updateGuideProgress));
  updateGuideProgress();
}

window.renderLucideIcons?.();
