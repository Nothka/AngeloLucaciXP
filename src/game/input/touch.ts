import { h } from "../ui/dom";
import type { Input } from "./input";

export const prefersTouch = () => matchMedia("(pointer: coarse)").matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia("(pointer: fine)").matches);

const icons = {
  chat: "M2 3h20v14H10l-6 5v-5H2zm4 4v2h12V7zm0 5v2h8v-2z",
  pause: "M5 4h5v16H5zM14 4h5v16h-5z",
  inventory: "M8 2h8v3h3v3h2v13H3V8h2V5h3zm2 3h4V4h-4zM6 10v8h12v-8zm2 2h8v2H8z",
  map: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zm3 2v11l3-1V6zm11 1v10l3-1V7z",
  jump: "M10 3h4v3h3v3h3v4h-5v7H9v-7H4V9h3V6h3z",
  sneak: "M9 3h6v7h5v3h-3v3h-3v3h-4v-3H7v-3H4v-3h5zM4 20h16v2H4z",
  use: "M12 1l10 5v12l-10 5-10-5V6zm0 3L6 7l6 3 6-3zm1.5 9v6l6-3v-6z",
  attack: "M7 3h7v2h3V3h3v4h-2v3h2v7h-3v-5h-2v-2h-2v3h-3v3H7v3H4v2H1v-4h3v-3h3v-3h3V8H7V6H3V4h4z",
  close: "M4 2l8 8 8-8 2 2-8 8 8 8-2 2-8-8-8 8-2-2 8-8-8-8z",
};

function button(name: keyof typeof icons, label: string) {
  const el = h("button.bv-touch-btn", { type: "button", "aria-label": label, "data-action": name });
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${icons[name]}"/></svg>`;
  return el;
}

interface Actions {
  pause(): void;
  chat(): void;
  inventory(): void;
  close(): void;
  map(): void;
  changeMode(touch: boolean): void;
}

type Action = "stick" | "aim" | "jump" | "sneak" | "use" | "attack";
interface Contact {
  id: number;
  target: HTMLElement;
  x: number;
  y: number;
  gesture?: "look" | "mine";
  timer?: number;
}

/** One captured pointer per control, so either thumb can move independently. */
export class TouchControls {
  private thumb = h("div.bv-stick-thumb");
  private stick = h("div.bv-stick", { "aria-label": "Move" }, this.thumb);
  private layer = h("div.bv-layer.bv-touch-controls.bv-hidden");
  private close = button("close", "Return to game");
  private contacts = new Map<Action, Contact>();
  private mode = "";

