import React, { useCallback, useEffect, useRef, useState } from "react";
import { readSettings, utilities, wallpapers } from "./utilities";
import WindowFrame from "./Window";
import Utilities from "./apps/Utilities";
import ScreenOverlay from "./ScreenOverlay";
import startupSound from "../../assets/audio/xp-startup.wav";
import balloonSound from "../../assets/audio/balloon.mp3";
import Taskbar from "../desktop/taskbar/Taskbar";
import WelcomeToast from "./WelcomeToast";
import MyProjectWindow from "./apps/MyProjectWindow";
import CommandPromptWindow from "./CommandPromptWindow";
import LinkedInWindow from "./apps/linkedin";
import InstagramWindow from "./apps/instagram";
import GitHubWindow from "./apps/github";
import MyResumeWindow from "./apps/MyResumeWindow";
import ContactMeWindow from "./apps/contactme";
import AboutMeWindow from "./apps/aboutme";
import YahooWindow from "./apps/yahoo/yahoo";
import myProjectsIcon from "../../assets/icons/apps/recycle-bin/my-documents.webp";
import resumeIcon from "../../assets/icons/apps/Pdf.webp";
import aboutMeIcon from "../../assets/icons/apps/about.webp";
import contactIcon from "../../assets/icons/apps/contact.webp";
import instagramIcon from "../../assets/icons/apps/instagram.jpeg";
import githubIcon from "../../assets/icons/apps/github.webp";
import linkedinIcon from "../../assets/icons/apps/linkedin.webp";
import commandPromptIcon from "../../assets/icons/apps/commandprompt.webp";
import yahooIcon from "../../assets/icons/apps/recentlyused/yahoo.jpeg";
import notepadIcon from "../../assets/icons/apps/recentlyused/notepad.webp";
import wordpadIcon from "../../assets/icons/apps/wordpad.webp";
import feedbackIcon from "../../assets/icons/apps/feedback.png";
import recycleBinEmptyIcon from "../../assets/icons/apps/recycle-bin/recycle-bin-empty.webp";
import recycleBinFullIcon from "../../assets/icons/apps/recycle-bin/recycle-bin-full.webp";
import DesktopIcons from "./DesktopIcons";
import ContextMenu from "./ContextMenu";
import ShutdownModal from "../login/ShutdownModal";
import RunDialog from "./RunDialog";
import shutdownSound from "../../assets/audio/windows-shutdown.mp3";
import NotepadWindow from "./apps/NotepadWindow";
import WordPadWindow from "./apps/WordPadWindow";
import FeedbackWindow from "./apps/FeedbackWindow";
import RecycleBinWindow from "./apps/RecycleBinWindow";
import BlockvaleWindow from "./apps/BlockvaleWindow";
import blockvaleIcon from "../../assets/icons/apps/blockvale.svg";
import "../../styles/desktop/desktop-icons.css";
import { getDesktopPoint } from "./utils/desktopTransform";

const formatTimeWithPeriod = (date) =>
  date
    .toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\u202f/g, " "); 

