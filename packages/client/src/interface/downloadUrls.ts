/** Download and outbound links (download page, in-app download bar) */
export const APP_VERSION = "1.4.0";

const RELEASES = "https://github.com/Gangio-App/desktop/releases";

export const DOWNLOAD_URLS = {
  windows: `${RELEASES}/latest/download/gangio-desktop-setup.exe`,
  // no DMG is published yet, so macOS users pick a build from the release page
  macos: `${RELEASES}/latest`,
  ios: "https://testflight.apple.com/join/4EqcbpG8",
  signup: "/login/create",
  login: "/login",
  donate: "https://buymeacoffee.com/korybantes",
  bluesky: "https://bsky.app/profile/gangio.pro",
  github: "https://github.com/Gangio-App",
  releases: RELEASES,
};
