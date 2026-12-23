import { useState } from "react";
import xp from "../../../assets/images/previews/xp.webp";
import game from "../../../assets/images/previews/blockvale.webp";
import react from "../../../assets/icons/skills/react.webp";
import three from "../../../assets/icons/skills/three.webp";
import github from "../../../assets/icons/skills/github.webp";
import folder from "../../../assets/icons/apps/recycle-bin/my-documents.webp";
import viewer from "../../../assets/icons/apps/imageviewer.webp";
import go from "../../../assets/icons/apps/adressbar/Go.webp";
import back from "../../../assets/icons/ui/window-controls/Back.webp";
import next from "../../../assets/icons/ui/window-controls/Forward.webp";
import "../../../styles/desktop/apps/explorer.css";

const repo = "https://github.com/Nothka/AngeloLucaciXP";
const selectedWork = [
  {
    id: "xp", title: "AngeloLucaci XP", image: xp, icon: react,
    caption: "A React desktop with draggable windows, working text editors and a customizable XP theme.",
    tech: ["React", "Vite", "CSS"], repoUrl: repo,
  },
  {
    id: "blockvale", title: "Blockvale", image: game, icon: three,
    caption: "A 3D voxel sandbox with procedural worlds, multiplayer, crafting and local saves.",
    tech: ["TypeScript", "Three.js"], repoUrl: repo,
  },
];

export default function ProjectExplorer({ projects, images, launch, showDesktop, social }) {
  const items = [...selectedWork, ...projects.map(item => ({ ...item, image: images[item.id] }))];
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState(false);
  const [zoom, setZoom] = useState(false);
  const selected = items[index];

  function move(direction) {
    let i = index;
    do {
      i = (i + direction + items.length) % items.length;
    } while (viewing && !items[i].image);
    setIndex(i);
    setZoom(false);
  }

  function preview() {
    if (!selected.image) return;
    setViewing(true);
    setZoom(false);
  }

  return <div className="project-explorer" onKeyDown={event => {
    if (event.key === "Escape") setViewing(false);
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  }}>
    <div className="window-toolbar">
      <div className="window-nav">
        <button className="window-nav-btn" onClick={() => move(-1)}><img src={back} alt="" />Previous</button>
        <button className="window-nav-btn" onClick={() => move(1)}><img src={next} alt="" />Next</button>
        {viewing ?
          <button className="window-nav-btn" onClick={() => setViewing(false)}><img src={folder} alt="" />Folder</button> :
          <button className="window-nav-btn" disabled={!selected.image} onClick={preview}><img src={viewer} alt="" />Preview</button>}
      </div>
      <button className="window-nav-btn social-switch" onClick={social}>Social view</button>
    </div>
    <div className="window-address">
      <span className="address-label">Address</span>
      <div className="address-bar"><img src={folder} alt="" />My Computer&nbsp; › &nbsp;My Projects</div>
    </div>
    {viewing ? (
      <div className="picture-viewer">
        <button className={zoom ? "zoomed" : ""} onClick={() => setZoom(!zoom)} aria-label="Toggle zoom">
          <img key={selected.id} src={selected.image} alt={selected.title} />
        </button>
        <div>
          <button className="xp-action" onClick={() => setZoom(!zoom)}>{zoom ? "Fit to window" : "Actual size"}</button>
          <button className="xp-action" onClick={() => setViewing(false)}>Close preview</button>
        </div>
      </div>
    ) : (
      <div className="project-folder">
        <aside>
          <section>
            <h3>Project tasks</h3>
            <div className="project-tasks">
              {selected.image && <button onClick={preview}><img src={viewer} alt="" />View screenshot</button>}
              {selected.id === "xp" && <button onClick={showDesktop}><img src={go} alt="" />Show desktop</button>}
              {selected.id === "blockvale" && <button onClick={() => launch("blockvale")}><img src={go} alt="" />Play Blockvale</button>}
              {selected.liveUrl && <a href={selected.liveUrl} target="_blank" rel="noreferrer"><img src={go} alt="" />Live demo</a>}
              {selected.repoUrl && <a href={selected.repoUrl} target="_blank" rel="noreferrer"><img src={github} alt="" />Source code</a>}
              {!selected.image && <button onClick={() => launch("contact")}><img src={go} alt="" />Ask about this project</button>}
            </div>
          </section>
          <section aria-live="polite">
            <h3>Details</h3>
            <div className="project-details">
              <strong>{selected.title}</strong>
              <p>{selected.caption}</p>
              <span>{selected.icon && <img src={selected.icon} alt="" />}{selected.tech.join(" · ")}</span>
            </div>
          </section>
        </aside>
        <div className="project-files">
          {items.map((item, i) => <button key={item.id} aria-pressed={i === index}
            onClick={() => setIndex(i)} onDoubleClick={() => { if (item.image) preview(); }}>
            <span className="file-thumb">
              {item.image ? <img src={item.image} alt="" /> :
                <span className="client-cover"><img src={folder} alt="" />Client work</span>}
            </span>
            <span className="file-name">{item.title}</span>
          </button>)}
        </div>
      </div>
    )}
    <div className="project-status">
      <span>{viewing ? "Picture and Fax Viewer" : items.length + " objects"}</span>
      {selected.title}
    </div>
  </div>;
}
