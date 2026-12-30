// ============================================================
//  IBEX Technologies — site content
//  Everything a visitor reads lives in this file.
//  To plug in a site later, paste its address into `url`.
//  An empty url shows "Launching soon" in the dock panel.
// ============================================================

export const SITE = {
  company: 'IBEX Technologies',
  legal: 'IBEX Tech LLC',
  mission: 'We make cool games, apps, and tools.',
  about:
    'IBEX Technologies is an independent studio that builds things people actually want to play with. Every world in this system is something we made or something we are making.',
  // Add an email address to turn on the "Open a channel" button.
  contactEmail: 'ibextechllc@gmail.com',
  // Topics offered in the Comms Beacon inquiry form.
  inquiryTopics: ['A game', 'An app', 'Smart glasses or wearables', 'A tool or AI agent', 'Something else'],
  // Optional: a form service endpoint (for example a Formspree URL like
  // 'https://formspree.io/f/xxxxxxx'). When set, the form posts there and the
  // message lands in your inbox directly. When empty, the form opens the
  // visitor's email app with the message already written to contactEmail.
  inquiryEndpoint: '',
  // Optional extra links shown at the comms beacon, e.g. { label: 'GitHub', url: 'https://github.com/...' }
  links: [],
};

// Sectors are the three big planets. Positions are in world units (x, z).
export const SECTORS = [
  {
    id: 'games',
    name: 'Games',
    title: 'The Games Nebula',
    color: '#ff7a45',
    position: [-380, -420],
    blurb: 'Worlds you can play. Browser games built to pull you back for one more round.',
  },
  {
    id: 'apps',
    name: 'Apps',
    title: 'App Archipelago',
    color: '#43e6c8',
    position: [380, -420],
    blurb: 'Software with a pulse. Apps that give you a home base for your work and your agents.',
  },
  {
    id: 'tools',
    name: 'Tools',
    title: 'The Tool Forge',
    color: '#9b7bff',
    position: [0, -760],
    blurb: 'Gear for builders. Utilities and agent tech that make the other two sectors possible.',
  },
];

// Portfolio worlds. `model` picks the 3D look:
//   'rocky' | 'jungle' | 'road' | 'station' | 'network' | 'glasses' | 'hangar'
// status: 'live' | 'dev' | 'soon'
export const PROJECTS = [
  {
    id: 'axioms-end',
    sector: 'games',
    name: "Axiom's End",
    tagline: 'A space-revenge idle game',
    description:
      'Mine the void, upgrade your arsenal, and take back the stars. An idle game that keeps working while you are away.',
    status: 'live',
    url: 'https://axioms-end.pplx.app',
    tags: ['Idle', 'Browser', 'Sci-fi'],
    model: 'rocky',
  },
  {
    id: 'the-wild-web',
    sector: 'games',
    name: 'The Wild Web',
    tagline: 'A browser survival game',
    description:
      'Scavenge, build, and outlast the wild in a survival game that runs right in your browser. No download required.',
    status: 'live',
    url: 'https://thewildweb.pplx.app',
    tags: ['Survival', 'Browser'],
    model: 'jungle',
  },
  {
    id: 'rust-bound',
    sector: 'games',
    name: 'Rust Bound',
    tagline: 'A driving survival game',
    description:
      'A first-person road trip about keeping a terrible car alive. Bolt it together, feed it fluids, decorate it badly, and see how far you get, solo or with a friend.',
    status: 'live',
    url: 'https://rustbound.pplx.app',
    tags: ['Driving', 'Survival', 'Co-op', 'Browser'],
    model: 'road',
  },
  {
    id: 'classified-game',
    sector: 'games',
    name: 'Classified Game',
    tagline: 'Something is being built in here',
    description: 'A new game is in the hangar. The doors open when it is ready to fly.',
    status: 'soon',
    url: '',
    tags: ['Coming soon'],
    model: 'hangar',
  },
  {
    id: 'craftnet',
    sector: 'apps',
    name: 'CraftNet',
    tagline: 'A command station for AI agents',
    description:
      'A home base for building and running AI agents, with a personal dossier that remembers who you are and what you are working on.',
    status: 'dev',
    url: '',
    tags: ['Web app', 'AI agents'],
    model: 'station',
  },
  {
    id: 'smart-glasses',
    sector: 'apps',
    name: 'Smart Glasses Apps',
    tagline: 'Hands-free quoting for Meta smart glasses',
    description:
      'Wearable apps for people in the field doing inspections. Paired with off-device AI, they help you consult with clients, draft contracts, and build quotes on the spot from what the glasses see and hear.',
    status: 'dev',
    url: '',
    tags: ['Meta smart glasses', 'Wearables', 'AI', 'Field quotes'],
    model: 'glasses',
  },
  {
    id: 'classified-app',
    sector: 'apps',
    name: 'Classified App',
    tagline: 'Docking soon',
    description: 'The next app is being assembled in this bay. Check back soon.',
    status: 'soon',
    url: '',
    tags: ['Coming soon'],
    model: 'hangar',
  },
  {
    id: 'classified-tool',
    sector: 'tools',
    name: 'Classified Tool',
    tagline: 'On the workbench',
    description: 'A new tool is on the forge. It ships when it is sharp enough.',
    status: 'soon',
    url: '',
    tags: ['Coming soon'],
    model: 'hangar',
  },
];

export const STATUS_LABEL = { live: 'Live', dev: 'In development', soon: 'In the hangar' };
