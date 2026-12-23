import monitor from "../../assets/icons/apps/recycle-bin/desktop.webp";
import display from "../../assets/icons/apps/imageviewer.webp";
import system from "../../assets/icons/apps/about.webp";
import folder from "../../assets/icons/apps/recycle-bin/my-documents.webp";
import music from "../../assets/icons/ui/greentriangle.webp";
import tasks from "../../assets/icons/apps/Recent.webp";
import bliss from "../../assets/images/backgrounds/xp-wallpaper.webp";

export const utilities = {
  computer: { title: "My Computer", icon: monitor },
  display: { title: "Display Properties", icon: display },
  system: { title: "System Properties", icon: system },
  taskmgr: { title: "Task Manager", icon: tasks },
  wmplayer: { title: "Windows Media Player", icon: music },
  assistant: { title: "Desktop Assistant", icon: folder },
};

export const wallpapers = {
  Bliss: `url("${bliss}")`,
  Twilight: `linear-gradient(#0e175d99, #873c7c40 50%, #031448aa), url("${bliss}")`,
  "Royal blue": "radial-gradient(ellipse at 30% 20%, #5b9dde, #2753a1 70%, #153e87)",
  "Classic teal": "linear-gradient(#008080, #008080)",
};
const defaults = { theme: "Blue", wallpaper: "Bliss", crt: "Subtle", idle: 5 };
export function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("xp-display"));
    if (Object.hasOwn(wallpapers, saved?.wallpaper)) return { ...defaults, ...saved };
  } catch { /* Storage is optional. */ }
  return defaults;
}
