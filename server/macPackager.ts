import fs from "fs";
import path from "path";
import zlib from "zlib";

interface ZipEntry {
  name: string;
  content: Buffer;
  executable?: boolean;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const uncompressed = entry.content;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const crc = crc32(uncompressed);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // Unix + ZIP 2.0
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    const unixMode = entry.executable ? 0o100755 : 0o100644;
    centralHeader.writeUInt32LE((unixMode << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function sanitizeTargetUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // fallback below
  }
  return "http://localhost:3000";
}

export function buildMacOSVenturaPack(
  rawAppUrl: string,
  projectRoot: string
): Buffer {
  const appUrl = sanitizeTargetUrl(rawAppUrl);
  const iconPath = path.join(projectRoot, "public", "pwa-512x512.png");
  const iconBuffer = fs.existsSync(iconPath)
    ? fs.readFileSync(iconPath)
    : Buffer.alloc(0);

  const quickInstaller = `#!/bin/bash
set -e

APP_URL="${appUrl}"
APP_NAME="Ventura Stream"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="$HOME/Applications"
APP_BUNDLE="$TARGET_DIR/$APP_NAME.app"

echo "=================================================="
echo "  Installation de $APP_NAME pour macOS Ventura"
echo "=================================================="
echo ""

mkdir -p "$TARGET_DIR"
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources"

# Génère l'icône native macOS (.icns) depuis icon-512.png
if [ -f "$SCRIPT_DIR/icon-512.png" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  ICONSET_DIR="$(mktemp -d)/AppIcon.iconset"
  mkdir -p "$ICONSET_DIR"
  sips -z 16 16     "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_16x16.png" >/dev/null 2>&1
  sips -z 32 32     "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_16x16@2x.png" >/dev/null 2>&1
  sips -z 32 32     "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_32x32.png" >/dev/null 2>&1
  sips -z 64 64     "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_32x32@2x.png" >/dev/null 2>&1
  sips -z 128 128   "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_128x128.png" >/dev/null 2>&1
  sips -z 256 256   "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_128x128@2x.png" >/dev/null 2>&1
  sips -z 256 256   "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_256x256.png" >/dev/null 2>&1
  sips -z 512 512   "$SCRIPT_DIR/icon-512.png" --out "$ICONSET_DIR/icon_256x256@2x.png" >/dev/null 2>&1
  cp "$SCRIPT_DIR/icon-512.png" "$ICONSET_DIR/icon_512x512.png"
  iconutil -c icns "$ICONSET_DIR" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns" || true
  rm -rf "$(dirname "$ICONSET_DIR")"
fi

cat > "$APP_BUNDLE/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Ventura Stream</string>
  <key>CFBundleDisplayName</key>
  <string>Ventura Stream</string>
  <key>CFBundleIdentifier</key>
  <string>app.venturastream.macos</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleExecutable</key>
  <string>VenturaStream</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
EOF

cat > "$APP_BUNDLE/Contents/MacOS/VenturaStream" <<'LAUNCHER'
#!/bin/bash
URL="__APP_URL__"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL"
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="$URL"
elif [ -d "/Applications/Arc.app" ]; then
  open -a "Arc" "$URL"
else
  open "$URL"
fi
LAUNCHER

sed -i '' "s|__APP_URL__|$APP_URL|g" "$APP_BUNDLE/Contents/MacOS/VenturaStream"
chmod +x "$APP_BUNDLE/Contents/MacOS/VenturaStream"

echo "✓ Application créée : $APP_BUNDLE"
echo "✓ Vous pouvez la glisser dans votre Dock macOS Ventura !"
echo ""
open -R "$APP_BUNDLE"
open "$APP_BUNDLE"
`;

  const electronPackageJson = JSON.stringify(
    {
      name: "ventura-stream-macos",
      productName: "Ventura Stream",
      version: "1.0.0",
      description:
        "Application macOS Ventura en arrière-plan pour Ventura Stream (Gemini Live).",
      main: "main.cjs",
      scripts: {
        start: "electron .",
        "build:mac": "electron-builder --mac",
      },
      build: {
        appId: "app.venturastream.macos.electron",
        productName: "Ventura Stream",
        mac: {
          category: "public.app-category.productivity",
          icon: "../icon-512.png",
          target: ["dmg", "dir"],
          extendInfo: {
            NSMicrophoneUsageDescription:
              "Ventura Stream utilise votre microphone pour dialoguer à la voix avec Gemini.",
            NSScreenCaptureUsageDescription:
              "Ventura Stream observe votre écran pour décrire vos actions et vous débloquer.",
          },
        },
      },
      devDependencies: {
        electron: "^33.2.0",
        "electron-builder": "^25.1.8",
      },
    },
    null,
    2
  );

  const electronMainCjs = `const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  desktopCapturer,
  globalShortcut,
  nativeImage,
  session,
  shell,
} = require("electron");
const path = require("path");

const APP_URL = process.env.VENTURA_STREAM_URL || "${appUrl}";

let mainWindow = null;
let tray = null;
let isFloating = false;
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 380,
    minHeight: 240,
    title: "Ventura Stream",
    backgroundColor: "#0B0E14",
    titleBarStyle: "hiddenInset",
    vibrancy: "under-window",
    visualEffectState: "active",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });

  // Autorise automatiquement micro et capture d'écran dans l'app macOS
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === "media" || permission === "display-capture") {
      callback(true);
      return;
    }
    callback(true);
  });

  // Branche la capture d'écran native macOS Ventura (desktopCapturer)
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ["screen", "window"],
        thumbnailSize: { width: 320, height: 180 },
      });
      if (sources.length > 0) {
        callback({ video: sources[0] });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Fermer la fenêtre laisse l'app tourner en arrière-plan dans la barre des menus
  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function toggleFloatingMode() {
  if (!mainWindow) return;
  isFloating = !isFloating;
  if (isFloating) {
    mainWindow.setAlwaysOnTop(true, "floating");
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    mainWindow.setSize(420, 310, true);
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setSize(1320, 840, true);
  }
  mainWindow.show();
  mainWindow.focus();
  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: mainWindow && mainWindow.isVisible() ? "Masquer la fenêtre" : "Afficher Ventura Stream",
      accelerator: "CommandOrControl+Shift+G",
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) mainWindow.hide();
        else {
          mainWindow.show();
          mainWindow.focus();
        }
        updateTrayMenu();
      },
    },
    {
      label: isFloating ? "Revenir en grande fenêtre" : "Mode mini-fenêtre flottante (toujours visible)",
      click: toggleFloatingMode,
    },
    { type: "separator" },
    {
      label: "Recharger l'assistant",
      click: () => mainWindow && mainWindow.loadURL(APP_URL),
    },
    { type: "separator" },
    {
      label: "Quitter Ventura Stream",
      accelerator: "CommandOrControl+Q",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const iconPath = path.join(__dirname, "..", "icon-512.png");
  const img = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
  tray = new Tray(img);
  tray.setToolTip("Ventura Stream — Assistant Gemini en arrière-plan");
  tray.on("click", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) mainWindow.hide();
    else {
      mainWindow.show();
      mainWindow.focus();
    }
    updateTrayMenu();
  });
  updateTrayMenu();
}

app.whenReady().then(() => {
  createWindow();
  createTray();

  globalShortcut.register("CommandOrControl+Shift+G", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
    updateTrayMenu();
  });

  app.on("activate", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});
`;

  const launchElectronScript = `#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/electron"

if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js n'est pas installé sur ce Mac."
  echo "Utilisez plutôt 'Installer-Ventura-Stream.command' (aucune dépendance requise),"
  echo "ou installez Node.js depuis https://nodejs.org"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installation d'Electron pour macOS Ventura (première exécution)..."
  npm install
fi

echo "Lancement de Ventura Stream (icône disponible dans la barre des menus macOS)..."
npm start
`;

  const buildDmgScript = `#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/electron"

if ! command -v npm >/dev/null 2>&1; then
  echo "Installez Node.js depuis https://nodejs.org pour compiler le .dmg."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  npm install
fi

npm run build:mac
echo "✓ Application compilée dans : $SCRIPT_DIR/electron/dist"
open "$SCRIPT_DIR/electron/dist"
`;

  const readmeTxt = `VENTURA STREAM — APPLICATION MACOS VENTURA
==========================================

Ce dossier contient 2 façons d'installer Ventura Stream comme vraie application sur votre Mac :

OPTION 1 — INSTALLATION RAPIDE EN 3 SECONDES (Recommandée, sans Node.js)
------------------------------------------------------------------------
1. Faites Clic droit (ou Ctrl + Clic) sur : Installer-Ventura-Stream.command
2. Choisissez « Ouvrir » puis confirmez « Ouvrir » (sécurité macOS Gatekeeper).
3. L'application « Ventura Stream.app » est créée automatiquement dans votre dossier ~/Applications
   avec son icône macOS et s'ouvre directement dans une fenêtre dédiée (sans onglets Chrome).
4. Glissez « Ventura Stream.app » dans votre Dock pour la lancer en un clic.
5. Profitez du partage d'écran en direct et de la « Mini-fenêtre flottante » au-dessus de toutes vos apps !


OPTION 2 — APP NATIVE ELECTRON DANS LA BARRE DES MENUS (Arrière-plan + Raccourci ⌘⇧G)
--------------------------------------------------------------------------------------
Si Node.js est installé sur votre Mac :
1. Faites Clic droit -> « Ouvrir » sur : Lancer-App-Electron.command
2. Ventura Stream s'exécute avec une icône dans la barre des menus macOS en haut à droite.
   - Fermer la fenêtre laisse Gemini actif en arrière-plan.
   - Raccourci global partout sur macOS : ⌘ ⇧ G (afficher/masquer)
   - Menu barre des menus : « Mode mini-fenêtre flottante » (toujours au premier plan sur tous les bureaux).
3. Pour générer un fichier .dmg / .app autonome : lancez Construire-DMG-macOS.command.

URL configurée : ${appUrl}
`;

  const entries: ZipEntry[] = [
    {
      name: "Ventura-Stream-macOS/Installer-Ventura-Stream.command",
      content: Buffer.from(quickInstaller, "utf8"),
      executable: true,
    },
    {
      name: "Ventura-Stream-macOS/Lancer-App-Electron.command",
      content: Buffer.from(launchElectronScript, "utf8"),
      executable: true,
    },
    {
      name: "Ventura-Stream-macOS/Construire-DMG-macOS.command",
      content: Buffer.from(buildDmgScript, "utf8"),
      executable: true,
    },
    {
      name: "Ventura-Stream-macOS/LISEZ-MOI.txt",
      content: Buffer.from(readmeTxt, "utf8"),
    },
    {
      name: "Ventura-Stream-macOS/electron/package.json",
      content: Buffer.from(electronPackageJson, "utf8"),
    },
    {
      name: "Ventura-Stream-macOS/electron/main.cjs",
      content: Buffer.from(electronMainCjs, "utf8"),
    },
  ];

  if (iconBuffer.length > 0) {
    entries.push({
      name: "Ventura-Stream-macOS/icon-512.png",
      content: iconBuffer,
    });
  }

  return buildZip(entries);
}
