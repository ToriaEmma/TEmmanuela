// Prechargement a l'ouverture du site.
//
// Ce que la page affiche en premier (son code, les visuels et les SVG du hero)
// part tout de suite, en parallele : l'accueil arrive ainsi d'un bloc, au lieu
// d'apparaitre par morceaux.

const isMobile = () => window.matchMedia("(max-width: 767px)").matches;

const heroAssets = () => [
  "/title3.webp",
  "/clouds_2.webp",
  "/motif.webp",
  "/runner.gif",
  ...(isMobile()
    ? ["/oval_mobile_top.svg", "/oval_mobile_bot.svg"]
    : ["/oval_desktop_top.svg", "/oval_desktop_bot.svg", "/flag.svg"]),
  "/line.svg",
];

const preloadImage = (href: string, priority: "high" | "auto" = "auto") => {
  if (document.head.querySelector(`link[rel="preload"][href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  link.fetchPriority = priority;
  link.href = href;
  document.head.appendChild(link);
};

// Police du titre du hero (sous-ensemble latin, voir index.css). Sans elle
// en cache, CREATIVE / DESIGNING s'afficheraient d'abord en police de secours.
const preloadFont = (href: string) => {
  if (document.head.querySelector(`link[rel="preload"][href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "font";
  link.type = "font/woff2";
  link.crossOrigin = "anonymous";
  link.href = href;
  document.head.appendChild(link);
};

/** Arrivee directe sur /projects (lien partage, souvent ?p=<projet>) : le ruban
    (three.js) et, pour un projet ouvert d'office, sa couverture et ses
    premiers visuels. Sans cela, les images arrivaient plusieurs secondes apres. */
const warmUpProjects = () => {
  void import("../components/ProjectsRibbon").catch(() => undefined);
  const name = new URLSearchParams(window.location.search).get("p");
  if (!name) return;
  void Promise.all([import("../components/ProjectsGrid"), import("../data/projectMedia")])
    .then(([grid, media]) => {
      const cover = grid.projects.find((p) => p.name === name)?.image;
      if (cover) preloadImage(cover, "high");
      const blocks = media.default[name]?.blocks ?? [];
      blocks.flatMap((b) => b.images).slice(0, 6).forEach((src) => preloadImage(src, "high"));
    })
    .catch(() => undefined);
};

/** `loadPage` charge le code de la page courante (l'accueil ou les projets). */
export const warmUpSite = (loadPage?: () => Promise<unknown>) => {
  preloadFont("/fonts/Anton-Regular-latin.woff2");
  if (loadPage) void loadPage().catch(() => undefined);
  if (window.location.pathname === "/") {
    heroAssets().forEach((href) => preloadImage(href, href === "/title3.webp" || href.startsWith("/oval") ? "high" : "auto"));
    // La fleur 3D est lourde (three.js) : elle part apres le reste, pour ne pas
    // retarder le premier affichage.
    const fleur = () => void import("../components/Flower3D").catch(() => undefined);
    if (document.readyState === "complete") fleur();
    else window.addEventListener("load", fleur, { once: true });
  }
  if (window.location.pathname === "/projects") warmUpProjects();
};