let windowIdCounter = 0;
const taskbarHeight = () => window.matchMedia("(max-width: 768px), (pointer: coarse) and (max-height: 500px)").matches ? 38 : 30;
const RUN_COMMANDS_TEXT = [
  "Windows XP Run Commands (Portfolio Edition)",
  "",
  "Apps",
  "about / about me / aboutme / winver      Open About Me",
  "resume / cv                               Open My Resume",
  "projects / portfolio / iexplore           Open My Projects",
  "contact / contact me / contactme          Open Contact Me",
  "linkedin                                  Open LinkedIn",
  "instagram                                 Open Instagram",
  "github / git                              Open Github",
  "cmd / command / command prompt            Open Command Prompt",
  "yahoo / yahoo messenger / ymail           Open Yahoo Messenger",
  "notepad                                   Open Notepad",
  "wordpad / write                           Open WordPad",
  "feedback / review / guestbook             Open Website Feedback",
  "recycle / recycle bin / bin               Open Recycle Bin",
  "blockvale / game / play                   Play Blockvale",
  "help / commands                           Open this file in Notepad",
  "readme / read me                          Open desktop ReadMe file",
  "",
  "System",
  "computer / system                         My Computer or System Properties",
  "display                                   Customize your desktop",
  "taskmgr                                   Manage open applications",
  "assistant                                 Get help navigating",
  "wmplayer                                  Play local audio",
  "shutdown / restart                        Trigger Shut Down flow",
  "logoff / log off                          Return to login screen",
  "",
  "Web",
  "https://... or www....                    Open URL in new tab",
  "",
  "Tip: Press Ctrl+R (or Cmd+R on Mac) to open Run.",
].join("\n");
const DESKTOP_README_TEXT = [
  "ReadMe.txt",
  "",
  "Welcome to Angelo's Windows XP Desktop Portfolio.",
  "",
  "Quick start:",
  "1. Press Ctrl+R (Cmd+R on Mac) to open Run.",
  "2. Type commands like notepad, wordpad, about, projects, or yahoo.",
  "3. Use help in Run to open the full command list.",
  "",
  "Tips:",
  "- Notepad supports save/open in your browser storage.",
  "- WordPad supports rich text formatting controls.",
  "- Feedback saves ratings and comments in Firebase Firestore.",
  "- Drag desktop icons onto Recycle Bin to move them there.",
  "- Double-click an icon, tap it on a touchscreen or press Enter.",
  "- Open Display Properties in Start to change the theme and screen saver.",
  "- Find Task Manager and Desktop Assistant under All Programs.",
  "- Blockvale is a voxel sandbox game: build, mine and craft.",
].join("\n");
const RUN_APP_ALIASES = {
  ...utilities,
  about: { title: "About Me", icon: aboutMeIcon },
  "about me": { title: "About Me", icon: aboutMeIcon },
  aboutme: { title: "About Me", icon: aboutMeIcon },
  winver: { title: "About Me", icon: aboutMeIcon },
  resume: { title: "My Resume", icon: resumeIcon },
  cv: { title: "My Resume", icon: resumeIcon },
  projects: { title: "My Projects", icon: myProjectsIcon },
  portfolio: { title: "My Projects", icon: myProjectsIcon },
  iexplore: { title: "My Projects", icon: myProjectsIcon },
  contact: { title: "Contact Me", icon: contactIcon },
  "contact me": { title: "Contact Me", icon: contactIcon },
  contactme: { title: "Contact Me", icon: contactIcon },
  linkedin: { title: "LinkedIn", icon: linkedinIcon },
  instagram: { title: "Instagram", icon: instagramIcon },
  github: { title: "Github", icon: githubIcon },
  git: { title: "Github", icon: githubIcon },
  cmd: { title: "Command Prompt", icon: commandPromptIcon },
  command: { title: "Command Prompt", icon: commandPromptIcon },
  "command prompt": { title: "Command Prompt", icon: commandPromptIcon },
  commandprompt: { title: "Command Prompt", icon: commandPromptIcon },
  yahoo: { title: "Yahoo Messenger", icon: yahooIcon },
  "yahoo messenger": { title: "Yahoo Messenger", icon: yahooIcon },
  ymail: { title: "Yahoo Messenger", icon: yahooIcon },
  notepad: { title: "Notepad", icon: notepadIcon },
  wordpad: { title: "WordPad", icon: wordpadIcon },
  "word pad": { title: "WordPad", icon: wordpadIcon },
  write: { title: "WordPad", icon: wordpadIcon },
  feedback: { title: "Feedback", icon: feedbackIcon },
  review: { title: "Feedback", icon: feedbackIcon },
  reviews: { title: "Feedback", icon: feedbackIcon },
  guestbook: { title: "Feedback", icon: feedbackIcon },
  recycle: { title: "Recycle Bin", icon: recycleBinEmptyIcon },
  "recycle bin": { title: "Recycle Bin", icon: recycleBinEmptyIcon },
  bin: { title: "Recycle Bin", icon: recycleBinEmptyIcon },
  blockvale: { title: "Blockvale", icon: blockvaleIcon },
  game: { title: "Blockvale", icon: blockvaleIcon },
  play: { title: "Blockvale", icon: blockvaleIcon },
};
const RUN_SPECIAL_ALIASES = {
  help: "commands",
  commands: "commands",
  readme: "readme",
  "read me": "readme",
};
const RUN_SYSTEM_ALIASES = {
  shutdown: "shutdown",
  restart: "shutdown",
  logoff: "logoff",
  "log off": "logoff",
};
const URL_COMMAND_PATTERN = /^(https?:\/\/|www\.)/i;
const DESKTOP_ICON_ORDER = [
  "about",
  "resume",
  "projects",
  "contact",
  "yahoo",
  "feedback",
  "blockvale",
  "readme",
  "computer",
  "recycle-bin",
];
const DESKTOP_ICON_START_X = 10;
const DESKTOP_ICON_START_Y = 12;
const DESKTOP_ICON_VERTICAL_SPACING = 82;
const DESKTOP_ICON_HORIZONTAL_SPACING = 96;
// Rough "file type" ranking so Arrange Icons By > Type groups the way XP does:
// folders/system objects first, then programs, then plain documents.
const DESKTOP_ICON_TYPE_RANK = {
  "recycle-bin": 0,
  readme: 2,
};

const createInitialDesktopItems = () =>
  [
    { id: "about", label: "About Me", icon: aboutMeIcon, appTitle: "About Me", appIcon: aboutMeIcon },
    { id: "resume", label: "My Resume", icon: resumeIcon, appTitle: "My Resume", appIcon: resumeIcon },
    { id: "projects", label: "My Projects", icon: myProjectsIcon, appTitle: "My Projects", appIcon: myProjectsIcon },
    { id: "contact", label: "Contact Me", icon: contactIcon, appTitle: "Contact Me", appIcon: contactIcon },
    { id: "yahoo", label: "Yahoo Messenger", icon: yahooIcon, appTitle: "Yahoo Messenger", appIcon: yahooIcon },
    { id: "feedback", label: "Feedback", icon: feedbackIcon, appTitle: "Feedback", appIcon: feedbackIcon },
    { id: "blockvale", label: "Blockvale", icon: blockvaleIcon, appTitle: "Blockvale", appIcon: blockvaleIcon },
    { id: "computer", label: "My Computer", icon: utilities.computer.icon },
    { id: "readme", label: "ReadMe", icon: notepadIcon, action: "open-readme" },
    {
      id: "recycle-bin",
      label: "Recycle Bin",
      icon: recycleBinEmptyIcon,
      appTitle: "Recycle Bin",
      appIcon: recycleBinEmptyIcon,
      action: "open-recycle-bin",
      isRecycleBin: true,
    },
  ].map((item, index, all) => {
    // Wrap into a new column when the viewport is too short for one long one.
    const usableHeight =
      typeof window === "undefined"
        ? all.length * DESKTOP_ICON_VERTICAL_SPACING
        : window.innerHeight - taskbarHeight() - DESKTOP_ICON_START_Y;
    const perColumn = Math.max(1, Math.floor(usableHeight / DESKTOP_ICON_VERTICAL_SPACING));
    return {
      ...item,
      position: {
        x: DESKTOP_ICON_START_X + Math.floor(index / perColumn) * DESKTOP_ICON_HORIZONTAL_SPACING,
        y: DESKTOP_ICON_START_Y + (index % perColumn) * DESKTOP_ICON_VERTICAL_SPACING,
      },
    };
  });

