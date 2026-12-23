import { utilities } from "../../utilities";
// src/components/desktop/taskbar/startmenu/StartMenu.jsx
import React from "react";
import MenuList from "./MenuList"; // For the right-side list
import PinnedList from "./PinnedList"; // For the left-side pinned programs
import StartMenuFooter from "./StartMenuFooter";
import StartMenuHeader from "./StartMenuHeader";
import aboutMeIcon from "../../../../assets/icons/apps/about.webp";
import resumeIcon from "../../../../assets/icons/apps/Pdf.webp";
import myProjectsIcon from "../../../../assets/icons/apps/recycle-bin/my-documents.webp";
import contactMeIcon from "../../../../assets/icons/apps/contact.webp";
import instagramIcon from "../../../../assets/icons/apps/instagram.jpeg";
import githubIcon from "../../../../assets/icons/apps/github.webp";
import linkedinIcon from "../../../../assets/icons/apps/linkedin.webp";
import commandpromptIcon from "../../../../assets/icons/apps/commandprompt.webp";
import notepadIcon from "../../../../assets/icons/apps/recentlyused/notepad.webp";
import wordpadIcon from "../../../../assets/icons/apps/wordpad.webp";
import feedbackIcon from "../../../../assets/icons/apps/feedback.png";
import blockvaleIcon from "../../../../assets/icons/apps/blockvale.svg";
import "../../../../styles/desktop/taskbar/startmenu/startmenu.css";

const allProgramsItems = [
  ...Object.entries(utilities).map(([key, app]) => ({ key, title: app.title, iconSrc: app.icon })),
  { key: "about", title: "About Me", iconSrc: aboutMeIcon },
  { key: "resume", title: "My Resume", iconSrc: resumeIcon },
  { key: "projects", title: "My Projects", iconSrc: myProjectsIcon },
  { key: "contact", title: "Contact Me", iconSrc: contactMeIcon },
  { key: "instagram", title: "Instagram", iconSrc: instagramIcon },
  { key: "github", title: "Github", iconSrc: githubIcon },
  { key: "linkedin", title: "LinkedIn", iconSrc: linkedinIcon },
  { key: "notepad", title: "Notepad", iconSrc: notepadIcon },
  { key: "wordpad", title: "WordPad", iconSrc: wordpadIcon },
  { key: "feedback", title: "Feedback", iconSrc: feedbackIcon },
  { key: "command-prompt", title: "Command Prompt", iconSrc: commandpromptIcon },
  { key: "blockvale", title: "Blockvale", iconSrc: blockvaleIcon },
];

const StartMenu = ({ isOpen, openApp, closeMenu, onLogOff, onShutdown, onOpenRunDialog }) => {
  // Render nothing if the menu is not open
  if (!isOpen) return null;

  return (
    <div className="start-menu">
      <StartMenuHeader />

      <div className="start-menu-body">
        {/* 1. Left Column: Pinned Programs & Separator */}
        <div className="start-menu-left">
          <PinnedList openApp={openApp} closeMenu={closeMenu} />
          <button className="start-menu-all-programs" type="button" onClick={e => e.currentTarget.focus()}>
            <span className="start-menu-all-programs-text">
              All <span className="start-menu-all-programs-accelerator">P</span>rograms
            </span>
          </button>
          <div className="all-programs-menu">
            {allProgramsItems.map((item) => (
              <button
                key={item.key}
                className="all-programs-menu-item"
                onClick={() => {
                  if (openApp && item.title) {
                    openApp(item.title, item.iconSrc);
                  }
                  if (closeMenu) {
                    closeMenu();
                  }
                }}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  className="all-programs-menu-icon"
                  draggable="false"
                />
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 2. Right Column: System Links */}
        <div className="start-menu-right">
          <MenuList
            openApp={openApp}
            closeMenu={closeMenu}
            onOpenRunDialog={onOpenRunDialog}
          />
        </div>
      </div>

      {/* 3. Footer: Log Off/Shut Down */}
      <StartMenuFooter onLogOff={onLogOff} onShutdown={onShutdown} closeMenu={closeMenu} />
    </div>
  );
};

export default StartMenu;
