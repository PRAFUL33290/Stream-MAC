import type { TroubleshootingCard, VoiceOptionId } from "../types";

export const VOICE_OPTIONS: Array<{
  id: VoiceOptionId;
  label: string;
  character: string;
}> = [
  { id: "Aoede", label: "Aoede", character: "Voix posée et naturelle, idéale pour le guidage pas à pas" },
  { id: "Zephyr", label: "Zephyr", character: "Voix vive et fluide pour des réponses courtes et rythmées" },
  { id: "Kore", label: "Kore", character: "Voix claire et précise, adaptée aux explications techniques" },
  { id: "Puck", label: "Puck", character: "Voix dynamique et chaleureuse pour le travail quotidien" },
  { id: "Charon", label: "Charon", character: "Voix grave et calme pour une présence discrète en arrière-plan" },
];

export const BUILTIN_PLAYBOOKS: TroubleshootingCard[] = [
  {
    id: "ventura-force-quit",
    category: "Système",
    title: "Débloquer une application qui ne répond plus",
    symptom: "Le curseur tourne en boucle ou une fenêtre reste figée sur macOS Ventura.",
    steps: [
      "Appuyez sur ⌥ ⌘ ⎋ pour ouvrir la fenêtre « Forcer à quitter les applications ».",
      "Sélectionnez l'application marquée « Ne répond pas » dans la liste.",
      "Cliquez sur « Forcer à quitter » puis confirmez.",
      "Si le problème persiste, ouvrez le Moniteur d'activité via Spotlight (⌘ Espace) et quittez le processus bloqué.",
    ],
    shortcuts: [
      { keys: "⌥ ⌘ ⎋", action: "Forcer à quitter une application" },
      { keys: "⌘ Espace", action: "Ouvrir la recherche Spotlight" },
      { keys: "⌘ Q", action: "Quitter proprement l'application active" },
    ],
    origin: "builtin",
  },
  {
    id: "ventura-stage-manager",
    category: "Fenêtres",
    title: "Organiser ses fenêtres avec Stage Manager et Mission Control",
    symptom: "Vous perdez vos fenêtres ou souhaitez garder votre assistant visible à côté de votre travail.",
    steps: [
      "Ouvrez le Centre de contrôle dans la barre des menus en haut à droite.",
      "Activez ou désactivez « Stage Manager » selon que vous préférez des groupes de fenêtres ou un bureau libre.",
      "Glissez une fenêtre vers le bord gauche ou utilisez Mission Control (⌃ ↑) pour retrouver tous vos bureaux.",
      "Dans Ventura Stream, cliquez sur « Mini-fenêtre flottante » pour garder l'assistant au premier plan.",
    ],
    shortcuts: [
      { keys: "⌃ ↑", action: "Afficher Mission Control" },
      { keys: "⌘ Tab", action: "Basculer entre les applications ouvertes" },
      { keys: "⌘ `", action: "Basculer entre les fenêtres d'une même app" },
      { keys: "⌘ H", action: "Masquer l'application au premier plan" },
    ],
    origin: "builtin",
  },
  {
    id: "ventura-screen-permissions",
    category: "Capture",
    title: "Autoriser l'enregistrement d'écran et le micro dans Ventura",
    symptom: "Le navigateur affiche un écran noir ou refuse de capturer le micro ou l'écran.",
    steps: [
      "Ouvrez « Réglages Système » depuis le menu Pomme () en haut à gauche.",
      "Dans la barre latérale, sélectionnez « Confidentialité et sécurité ».",
      "Cliquez sur « Enregistrement de l'écran » puis activez l'interrupteur en face de votre navigateur.",
      "Répétez l'opération dans « Microphone », puis relancez le navigateur si macOS le demande.",
    ],
    shortcuts: [
      { keys: "⌘ ⇧ 5", action: "Ouvrir la barre de capture d'écran macOS" },
      { keys: "⌘ ⇧ 4", action: "Capturer une zone précise de l'écran" },
      { keys: "⌘ ⇧ 3", action: "Capturer tout l'écran" },
    ],
    origin: "builtin",
  },
  {
    id: "ventura-finder-paths",
    category: "Finder",
    title: "Afficher les fichiers cachés et le chemin complet dans Finder",
    symptom: "Impossible de trouver un dossier de configuration (.env, Bibliothèque) ou de copier un chemin.",
    steps: [
      "Cliquez dans une fenêtre Finder puis appuyez sur ⌘ ⇧ . pour révéler les fichiers masqués.",
      "Dans le menu « Présentation », activez « Afficher la barre du chemin d'accès ».",
      "Maintenez la touche Option (⌥) dans le menu « Aller » pour ouvrir le dossier Bibliothèque.",
      "Pour copier le chemin d'un fichier, faites un clic droit dessus en maintenant ⌥ puis choisissez « Copier en tant que nom de chemin ».",
    ],
    shortcuts: [
      { keys: "⌘ ⇧ .", action: "Afficher ou masquer les fichiers cachés" },
      { keys: "⌘ ⇧ G", action: "Aller directement à un dossier par son chemin" },
      { keys: "⌥ ⌘ C", action: "Copier le chemin complet du fichier sélectionné" },
    ],
    origin: "builtin",
  },
  {
    id: "ventura-network-reset",
    category: "Réseau",
    title: "Diagnostiquer un Wi-Fi lent ou une connexion bloquée",
    symptom: "Les pages ne chargent plus, le VPN reste bloqué ou la latence vocale augmente.",
    steps: [
      "Maintenez la touche Option (⌥) et cliquez sur l'icône Wi-Fi dans la barre des menus pour voir RSSI, canal et débit réel.",
      "Cliquez sur « Ouvrir Diagnostics sans fil » si le signal chute.",
      "Dans Réglages Système > Réseau, vérifiez qu'un ancien proxy ou VPN n'intercepte pas le trafic.",
      "Si besoin, désactivez puis réactivez le Wi-Fi et videz le cache DNS via Terminal.",
    ],
    shortcuts: [
      { keys: "⌥ + Clic Wi-Fi", action: "Afficher les détails avancés de la liaison Wi-Fi" },
      { keys: "⌘ R", action: "Actualiser la page ou la session courante" },
    ],
    origin: "builtin",
  },
  {
    id: "ventura-terminal-basics",
    category: "Terminal",
    title: "Commandes réflexes dans Terminal macOS Ventura",
    symptom: "Besoin de libérer un port occupé, copier une sortie ou interrompre un script bloqué.",
    steps: [
      "Appuyez sur ⌃ C dans le Terminal pour arrêter immédiatement une commande en cours.",
      "Utilisez `lsof -i :3000` pour voir quel processus occupe un port local.",
      "Ajoutez `| pbcopy` à la fin d'une commande pour copier directement son résultat dans le presse-papiers macOS.",
      "Utilisez `open .` pour ouvrir le dossier courant du Terminal dans une fenêtre Finder.",
    ],
    shortcuts: [
      { keys: "⌃ C", action: "Interrompre la commande en cours" },
      { keys: "⌘ K", action: "Effacer l'historique visuel du Terminal" },
      { keys: "⌃ R", action: "Rechercher dans l'historique des commandes" },
    ],
    origin: "builtin",
  },
];