const sortDesktopItems = (items) =>
  [...items].sort((a, b) => DESKTOP_ICON_ORDER.indexOf(a.id) - DESKTOP_ICON_ORDER.indexOf(b.id));

const Desktop = ({ onLogOff, onShutdown }) => {
  const [settings, setSettings] = useState(readSettings);
  const [overlay, setOverlay] = useState(null);
  const applySettings = (value) => {
    setSettings(value);
    try { localStorage.setItem("xp-display", JSON.stringify(value)); } catch { /* Session only */ }
  };
  const [time, setTime] = useState("");
  const [showWelcome, setShowWelcome] = useState(false);
  const [shouldPlayBalloon, setShouldPlayBalloon] = useState(false);
  const balloonAudioRef = useRef(null);
  const [windows, setWindows] = useState([]);
  const [activeWindowId, setActiveWindowId] = useState(null);
  const [nextZIndex, setNextZIndex] = useState(100);
  const [yahooConversationEntries, setYahooConversationEntries] = useState([]);
  const yahooConversationApiRef = useRef(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionStart, setSelectionStart] = useState(null);
  const [selectionEnd, setSelectionEnd] = useState(null);
  const [isRunDialogOpen, setIsRunDialogOpen] = useState(false);
  const [notepadLaunchRequest, setNotepadLaunchRequest] = useState({
    id: 0,
    document: null,
    forceDiscard: false,
  });
  const [desktopItems, setDesktopItems] = useState(() => createInitialDesktopItems());
  const [recycleBinItems, setRecycleBinItems] = useState([]);
  const [contextMenu, setContextMenu] = useState(null);
  const [isTurnOffDialogOpen, setIsTurnOffDialogOpen] = useState(false);
  const [iconRefreshKey, setIconRefreshKey] = useState(0);
  const [isAutoArrange, setIsAutoArrange] = useState(false);
  const [isAlignToGrid, setIsAlignToGrid] = useState(true);
  const desktopRef = useRef(null);
  const [desktopMetrics, setDesktopMetrics] = useState(() => ({
    scale: 1,
    width: window.innerWidth,
    height: window.innerHeight,
    offsetX: 0,
    offsetY: 0,
  }));

  useEffect(() => {
    const updateMetrics = () => {
      if (typeof window === "undefined") return;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const baseWidth = viewportWidth;
      const baseHeight = viewportHeight;
      const scale = 1;
      const centerOffsetX = 0;
      const centerOffsetY = 0;
      setDesktopMetrics({
        scale,
        width: baseWidth,
        height: baseHeight,
        offsetX: centerOffsetX,
        offsetY: centerOffsetY,
      });
    };
    updateMetrics();
    window.addEventListener("resize", updateMetrics);
    return () => window.removeEventListener("resize", updateMetrics);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__desktopTransform = {
      scale: desktopMetrics.scale,
      offsetX: desktopMetrics.offsetX,
      offsetY: desktopMetrics.offsetY,
    };
  }, [desktopMetrics]);

  const getTopmostWindowId = (windowList) => {
    const topmost = windowList.reduce((current, window) => {
      if (window.minimized) return current;
      if (!current || window.zIndex > current.zIndex) return window;
      return current;
    }, null);
    return topmost ? topmost.id : null;
  };

  const openWindow = (label, icon) => {
    const newWindowId = `window-${windowIdCounter++}`;
    const newWindow = {
      id: newWindowId, // Unique ID
      title: label,
      icon: icon, // You can add an icon property here if needed
      content: <div>{label} Content</div>, // Placeholder content
      zIndex: nextZIndex,
      minimized: false,
      maximized: false,
    };
    setWindows((prevWindows) => [...prevWindows, newWindow]);
    setNextZIndex(nextZIndex + 1);
    setActiveWindowId(newWindowId);
  };

  const closeWindow = (id) => {
    setWindows((prevWindows) => {
      const nextWindows = prevWindows.filter((window) => window.id !== id);
      if (activeWindowId === id) {
        setActiveWindowId(getTopmostWindowId(nextWindows));
      }
      return nextWindows;
    });
  };

  const minimizeWindow = (id) => {
    setWindows((prevWindows) => {
      const nextWindows = prevWindows.map((window) =>
        window.id === id ? { ...window, minimized: !window.minimized } : window
      );
      const targetWindow = nextWindows.find((window) => window.id === id);
      if (targetWindow?.minimized) {
        if (activeWindowId === id) {
          setActiveWindowId(getTopmostWindowId(nextWindows));
        }
      } else {
        setActiveWindowId(id);
      }
      return nextWindows;
    });
  };

  const maximizeWindow = (id) => {
    setWindows((prevWindows) =>
      prevWindows.map((window) =>
        window.id === id ? { ...window, maximized: !window.maximized, minimized: false } : window
      )
    );
  };

  const bringToFront = (id) => {
    setWindows((prevWindows) =>
      prevWindows.map((window) =>
        window.id === id ? { ...window, zIndex: nextZIndex, minimized: false } : window
      )
    );
    setNextZIndex(nextZIndex + 1);
    setActiveWindowId(id);
  };

  const openApp = (label, icon) => {
    setShowWelcome(false);
    const existingWindow = windows.find((win) => win.title === label);
    if (existingWindow) {
      bringToFront(existingWindow.id);
    } else {
      openWindow(label, icon);
    }
  };

  const launch = (key) => {
    if (key === "help") return openCommandsInNotepad();
    const app = RUN_APP_ALIASES[key];
    openApp(app.title, app.icon);
  };

  // Use each app's own close request so editors can prompt and the game can save.
  const endTask = (task) => {
    const button = desktopRef.current.querySelector(`[data-task="${task.id}"] .window-btn.close`);
    if (!button) return closeWindow(task.id);
    button.click();
  };

  const handleConversationTaskbarClick = (conversationId) => {
    const conversation = yahooConversationEntries.find((entry) => entry.id === conversationId);
    if (!conversation) return;
    const api = yahooConversationApiRef.current;
    if (!api) return;
    if (conversation.minimized) {
      api.restoreConversation?.(conversationId);
      return;
    }
    if (conversation.isActive) {
      api.minimizeConversation?.(conversationId);
      return;
    }
    api.focusConversation?.(conversationId);
  };

  const handleYahooConversationApiReady = useCallback((api) => {
    yahooConversationApiRef.current = api;
  }, []);
  const openRunDialog = useCallback(() => {
    setIsRunDialogOpen(true);
  }, []);
  const closeRunDialog = useCallback(() => {
    setIsRunDialogOpen(false);
  }, []);
  const openNotepadDocument = (name, content, forceDiscard = false) => {
    openApp("Notepad", notepadIcon);
    setNotepadLaunchRequest((prev) => ({
      id: prev.id + 1,
      document: {
        name,
        content,
      },
      forceDiscard,
    }));
  };
  const openCommandsInNotepad = () => {
    openNotepadDocument("Commands.txt", RUN_COMMANDS_TEXT, false);
  };
  const openReadmeInNotepad = () => {
    openNotepadDocument("ReadMe.txt", DESKTOP_README_TEXT, false);
  };

  const openRecycleBin = () => {
    openApp("Recycle Bin", recycleBinItems.length ? recycleBinFullIcon : recycleBinEmptyIcon);
  };

  const openDesktopItem = (item) => {
    if (!item) return;
    if (item.action === "open-readme") {
      openReadmeInNotepad();
      return;
    }
    if (item.action === "open-recycle-bin") {
      openRecycleBin();
      return;
    }
    if (item.appTitle) {
      openApp(item.appTitle, item.appIcon || item.icon);
      return;
    }
    openApp(item.label, item.icon);
  };

  // Reflow icons top-to-bottom, wrapping into a new column when the desktop
  // runs out of vertical room — the same fill order Explorer uses.
  const layoutIconsInColumns = useCallback(
    (items) => {
      const usableHeight = Math.max(
        DESKTOP_ICON_VERTICAL_SPACING,
        desktopMetrics.height - taskbarHeight() - DESKTOP_ICON_START_Y
      );
      const perColumn = Math.max(1, Math.floor(usableHeight / DESKTOP_ICON_VERTICAL_SPACING));
      return items.map((item, index) => ({
        ...item,
        position: {
          x: DESKTOP_ICON_START_X + Math.floor(index / perColumn) * DESKTOP_ICON_HORIZONTAL_SPACING,
          y: DESKTOP_ICON_START_Y + (index % perColumn) * DESKTOP_ICON_VERTICAL_SPACING,
        },
      }));
    },
    [desktopMetrics.height]
  );

  const snapToGrid = useCallback(
    (position) => ({
      x:
        DESKTOP_ICON_START_X +
        Math.round((position.x - DESKTOP_ICON_START_X) / DESKTOP_ICON_HORIZONTAL_SPACING) *
          DESKTOP_ICON_HORIZONTAL_SPACING,
      y:
        DESKTOP_ICON_START_Y +
        Math.round((position.y - DESKTOP_ICON_START_Y) / DESKTOP_ICON_VERTICAL_SPACING) *
          DESKTOP_ICON_VERTICAL_SPACING,
    }),
    []
  );

  useEffect(() => {
    setDesktopItems(items => {
      const clipped = items.some(({ position }) => position.y + 80 > desktopMetrics.height - taskbarHeight() ||
        position.x + 94 > desktopMetrics.width);
      return clipped || isAutoArrange ? layoutIconsInColumns(items) : items;
    });
  }, [desktopMetrics, layoutIconsInColumns, isAutoArrange]);

  const arrangeIconsBy = (mode) => {
    setDesktopItems((previousIcons) => {
      const sorted = [...previousIcons].sort((a, b) => {
        if (mode === "type") {
          const rankA = DESKTOP_ICON_TYPE_RANK[a.id] ?? 1;
          const rankB = DESKTOP_ICON_TYPE_RANK[b.id] ?? 1;
          if (rankA !== rankB) return rankA - rankB;
        }
        return a.label.localeCompare(b.label);
      });
      return layoutIconsInColumns(sorted);
    });
  };

  const toggleAutoArrange = () => {
    setIsAutoArrange((previous) => {
      const next = !previous;
      if (next) {
        setDesktopItems((previousIcons) =>
          layoutIconsInColumns(sortDesktopItems(previousIcons))
        );
      }
      return next;
    });
  };

  const toggleAlignToGrid = () => {
    setIsAlignToGrid((previous) => {
      const next = !previous;
      if (next) {
        setDesktopItems((previousIcons) =>
          previousIcons.map((item) => ({
            ...item,
            position: snapToGrid(item.position ?? { x: DESKTOP_ICON_START_X, y: DESKTOP_ICON_START_Y }),
          }))
        );
      }
      return next;
    });
  };

  // Remounts the icon layer so it visibly repaints, like pressing F5 on the shell.
  const refreshDesktop = () => {
    setIconRefreshKey((previous) => previous + 1);
  };

  const moveDesktopItem = (iconId, position) => {
    if (!iconId || !position) return;
    // Auto Arrange pins icons to the grid flow, so a free drop is ignored.
    if (isAutoArrange) return;
    const nextPosition = isAlignToGrid ? snapToGrid(position) : position;
    setDesktopItems((previousIcons) =>
      previousIcons.map((item) =>
        item.id === iconId
          ? {
              ...item,
              position: nextPosition,
            }
          : item
      )
    );
  };

  /*
   * Accepts one id or a whole selection. Both state updates are issued from
   * the handler rather than nesting setRecycleBinItems inside the
   * setDesktopItems updater, which would fire a second time under StrictMode.
   */
  const moveDesktopIconToRecycleBin = (iconIds) => {
    const ids = (Array.isArray(iconIds) ? iconIds : [iconIds]).filter(Boolean);
    if (!ids.length) return;

    // The Recycle Bin itself cannot be thrown away.
    const targets = desktopItems.filter(
      (item) => ids.includes(item.id) && !item.isRecycleBin
    );
    if (!targets.length) return;

    const targetIds = new Set(targets.map((item) => item.id));
    const deletedAt = Date.now();

    setDesktopItems((previousIcons) => previousIcons.filter((item) => !targetIds.has(item.id)));
    setRecycleBinItems((previousBinItems) => {
      const additions = targets
        .filter((target) => !previousBinItems.some((item) => item.id === target.id))
        .map((target) => ({ ...target, deletedAt }));
      return additions.length ? [...additions, ...previousBinItems] : previousBinItems;
    });
  };

  const restoreDesktopIconFromRecycleBin = (iconId) => {
    setRecycleBinItems((previousBinItems) => {
      const restoredIcon = previousBinItems.find((item) => item.id === iconId) || null;
      if (!restoredIcon) return previousBinItems;

      setDesktopItems((previousIcons) => {
        if (previousIcons.some((item) => item.id === restoredIcon.id)) return previousIcons;
        const cleanIcon = { ...restoredIcon };
        delete cleanIcon.deletedAt;
        return sortDesktopItems([...previousIcons, cleanIcon]);
      });

      return previousBinItems.filter((item) => item.id !== iconId);
    });
  };

  const emptyRecycleBin = () => {
    setRecycleBinItems([]);
  };

  const desktopItemsWithRecycleState = desktopItems.map((item) =>
    item.isRecycleBin
      ? {
          ...item,
          icon: recycleBinItems.length ? recycleBinFullIcon : recycleBinEmptyIcon,
          appIcon: recycleBinItems.length ? recycleBinFullIcon : recycleBinEmptyIcon,
        }
      : item
  );

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  /*
   * XP desaturates and dims the whole desktop behind the Turn Off dialog, so
   * Shut Down opens this first rather than powering off on the spot. The
   * shutdown sound belongs to the confirmed action, not to opening the dialog.
   */
  const requestTurnOff = useCallback(() => {
    setContextMenu(null);
    setIsTurnOffDialogOpen(true);
  }, []);

  const cancelTurnOff = useCallback(() => setIsTurnOffDialogOpen(false), []);

  const confirmTurnOff = useCallback(() => {
    setIsTurnOffDialogOpen(false);
    const audio = new Audio(shutdownSound);
    audio.volume = 0.9;
    audio.play().catch(() => {});
    onShutdown?.();
  }, [onShutdown]);

  const openDesktopContextMenu = (event) => {
    if (event.target?.closest?.(".window")) return;
    if (event.target?.closest?.(".taskbar")) return;
    if (event.target?.closest?.(".icon")) return;
    if (event.target?.closest?.(".xp-context-menu")) return;
    event.preventDefault();
    setActiveWindowId(null);
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          id: "arrange",
          label: "Arrange Icons By",
          submenu: [
            { id: "arrange-name", label: "Name", onSelect: () => arrangeIconsBy("name") },
            { id: "arrange-type", label: "Type", onSelect: () => arrangeIconsBy("type") },
            { id: "arrange-sep", separator: true },
            {
              id: "arrange-auto",
              label: "Auto Arrange",
              checked: isAutoArrange,
              onSelect: toggleAutoArrange,
            },
            {
              id: "arrange-grid",
              label: "Align to Grid",
              checked: isAlignToGrid,
              onSelect: toggleAlignToGrid,
            },
          ],
        },
        { id: "refresh", label: "Refresh", onSelect: refreshDesktop },
        { id: "sep-1", separator: true },
        { id: "paste", label: "Paste", disabled: true },
        { id: "paste-shortcut", label: "Paste Shortcut", disabled: true },
        { id: "sep-2", separator: true },
        {
          id: "new",
          label: "New",
          submenu: [
            { id: "new-folder", label: "Folder", disabled: true },
            { id: "new-sep", separator: true },
            {
              id: "new-text",
              label: "Text Document",
              onSelect: () => openNotepadDocument("New Text Document.txt", "", true),
            },
          ],
        },
        { id: "sep-3", separator: true },
        { id: "properties", label: "Properties", onSelect: () => launch("display") },
      ],
    });
  };

  const openIconContextMenu = (item, point, selectedIds) => {
    setActiveWindowId(null);
    const isRecycleBin = Boolean(item.isRecycleBin);
    // Everything the menu acts on: the whole selection when the clicked icon
    // is part of one, otherwise just that icon.
    const targetIds = selectedIds?.length ? selectedIds : [item.id];
    const targets = desktopItems.filter((entry) => targetIds.includes(entry.id));
    const deletableCount = targets.filter((entry) => !entry.isRecycleBin).length;
    const items = isRecycleBin
      ? [
          { id: "open", label: "Open", bold: true, onSelect: () => openDesktopItem(item) },
          { id: "explore", label: "Explore", disabled: true },
          { id: "sep-1", separator: true },
          {
            id: "empty-bin",
            label: "Empty Recycle Bin",
            disabled: recycleBinItems.length === 0,
            onSelect: emptyRecycleBin,
          },
          { id: "sep-2", separator: true },
          { id: "create-shortcut", label: "Create Shortcut", disabled: true },
          { id: "rename", label: "Rename", disabled: true },
          { id: "sep-3", separator: true },
          { id: "properties", label: "Properties", disabled: true },
        ]
      : [
          {
            id: "open",
            label: "Open",
            bold: true,
            onSelect: () => targets.forEach((entry) => openDesktopItem(entry)),
          },
          { id: "sep-1", separator: true },
          { id: "cut", label: "Cut", disabled: true },
          { id: "copy", label: "Copy", disabled: true },
          { id: "sep-2", separator: true },
          {
            id: "create-shortcut",
            label: "Create Shortcut",
            disabled: true,
          },
          {
            id: "delete",
            label: "Delete",
            disabled: deletableCount === 0,
            onSelect: () => moveDesktopIconToRecycleBin(targetIds),
          },
          { id: "rename", label: "Rename", disabled: true },
          { id: "sep-3", separator: true },
          { id: "properties", label: "Properties", disabled: true },
        ];
    setContextMenu({ x: point.x, y: point.y, items });
  };

  const executeRunCommand = (rawCommand) => {
    const typedValue = rawCommand.trim();
    if (!typedValue) {
      return {
        success: false,
        message: "Type the name of a program, folder, document, or Internet resource.",
      };
    }

    const normalized = typedValue.toLowerCase().replace(/\s+/g, " ");
    if (normalized === "bsod") {
      setOverlay("bluescreen");
      return { success: true };
    }
    const normalizedNoExe = normalized.replace(/\.exe$/, "");
    const firstToken = normalizedNoExe.split(" ")[0].replace(/\.exe$/, "");
    const candidates = [normalized, normalizedNoExe, firstToken];

    for (const key of candidates) {
      const specialAction = RUN_SPECIAL_ALIASES[key];
      if (!specialAction) continue;
      if (specialAction === "commands") {
        openCommandsInNotepad();
      } else if (specialAction === "readme") {
        openReadmeInNotepad();
      }
      return { success: true };
    }

    for (const key of candidates) {
      const targetApp = RUN_APP_ALIASES[key];
      if (!targetApp) continue;
      openApp(targetApp.title, targetApp.icon);
      return { success: true };
    }

    for (const key of candidates) {
      const systemAction = RUN_SYSTEM_ALIASES[key];
      if (!systemAction) continue;
      if (systemAction === "shutdown") {
        onShutdown?.();
      } else if (systemAction === "logoff") {
        onLogOff?.();
      }
      return { success: true };
    }

    if (URL_COMMAND_PATTERN.test(typedValue)) {
      const url = /^https?:\/\//i.test(typedValue) ? typedValue : `https://${typedValue}`;
      window.open(url, "_blank", "noopener,noreferrer");
      return { success: true };
    }

    return {
      success: false,
      message: `Windows cannot find "${typedValue}". Make sure you typed the name correctly, and then try again.`,
    };
  };


  useEffect(() => {
    const updateTime = () => {
      setTime(formatTimeWithPeriod(new Date()));
    };
    updateTime();
    const id = setInterval(updateTime, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const audio = new Audio(startupSound);
    audio.volume = 0.8;
    audio.play().catch(() => {});
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (desktopRef.current?.querySelector(".window, .start-menu, .xp-context-menu")) return;
      setShowWelcome(true);
      setShouldPlayBalloon(true);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!showWelcome) return;
    const timeout = setTimeout(() => setShowWelcome(false), 7000);
    return () => clearTimeout(timeout);
  }, [showWelcome]);

  useEffect(() => {
    const audio = new Audio(balloonSound);
    audio.volume = 0.9;
    balloonAudioRef.current = audio;
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }, []);

  useEffect(() => {
    if (showWelcome && shouldPlayBalloon && balloonAudioRef.current) {
      balloonAudioRef.current.currentTime = 0;
      balloonAudioRef.current.play().catch(() => {});
      setShouldPlayBalloon(false);
    }
  }, [showWelcome, shouldPlayBalloon]);

  useEffect(() => {
    const handleRunShortcut = (event) => {
      const key = event.key?.toLowerCase();
      const isRunShortcut = key === "r" && (event.metaKey || event.ctrlKey) && !event.altKey;
      if (!isRunShortcut) return;
      event.preventDefault();
      event.stopPropagation();
      setIsRunDialogOpen(true);
    };

    window.addEventListener("keydown", handleRunShortcut, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleRunShortcut, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (!isSelecting) return;

    const handleMouseMove = (event) => {
      const { x, y } = getDesktopPoint(event);
      const clampedX = Math.min(Math.max(0, x), desktopMetrics.width);
      const clampedY = Math.min(Math.max(0, y), desktopMetrics.height);
      setSelectionEnd({ x: clampedX, y: clampedY });
    };

    const handleMouseUp = () => {
      setIsSelecting(false);
      setSelectionStart(null);
      setSelectionEnd(null);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isSelecting, desktopMetrics.height, desktopMetrics.width]);

  useEffect(() => {
    const recycleIcon = recycleBinItems.length ? recycleBinFullIcon : recycleBinEmptyIcon;
    setWindows((previousWindows) =>
      previousWindows.map((window) =>
        window.title === "Recycle Bin" ? { ...window, icon: recycleIcon } : window
      )
    );
  }, [recycleBinItems.length]);

  const handleDesktopMouseDown = (event) => {
    if (event.target.closest(".taskbar-start, .icon, .window")) setShowWelcome(false);
    if (event.target.closest(".welcome-toast, .xp-context-menu")) return;
    if (event.button !== 0) return;
    if (isRunDialogOpen) return;
    if (event.target?.closest?.(".window")) return;
    setActiveWindowId(null);
    if (event.target?.closest?.(".taskbar")) return;
    if (event.target?.closest?.(".icon")) return;
    const { x, y } = getDesktopPoint(event);
    const clampedX = Math.min(Math.max(0, x), desktopMetrics.width);
    const clampedY = Math.min(Math.max(0, y), desktopMetrics.height);
    setSelectionStart({ x: clampedX, y: clampedY });
    setSelectionEnd({ x: clampedX, y: clampedY });
    setIsSelecting(true);
    event.preventDefault();
  };

  const selectionRectClient =
    selectionStart && selectionEnd
      ? {
          left:
            Math.min(selectionStart.x, selectionEnd.x) * desktopMetrics.scale +
            desktopMetrics.offsetX,
          top:
            Math.min(selectionStart.y, selectionEnd.y) * desktopMetrics.scale +
            desktopMetrics.offsetY,
          right:
            Math.max(selectionStart.x, selectionEnd.x) * desktopMetrics.scale +
            desktopMetrics.offsetX,
          bottom:
            Math.max(selectionStart.y, selectionEnd.y) * desktopMetrics.scale +
            desktopMetrics.offsetY,
          width:
            Math.abs(selectionEnd.x - selectionStart.x) * desktopMetrics.scale,
          height:
            Math.abs(selectionEnd.y - selectionStart.y) * desktopMetrics.scale,
        }
      : null;
  const desktopRect = selectionRectClient ? desktopRef.current?.getBoundingClientRect() : null;
  const selectionRect =
    selectionRectClient && desktopRect
      ? {
          left: Math.min(selectionStart.x, selectionEnd.x),
          top: Math.min(selectionStart.y, selectionEnd.y),
          width: Math.abs(selectionEnd.x - selectionStart.x),
          height: Math.abs(selectionEnd.y - selectionStart.y),
        }
      : null;

  return (
    <div
      className="desktop-viewport"
      data-theme={settings.theme}
      data-crt={settings.crt}
      style={{ backgroundImage: wallpapers[settings.wallpaper] }}
    >
      <div
        className={`desktop-body ${isTurnOffDialogOpen ? "is-turning-off" : ""}`}
        style={{
          backgroundImage: wallpapers[settings.wallpaper],
          width: desktopMetrics.width,
          height: desktopMetrics.height,
          transform: "none",
          transformOrigin: "top left",
        }}
        onMouseDown={handleDesktopMouseDown}
        onContextMenu={openDesktopContextMenu}
      >
        <div className="desktop" ref={desktopRef}>
        <DesktopIcons
          key={iconRefreshKey}
          items={desktopItemsWithRecycleState}
          onOpenItem={openDesktopItem}
          onMoveToRecycleBin={moveDesktopIconToRecycleBin}
          onMoveItem={moveDesktopItem}
          onIconContextMenu={openIconContextMenu}
          selectionRect={selectionRectClient}
          isSelecting={isSelecting}
        />
        {selectionRect && (selectionRect.width > 2 || selectionRect.height > 2) ? (
          <div
            className="desktop-selection-rect"
            style={{
              left: selectionRect.left,
              top: selectionRect.top,
              width: selectionRect.width,
              height: selectionRect.height,
            }}
          />
        ) : null}

        {windows.map((window) => {
          const isYahoo = window.title === "Yahoo Messenger" || window.title === "Yahoo";
          // The game keeps running (paused) while minimised instead of unmounting.
          const isBlockvale = window.title === "Blockvale";
          const utility = Object.values(utilities).some(app => app.title === window.title);
          const content = utility ? (
            <WindowFrame app={window} active={window.id === activeWindowId}
              focus={() => bringToFront(window.id)} minimize={() => minimizeWindow(window.id)}
              close={() => closeWindow(window.id)}>
              <Utilities title={window.title} settings={settings} apply={applySettings}
                preview={() => setOverlay("saver")} close={() => closeWindow(window.id)}
                launch={launch} windows={windows} switchTo={bringToFront} end={endTask} />
            </WindowFrame>
          ) : window.title === "My Projects" ? (
            <MyProjectWindow
              launch={launch}
              showDesktop={() => {
                setWindows(items => items.map(item => ({ ...item, minimized: true })));
                setActiveWindowId(null);
              }}
              key={window.id}
              windowId={window.id}
              title={window.title}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
            >
              {window.content}
            </MyProjectWindow>
          ) : window.title === "Command Prompt" ? (
            <CommandPromptWindow
              key={window.id}
              windowId={window.id}
              title={window.title}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
            >
              {window.content}
            </CommandPromptWindow>
          ) : window.title === "Notepad" ? (
            <NotepadWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              launchRequest={notepadLaunchRequest}
              onOpenCommands={openCommandsInNotepad}
            />
          ) : window.title === "WordPad" ? (
            <WordPadWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
            />
          ) : window.title === "Feedback" ? (
            <FeedbackWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
            />
          ) : isBlockvale ? (
            <BlockvaleWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              isMinimized={window.minimized}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
            />
          ) : window.title === "Recycle Bin" ? (
            <RecycleBinWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              items={recycleBinItems}
              onRestoreItem={restoreDesktopIconFromRecycleBin}
              onEmptyBin={emptyRecycleBin}
            />
          ) : window.title === "LinkedIn" ? (
            <LinkedInWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMouseDown={bringToFront}
            />
          ) : window.title === "Instagram" ? (
            <InstagramWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMouseDown={bringToFront}
            />
          ) : window.title === "Github" ? (
            <GitHubWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMouseDown={bringToFront}
            />
          ) : isYahoo ? (
            <YahooWindow
              key={window.id}
              windowId={window.id}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              isMinimized={window.minimized}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              onConversationListChange={setYahooConversationEntries}
              onConversationApiReady={handleYahooConversationApiReady}
            />
          ) : window.title === "My Resume" ? (
            <MyResumeWindow
              key={window.id}
              windowId={window.id}
              title={window.title}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              onOpenContact={() => openApp("Contact Me", contactIcon)}
            />
          ) : window.title === "About Me" ? (
            <AboutMeWindow
              key={window.id}
              windowId={window.id}
              title={window.title}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              onOpenLinkedIn={() => openApp("LinkedIn", linkedinIcon)}
              onOpenGithub={() => openApp("Github", githubIcon)}
              onOpenInstagram={() => openApp("Instagram", instagramIcon)}
              onOpenResume={() => openApp("My Resume", resumeIcon)}
              onOpenProjects={() => openApp("My Projects", myProjectsIcon)}
            />
          ) : window.title === "Contact Me" ? (
            <ContactMeWindow
              key={window.id}
              windowId={window.id}
              title={window.title}
              zIndex={window.zIndex}
              isActive={window.id === activeWindowId}
              onClose={() => closeWindow(window.id)}
              onMinimize={minimizeWindow}
              onMaximize={maximizeWindow}
              onMouseDown={bringToFront}
              onOpenLinkedIn={() => openApp("LinkedIn", linkedinIcon)}
            />
          ) : (
            <div
              key={window.id}
              style={{
                position: "absolute",
                top: "100px",
                left: "100px",
                zIndex: window.zIndex,
                background: "white",
                padding: "20px",
                border: "1px solid gray",
                color: "black",
              }}
              onMouseDown={() => bringToFront(window.id)}
            >
              <h3>{window.title}</h3>
              {window.content}
              <button onClick={() => closeWindow(window.id)}>Close</button>
            </div>
          );
          return (
            <div key={window.id} data-task={window.id}
              style={{ display: window.minimized && !isYahoo && !isBlockvale ? "none" : "contents" }}>
              {content}
            </div>
          );
        })}

        {showWelcome ? (
          <WelcomeToast
            onClose={() => setShowWelcome(false)}
            onOpenAbout={() => openApp("About Me", aboutMeIcon)}
            onOpenProjects={() => openApp("My Projects", myProjectsIcon)}
          />
        ) : null}
        <RunDialog
          isOpen={isRunDialogOpen}
          onClose={closeRunDialog}
          onRun={executeRunCommand}
        />
        {contextMenu ? (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            items={contextMenu.items}
            onClose={closeContextMenu}
          />
        ) : null}

          <Taskbar
            time={time}
            onToggleWelcome={() => setShowWelcome((prev) => !prev)}
            windows={windows}
            onMinimize={minimizeWindow}
            onMaximize={maximizeWindow}
            onBringToFront={bringToFront}
            openApp={openApp}
            extraApps={yahooConversationEntries}
            onExtraAppClick={handleConversationTaskbarClick}
            onLogOff={onLogOff}
            onShutdown={requestTurnOff}
            onOpenRunDialog={openRunDialog}
          />
        </div>
      </div>

      {/*
        Rendered outside .desktop-body on purpose: that element carries the
        wallpaper and the grayscale filter, and a filtered ancestor would both
        desaturate this dialog and become the containing block for its fixed
        positioning.
      */}
      <ScreenOverlay mode={overlay} setMode={setOverlay}
        minutes={windows.some(w => w.title === "Blockvale" && !w.minimized) ? 0 : settings.idle} />
      {isTurnOffDialogOpen ? (
        <ShutdownModal
          productName="AngeloLucaci XP"
          onClose={cancelTurnOff}
          onRestart={confirmTurnOff}
          onShutDown={confirmTurnOff}
        />
      ) : null}
    </div>
  );
};

export default Desktop;
