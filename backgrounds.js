// Shared lists used by content.js, stats.js and popup.js.

// ---- Art from the Drunken Goddess Reflux wiki (wikily.gg) ----
// Loaded straight from the wiki, so it needs the internet and only works
// while the wiki keeps these files online.
var FS_WIKI_DIR = "https://media.wikily.gg/cb5e3e2e-4bf3-43d2-9a9e-17d32b26c228/2026-12-08/";
function fsWiki(file) { return FS_WIKI_DIR + file; }

var FS_ART = {
  logo: fsWiki("46c22a54-179a-4dff-b648-f2f4aaff058b-dgr-logo.webp"),
  cardback: fsWiki("69e7d080-4d5e-4165-9540-47f000d48a3b-dgr-ui-cardback.png"),
  keys: {
    silver:  fsWiki("5ef1e4e2-9857-40e5-9cff-a48b07a6a826-dgr-t-key-i-00-silverkey.webp"),
    gold:    fsWiki("3f1ccc56-f005-4a25-b28c-b0b48452c02b-dgr-t-key-i-01-goldkey.webp"),
    goddess: fsWiki("1038b6ca-80ea-4f68-b77c-8127f6e334d2-dgr-t-key-i-02-goddesskey.webp")
  },
  // the 12 drinks, in the game's menu order
  bottles: [
    ["Hellmouth",     "6cb2ddb0-16c9-41e5-b81e-134b773a8ba2-dgr-t-bottle-i-00-hellmouth-010.webp"],
    ["Hellquila",     "bedfcb0c-bc25-45ba-8453-7e7710cacc4b-dgr-t-bottle-i-00-hellquila-020.webp"],
    ["Water",         "58ba65f6-7607-4bcb-a594-99900199a647-dgr-t-bottle-i-01-water-030.webp"],
    ["Hellspirytus",  "5274a45e-e4bb-42bc-b391-00a49026ca66-dgr-t-bottle-i-01-hellspiritus-040.webp"],
    ["Lucifabsinthe", "d30fe2b8-dae5-4001-a061-6dd5876bad0f-dgr-t-bottle-i-01-lucifabsinthe-050.webp"],
    ["Belphemead",    "efc5f069-2166-4524-9695-0814eaadd9d0-dgr-t-bottle-i-01-belphemead-060.webp"],
    ["Asmoretto",     "8989b055-7e1f-4822-aa16-3d65b255e435-dgr-t-bottle-i-01-asmoretto-070.webp"],
    ["Satavodka",     "61ada014-70c1-4345-8ff1-6d40ed6b1424-dgr-t-bottle-i-01-satavodka-080.webp"],
    ["Mammotreau",    "80e6f267-a236-40ca-a457-a58600db3bef-dgr-t-bottle-i-01-mamontreau-090.webp"],
    ["Leviavit",      "1a93f5f0-2168-4b10-b94b-88cce30664c6-dgr-t-bottle-i-01-leviavit-100.webp"],
    ["Beelzebourbon", "4bd771f2-1baf-4e8d-9317-d21b5baddbf5-dgr-t-bottle-i-01-beelzebourbon-110.webp"],
    ["Astaquila",     "5ae0e4a0-ff9d-431d-a543-f06906a8114a-dgr-t-bottle-i-01-astarquila-120.webp"]
  ].map(([name, file]) => ({ name, url: fsWiki(file) })),
  // the soul wisps
  souls: [
    "947894c4-16f1-4796-b8a6-032dd4f1f6b1-dgr-t-ghost-a-02-passivenormal-menu-0001.webp",
    "01fa3fb4-709d-47d5-9b77-b1d09f7e5dc0-dgr-t-ghost-a-menu-0001.webp",
    "678c9a9d-10b3-4987-9cfb-e076e46164f9-dgr-t-ghost-a-02-passivespecial-menu-0001.webp",
    "c2d13420-b23a-4201-b8aa-0496e4cf2d38-dgr-t-ghost-a-01-specialtrick-100-menu-0001.webp",
    "3aad9081-03cb-471c-9618-e672fb2e17ce-dgr-t-ghost-a-01-specialtrick-110-menu-0001.webp"
  ].map(fsWiki),
  // Drunken Deception cards
  cards: [
    ["Check",           "8c56a500-2ce8-497c-8235-a599caa82e6d-dgr-t-card-i-00-check-010-level1.webp"],
    ["Two Hands",       "5c0f1169-7d3c-41b3-996f-744e1b143d89-dgr-t-card-i-00-twohand-020-level1.webp"],
    ["Cooldown",        "08ed67c2-0daf-4f2e-9b8f-476d919df699-dgr-t-card-i-01-cooldown-030-level1.webp"],
    ["Heaven or Hell",  "4f069988-81ff-4df8-ba6b-c0f864671481-dgr-t-card-i-01-heavenhell-050-level1.webp"],
    ["Madness Bell",    "1500660d-c8c2-4157-9879-4b90f519a793-dgr-t-card-i-01-madnessbell-060-level1.webp"],
    ["Pukey Kiss",      "514775da-61e7-4bab-97e0-06982d955d17-dgr-t-card-i-01-pukeykiss-070-level1.webp"],
    ["Breakthrough",    "ef089669-0a1b-4b02-998f-0eaf4061e723-dgr-t-card-i-01-breakthrough-080-level1.webp"],
    ["Demon's Blessing","177b237a-b360-47f1-8736-4667e0826663-dgr-t-card-i-01-demonblessing-090-level1.webp"],
    ["Resetting Shot",  "0c994398-fc68-4a41-ba68-a1467d449a18-dgr-t-card-i-01-resetshot-100-level1.webp"],
    ["Doping",          "df872df9-9ded-4186-bce6-171417c9a711-dgr-t-card-i-01-doping-110-level1.webp"],
    ["Demon Liver",     "aa35b59f-42f1-42cf-886d-be23ab967820-dgr-t-card-i-02-demonliver-500-level1.webp"],
    ["Bad Drunk",       "07859b44-b1b9-45fb-8a42-0824a3224714-dgr-t-card-i-02-baddrunk-510-level1.webp"]
  ].map(([name, file]) => ({ name, url: fsWiki(file) }))
};

