import React from "react";
import BrandPanel from "../login/BrandPanel";
import { fullName, userProfile } from "../login/User/UserProfile";

const BootScreen = ({ onSkip }) => {
  return (
    <div className="boot-body">
      <div className="boot-screen">
        <BrandPanel
          className="boot-brand"
          name={fullName}
          role={userProfile.role}
          xpSuffix={userProfile.xpSuffix}
          showInstructions={false}
        />

        <div className="boot-bar" role="progressbar" aria-label="Loading">
          <div className="boot-bar-track">
            <div className="boot-bar-fill" aria-hidden="true">
              <span className="boot-bar-block" />
              <span className="boot-bar-block" />
              <span className="boot-bar-block" />
            </div>
          </div>
        </div>
      </div>
      <button className="boot-footnote" onClick={onSkip}>
        <span className="boot-key">Press Enter to skip</span>
        <span className="boot-touch">Tap to skip</span>
      </button>
    </div>
  );
};

export default BootScreen;
