import { useState } from "react";
import { utilities, wallpapers } from "../utilities";
import MediaPlayer from "./MediaPlayer";
import logo from "../../../assets/logos/xp-logo.webp";
import avatar from "../../../assets/logos/login-avatar.webp";
import folder from "../../../assets/icons/apps/recycle-bin/my-documents.webp";

function Display({ settings, apply, preview, close }) {
  const [draft, setDraft] = useState(settings);
  const select = (name, title, list) => (
    <label>{title}
      <select value={draft[name]} onChange={e => setDraft({ ...draft, [name]: e.target.value })}>
        {list.map(item => <option key={item}>{item}</option>)}
      </select>
    </label>
  );
  return <div className="display-options">
    <div className="monitor-preview" data-theme={draft.theme}
      style={{ backgroundImage: wallpapers[draft.wallpaper] }}>
      <span>My Computer</span>
    </div>
    {select("theme", "Color scheme", ["Blue", "Olive", "Silver"])}
    {select("wallpaper", "Desktop background", Object.keys(wallpapers))}
    {select("crt", "CRT effect", ["Off", "Subtle", "Classic"])}
    <label>Screen saver
      <select value={draft.idle} onChange={e => setDraft({ ...draft, idle: Number(e.target.value) })}>
        {[0, 1, 5, 10, 15].map(n => <option key={n} value={n}>{n ? `After ${n} min` : "None"}</option>)}
      </select>
    </label>
    <div className="utility-actions">
      <button className="xp-action" onClick={preview}>Preview</button>
      <button className="xp-action" onClick={() => { apply(draft); close(); }}>OK</button>
      <button className="xp-action" onClick={close}>Cancel</button>
      <button className="xp-action" onClick={() => apply(draft)}>Apply</button>
    </div>
  </div>;
}

function Tasks({ windows, switchTo, end }) {
  const [selection, select] = useState(null);
  const target = windows.find(w => w.id === selection);
  return <>
    <h3>Applications</h3>
    <div className="task-table">
      {windows.map(w => <button key={w.id} aria-pressed={selection === w.id}
        onClick={() => select(w.id)} onDoubleClick={() => switchTo(w.id)}>
        <img src={w.icon} alt="" />{w.title}<span>{w.minimized ? "Minimized" : "Running"}</span>
      </button>)}
    </div>
    <div className="utility-actions">
      <button className="xp-action" disabled={!target} onClick={() => switchTo(selection)}>Switch To</button>
      <button className="xp-action" disabled={!target} onClick={() => end(target)}>End Task</button>
    </div>
  </>;
}

const drives = [
  ["about", "Experience (C:)", "Work history and skills"],
  ["projects", "Projects (D:)", "Websites, games and experiments"],
  ["resume", "Qualifications (E:)", "Education and résumé"],
];
export default function Utilities({ title, launch, ...options }) {
  if (title === utilities.display.title) return <Display {...options} />;
  if (title === utilities.taskmgr.title) return <Tasks {...options} />;
  if (title === utilities.wmplayer.title) return <MediaPlayer />;
  if (title === utilities.computer.title) return <>
    <h3>Hard Disk Drives</h3>
    <div className="xp-drives">
      {drives.map(([key, name, description]) => <button key={key} onClick={() => launch(key)}>
        <img src={folder} alt="" /><span><b>{name}</b>{description}</span>
      </button>)}
    </div>
    <div className="utility-actions">
      <button className="xp-action" onClick={() => launch("system")}>System Properties</button>
      <button className="xp-action" onClick={() => launch("display")}>Display Properties</button>
    </div>
  </>;
  if (title === utilities.system.title) return <>
    <h3>General</h3>
    <div className="system-info">
      <img src={avatar} alt="" />
      <div><h2>Angelo Lucaci</h2>Senior Frontend Developer<br />Arad, Romania</div>
      <img src={logo} alt="" />
      <div><b>Development environment</b><p>Vue.js, React, JavaScript, Three.js and REST APIs</p>
        <b>Experience</b><p>Aumovio · Frontend development<br />Continental Automotive · Software testing and validation</p>
        <b>Education</b><p>BSc in Systems Engineering, 2022</p></div>
    </div>
    <button className="xp-action" onClick={() => launch("resume")}>View résumé</button>
  </>;
  return <div className="xp-assistant">
    <div className="folder-friend"><img src={folder} alt="" /></div>
    <h2>What would you like to do?</h2>
    {[["projects", "Explore Angelo’s projects"], ["resume", "Read the résumé"],
      ["contact", "Write to Angelo"], ["display", "Customize the desktop"],
      ["help", "See all Run commands"]].map(([key, label]) =>
      <button className="xp-action" key={key} onClick={() => launch(key)}>{label}</button>)}
  </div>;
}