export const QUICK_MACOS_SHORTCUTS: Array<{
  group: string;
  items: Array<{ keys: string; action: string }>;
}> = [
  {
    group: "Navigation & Fenêtres",
    items: [
      { keys: "⌘ Espace", action: "Spotlight (lancer une app ou chercher un fichier)" },
      { keys: "⌘ Tab", action: "Changer d'application active" },
      { keys: "⌃ ↑", action: "Mission Control (vue d'ensemble des espaces)" },
      { keys: "⌃ ⌘ F", action: "Basculer en plein écran" },
      { keys: "⌘ M", action: "Réduire la fenêtre active dans le Dock" },
    ],
  },
  {
    group: "Captures & Presse-papiers",
    items: [
      { keys: "⌘ ⇧ 5", action: "Outil complet de capture et enregistrement vidéo" },
      { keys: "⌘ ⇧ 4", action: "Capture d'une zone sélectionnée" },
      { keys: "⌃ ⌘ ⇧ 4", action: "Capturer une zone directement dans le presse-papiers" },
      { keys: "⌥ ⇧ ⌘ V", action: "Coller en adaptant le style de destination" },
    ],
  },
  {
    group: "Dépannage & Système",
    items: [
      { keys: "⌥ ⌘ ⎋", action: "Forcer à quitter une app figée" },
      { keys: "⌘ ,", action: "Ouvrir les réglages de l'application active" },
      { keys: "⌃ ⌘ Q", action: "Verrouiller immédiatement l'écran du Mac" },
      { keys: "⌘ ⇧ ?", action: "Rechercher directement dans les menus de l'app" },
    ],
  },
];