// The game's own UI textures (the wiki's theme uses these too)
var FS_UI = {
  dialog:  fsWiki("ba5c7099-a0a2-40b0-a49f-0e03767e57e9-dgr-ui-dialog.png"),   // torn dark panel
  frame:   fsWiki("987c0467-3eba-477e-a09c-7b649688999f-dgr-ui-frame.png"),    // ornate picture frame
  brush:   fsWiki("d406de02-04d7-4ec6-b863-99c69618ad4a-dgr-ui-brush-hi.png"), // hot pink brush stroke
  brushGrey: fsWiki("5e178b89-4fc7-4ce0-87ef-ae8c8ff8e5ef-dgr-ui-brush.png"),
  mint:    fsWiki("cfa9ae6a-b0f3-45f9-a591-f831ea7f10e2-dgr-ui-green.png")
};

// ---- Backgrounds ----
// The 11 ending illustrations (named by what they show), then your own pictures.
var FS_BACKGROUNDS = [
  { id: "end-toast",     name: "Paradise Lost", ending: "PARADISE LOST", kind: "HAPPY END",  url: fsWiki("7183e685-52b1-4e5b-92e8-d91367ce7f29-dgr-t-ending-090.webp") },
  { id: "end-bottle",    name: "A Toast To Hell", ending: "A TOAST TO HELL", kind: "HAPPY END",   url: fsWiki("bc31bf51-2d38-4956-a1c6-c92e025c572d-dgr-t-ending-100.webp") },
  { id: "end-glow",      name: "Perdition", ending: "PERDITION", kind: "BAD END",     url: fsWiki("767e8872-5c26-4da7-bd05-aa7cbe96f213-dgr-t-ending-000.webp"), tint: true },
  { id: "end-chains",    name: "Lussuria", ending: "LUSSURIA", kind: "BAD END",   url: fsWiki("77628d0a-dd2b-4af6-9ba6-c4c2ba38861d-dgr-t-ending-010.webp"), tint: true },
  { id: "end-door",      name: "Riveder Le Stelle", ending: "RIVEDER LE STELLE", kind: "TRUE END?",     url: fsWiki("49dbdf54-6f46-4253-bb1a-08754413210f-dgr-t-ending-020.webp"), tint: true },
  { id: "end-candles",   name: "Cocytus", ending: "COCYTUS", kind: "BAD END",  url: fsWiki("ef32299c-0d2c-45be-bd61-d8b2c3010219-dgr-t-ending-030.webp"), tint: true },
  { id: "end-stairs",    name: "Darling Died", ending: "DARLING DIED", kind: "BAD END",   url: fsWiki("fa4d4beb-5be5-4b13-b082-931ec4897690-dgr-t-ending-040.webp"), tint: true },
  { id: "end-window",    name: "Self-Pollution", ending: "SELF-POLLUTION", kind: "BAD END",   url: fsWiki("18feccfb-a677-46f1-832b-bbd3197e49bc-dgr-t-ending-050.webp"), tint: true },
  { id: "end-nightmare", name: "Pandora's Box", ending: "PANDORA'S BOX", kind: "BAD END",url: fsWiki("4189db9c-d706-43af-9653-2f96b28b7b2d-dgr-t-ending-060.webp") },
  { id: "end-smile",     name: "Behold, Hell Is Within You", ending: "BEHOLD, HELL IS WITHIN YOU", kind: "BAD END",    url: fsWiki("0333712b-be6c-4e20-8da7-869e1f849937-dgr-t-ending-070.webp"), tint: true },
  { id: "end-cross",     name: "Goddess Regained", ending: "GODDESS REGAINED", kind: "TRUE END",    url: fsWiki("7ef15852-40e6-4218-b74c-a7a994d7cf9f-dgr-t-ending-080.webp"), tint: true },
  { id: "last-call",     name: "Last call" },
  { id: "hypno",         name: "Hypno" },
  { id: "party",         name: "Party trio" },
  { id: "side-eye",      name: "Side eye" },
  { id: "wink",          name: "Wink" },
  { id: "smirk",         name: "Smirk" },
  { id: "cheers",        name: "Cheers" },
  { id: "sticker",       name: "Sticker" }
];