  constructor(private input: Input, root: HTMLElement, canvas: HTMLElement, hotbar: HTMLElement, actions: Actions) {
    const pause = button("pause", "Pause");
    const inventory = button("inventory", "Inventory");
    const chat = button("chat", "Chat");
    const map = button("map", "Trail map");
    chat.onclick = actions.chat;
    pause.onclick = actions.pause;
    inventory.onclick = actions.inventory;
    map.onclick = actions.map;
    this.close.onclick = actions.close;
    this.close.classList.add("bv-touch-close", "bv-hidden");
    const toolbar = h("div.bv-touch-toolbar", {}, map, chat, pause, inventory);
    const pad = h("div.bv-touch-pad");
    this.layer.append(this.stick, toolbar, pad);
    root.append(this.layer, this.close);

    root.addEventListener("pointerdown", (e) => {
      const touch = e.pointerType !== "mouse";
      if (touch !== input.touchMode) actions.changeMode(touch);
    }, true);
    for (const [action, label] of [
      ["attack", "Mine or attack"], ["jump", "Jump or fly up"],
      ["use", "Place or use"], ["sneak", "Sneak or fly down"],
    ] as const) {
      const el = button(action, label);
      this.bind(el, action);
      pad.append(el);
    }
    this.bind(this.stick, "stick");
    this.bind(canvas, "aim");
    hotbar.addEventListener("pointerdown", (e) => {
      if (!input.touchMode || !input.captureKeys) return;
      e.preventDefault();
      const bounds = hotbar.getBoundingClientRect();
      const index = Math.floor(9 * (e.clientX - bounds.left) / bounds.width);
      input.pressed.add("Digit" + (1 + Math.max(0, Math.min(8, index))));
    });
    window.addEventListener("blur", () => this.reset());
    window.addEventListener("resize", () => this.reset());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.reset(); });
  }

  update(state: string) {
    const mode = this.input.touchMode ? state : "desktop";
    if (mode === this.mode) return;
    this.mode = mode;
    this.layer.classList.toggle("bv-hidden", mode !== "playing");
    this.close.classList.toggle("bv-hidden", mode !== "container" && mode !== "chat");
    if (mode !== "playing") this.reset();
  }

  private bind(el: HTMLElement, action: Action) {
    el.addEventListener("pointerdown", (e) => {
      if (!this.input.touchMode || !this.input.captureKeys) return;
      e.preventDefault();
      if (this.contacts.has(action)) return;
      el.setPointerCapture(e.pointerId);
      const contact: Contact = { id: e.pointerId, target: el, x: e.clientX, y: e.clientY };
      this.contacts.set(action, contact);
      el.classList.add("is-pressed");
      if (action === "stick") this.moveStick(e);
      else if (action === "aim") {
        contact.timer = window.setTimeout(() => {
          if (contact.gesture || !this.input.captureKeys) return;
          contact.gesture = "mine";
          this.pressButton(0);
        }, 300);
      } else if (action === "jump" || action === "sneak") {
        this.input.pressKey(action === "jump" ? "Space" : "ShiftLeft");
      } else this.pressButton(action === "use" ? 2 : 0);
    });
    el.addEventListener("pointermove", (e) => {
      const c = this.contacts.get(action);
      if (!c || c.id !== e.pointerId) return;
      if (action === "stick") this.moveStick(e);
      if (action !== "aim") return;
      const dx = e.clientX - c.x, dy = e.clientY - c.y;
      if (!c.gesture && Math.hypot(dx, dy) < 8) return;
      c.gesture ??= "look";
      this.input.mouseDX += dx * 2.4;
      this.input.mouseDY += dy * 2.4;
      c.x = e.clientX;
      c.y = e.clientY;
    });
    const finish = (e: PointerEvent) => {
      if (this.contacts.get(action)?.id === e.pointerId) this.release(action, e.type === "pointerup");
    };
    el.addEventListener("pointerup", finish);
    el.addEventListener("pointercancel", finish);
    el.addEventListener("lostpointercapture", finish);
  }

  private moveStick(e: PointerEvent) {
    const r = this.stick.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2;
    const y = e.clientY - r.top - r.height / 2;
    const radius = r.width * 0.34;
    const distance = Math.hypot(x, y);
    const scale = distance < 5 ? 0 : 1 / Math.max(distance, radius);
    this.input.stickX = x * scale;
    this.input.stickY = y * scale;
    this.thumb.style.transform = `translate(${x * scale * radius}px,${y * scale * radius}px)`;
  }

  private pressButton(button: number) {
    this.input.buttons.add(button);
    this.input.clicked.add(button);
  }

  private release(action: Action, tap = false) {
    const c = this.contacts.get(action)!;
    this.contacts.delete(action);
    c.target.classList.remove("is-pressed");
    clearTimeout(c.timer);
    if (action === "stick") {
      this.thumb.style.transform = "";
      this.input.stickX = this.input.stickY = 0;
    } else if (action === "jump" || action === "sneak") {
      this.input.keys.delete(action === "jump" ? "Space" : "ShiftLeft");
    } else if (action === "use") this.input.buttons.delete(2);
    else if (action === "aim" && !c.gesture && tap && this.input.captureKeys) this.input.clicked.add(2);
    if (!this.contacts.has("attack") && this.contacts.get("aim")?.gesture !== "mine") this.input.buttons.delete(0);
  }

  reset() {
    for (const action of this.contacts.keys()) this.release(action);
    if (this.input.touchMode) this.input.endFrame();
  }
}
