function createLucideIcon(name, className = "icon") {
  const icon = document.createElement("i");
  icon.dataset.lucide = name;
  icon.className = className;
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function renderLucideIcons(root = document) {
  if (window.lucide) window.lucide.createIcons({ root });
}

window.createLucideIcon = createLucideIcon;
window.renderLucideIcons = renderLucideIcons;

if (!window.lucide) {
  console.error("Lucide could not be loaded; icons are unavailable.");
}

class SiteNavbar extends HTMLElement {
  connectedCallback() {
    const navigation = document.createElement("nav");
    navigation.className = "site-nav";
    navigation.setAttribute("aria-label", "Main navigation");

    const links = [
      {
        page: "shopping",
        href: "/",
        label: "Shopping list",
        icon: "shopping-basket",
      },
      {
        page: "guide",
        href: "/cooking-guide",
        label: "Cooking guide",
        icon: "chef-hat",
      },
    ];
    links.forEach(({ page, href, label, icon }) => {
      const link = document.createElement("a");
      link.href = href;
      const labelElement = document.createElement("span");
      labelElement.className = "nav-label";
      labelElement.textContent = label;
      link.append(createLucideIcon(icon), labelElement);
      if (this.getAttribute("active-page") === page) {
        link.setAttribute("aria-current", "page");
      }
      navigation.appendChild(link);
    });

    this.replaceChildren(navigation);
    renderLucideIcons(navigation);
  }
}

customElements.define("site-navbar", SiteNavbar);

class RecycleBinButton extends HTMLElement {
  connectedCallback() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recycle-bin-fab";
    button.title = "Recycle bin";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "trashPanel");
    button.append(createLucideIcon("trash-2"));

    const count = document.createElement("span");
    count.className = "recycle-bin-count";
    count.textContent = "0";
    button.appendChild(count);
    button.addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("recycle-bin-toggle", { bubbles: true }),
      );
    });

    this.replaceChildren(button);
    this.button = button;
    this.count = count;
    this.updateAccessibleLabel();
    renderLucideIcons(button);
  }

  setRecycleBinCount(count) {
    if (this.count) this.count.textContent = String(count);
    this.updateAccessibleLabel();
  }

  setRecycleBinExpanded(expanded) {
    if (this.button) {
      this.button.setAttribute("aria-expanded", String(expanded));
    }
    this.updateAccessibleLabel();
  }

  updateAccessibleLabel() {
    if (!this.button || !this.count) return;
    const expanded = this.button.getAttribute("aria-expanded") === "true";
    const count = Number(this.count.textContent);
    const action = expanded ? "Close" : "Open";
    const items = `${count} deleted ${count === 1 ? "item" : "items"}`;
    this.button.setAttribute("aria-label", `${action} recycle bin, ${items}`);
  }
}

customElements.define("recycle-bin-button", RecycleBinButton);

class ToastNotifications extends HTMLElement {
  connectedCallback() {
    this.setAttribute("aria-live", "polite");
    this.setAttribute("aria-relevant", "additions");
  }

  show(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast-message toast-${type}`;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.append(
      createLucideIcon(
        type === "error" ? "circle-alert" : "circle-check",
        "toast-icon",
      ),
      document.createTextNode(message),
    );
    this.appendChild(toast);
    renderLucideIcons(toast);

    while (this.children.length > 4) {
      this.firstElementChild.remove();
    }

    setTimeout(() => {
      toast.classList.add("toast-leaving");
      setTimeout(() => toast.remove(), 200);
    }, 3500);
  }
}

customElements.define("toast-notifications", ToastNotifications);