var FS_MASCOTS = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m10"];

var FS_DEFAULTS = {
  enabled: true,       // theme on or off
  bg: "end-toast",     // which background, or "random"
  dim: 0.25,           // 0 = picture at full brightness, 0.9 = almost black
  glass: 0.45,         // panel see-through: 0 = solid, 0.95 = almost invisible
  mascot: true,        // little character card in the corner
  celebrate: true,     // pop-ups for Accepted / Wrong Answer / etc.
  stats: true,         // extra charts on profile pages
  stickers: true,      // bottle charms and profile decorations
  pick: true,          // Femme's Pick card on the problem list
  souls: true,         // soul wisps drifting in the background
  gothic: true,        // wiki-style fonts, torn frames and brush buttons
  focus: "interview"   // Needs work ranking: "interview" or "contest"
};

function fsBgUrl(id) {
  const b = FS_BACKGROUNDS.find((x) => x.id === id) || FS_BACKGROUNDS[0];
  return { url: b.url || chrome.runtime.getURL("images/bg-" + b.id + ".webp"), tint: !!b.tint };
}
// Wiki art shown small (bottles, souls, cards, gallery, logo) is fetched at
// about twice its on-screen width through the wiki's resizer instead of at
// full size (a 1600px ending shown 240px wide). If the resizer fails, fall
// back to the original file, then to onFail.
function fsSized(url, w) { return "https://img.wikily.gg/unsafe/w:" + w + "/" + btoa(url); }
function fsSetImg(img, url, w, onFail) {
  img.onerror = () => {
    img.onerror = onFail ? () => { img.onerror = null; onFail(); } : null;
    img.src = url;
  };
  img.src = fsSized(url, w);
}

function fsThumbUrl(b) {
  // the wiki's resizer gives small thumbnails for the remote ones
  return b.url ? "https://img.wikily.gg/unsafe/w:240/" + btoa(b.url) : "images/thumb-" + b.id + ".webp";
}
