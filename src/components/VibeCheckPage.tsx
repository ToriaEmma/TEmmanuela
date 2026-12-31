import { useEffect, useRef, useState, type PointerEvent } from "react";
import MobileSiteMenu from "./MobileSiteMenu";
import { useSoundEffects } from "../hooks/useSoundEffects";
import DesktopSiteHeader from "./DesktopSiteHeader";
import { supabase } from "../lib/supabase";

type Vibe = { id: number; type: "note" | "drawing"; content: string; name: string; color: string; rotation: number };

const canvasToBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => {
  canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("Le dessin n’a pas pu être converti.")),
    "image/webp",
    0.8,
  );
});

/** Toutes les phrases de la page, dans les deux langues du site. */
const TEXTES = {
  fr: {
    intro: "Dessine quelque chose ou laisse-moi un mot. Restons bienveillants <3", charge: "Chargement des mots et des dessins…", vide: "Le mur est encore vide. Laisse le premier mot !",
    injoignable: "Le mur ne répond pas pour le moment. Reviens dans quelques minutes.", echec: "Ça n’est pas parti. Vérifie ta connexion et recommence.", mot: "Laisser un mot", dessin: "Faire un dessin",
    aideMot: "Partage un fait intéressant ou quelque chose de doux.", aideDessin: "Laisse libre cours à ton imagination.", ecris: "Écris ton message ici", nom: "Ton nom ?", facultatif: "facultatif", nomIci: "Ton nom ici",
    fermer: "Fermer", publier: "Publier", publication: "Publication…", couleurPapier: "Couleur du papier", couleurTrait: "Couleur du trait", anonyme: "Anonyme", lire: "Lire le mot de", voir: "Voir le dessin de", dessinDe: "Dessin de", couleurs: ["blanc", "gris clair", "rose", "pêche", "vert", "turquoise", "bleu", "violet", "rose vif"], traits: ["noir", "rouge", "orange", "jaune", "vert", "bleu", "violet"],
  },
  en: {
    intro: "Draw something or leave me a note. Be kind <3", charge: "Loading notes and drawings…", vide: "The wall is still empty. Leave the first note!",
    injoignable: "The wall is not responding right now. Come back in a few minutes.", echec: "It didn’t go through. Check your connection and try again.", mot: "Leave a note", dessin: "Draw",
    aideMot: "Share an interesting fact or something sweet.", aideDessin: "Let your imagination run wild.", ecris: "Write your message here", nom: "Your name?", facultatif: "optional", nomIci: "Your name here",
    fermer: "Close", publier: "Publish", publication: "Publishing…", couleurPapier: "Paper colour", couleurTrait: "Pen colour", anonyme: "Anonymous", lire: "Read the note from", voir: "See the drawing by", dessinDe: "Drawing by", couleurs: ["white", "light grey", "pink", "peach", "green", "turquoise", "blue", "purple", "bright pink"], traits: ["black", "red", "orange", "yellow", "green", "blue", "purple"],
  },
};
const MAX_MOT = 2000, MAX_NOM = 50;
const traits = ["#101010", "#f0442c", "#ff923e", "#ffc747", "#58c879", "#38a6ea", "#7c45ea"];
/** Un mot court s'écrit en grand ; plus il est long, plus il est petit, pour tenir sur le papier. */
const tailleMot = (t: string) => t.length <= 45 ? "text-lg md:text-xl line-clamp-5" : t.length <= 75 ? "text-base line-clamp-6" : "text-sm line-clamp-[8]";

const colors = ["#ffffff", "#f4f4f1", "#ffaaa2", "#ffd2a0", "#aee9bd", "#a9e9e4", "#a9d8f5", "#d0b6f6", "#f4acd7"];
const VibeCheckPage = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [mode, setMode] = useState<"board" | "draw" | "note">("board");
  const [ouvert, setOuvert] = useState<Vibe | null>(null);
  const [etat, setEtat] = useState<"charge" | "pret" | "injoignable">("charge");
  const [aDessine, setADessine] = useState(false);
  const dernier = useRef<number | null>(null);
  const [color, setColor] = useState("#101010");
  const [noteColor, setNoteColor] = useState("#ffffff");
  // Le bandeau son/couleur est retire : le theme suit simplement le choix
  // enregistre ailleurs sur le site, sans bascule propre a cette page.
  const [darkMode] = useState(() => localStorage.getItem("color-theme") !== "light");
  useSoundEffects();
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [language, setLanguage] = useState(() => localStorage.getItem("site-language") || "fr");
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const t = language === "en" ? TEXTES.en : TEXTES.fr;
  const signature = (vibe: Vibe) => !vibe.name || vibe.name === "Anonyme" ? t.anonyme : vibe.name;
  const pret = mode === "draw" ? aDessine : message.trim().length > 0;

  useEffect(() => {
    if (!supabase) { setEtat("injoignable"); return; }

    const addVibe = (vibe: Vibe) => {
      setVibes((current) => current.some((item) => item.id === vibe.id) ? current : [...current, vibe]);
    };

    void supabase
      .from("vibes")
      .select("id,type,content,name,color,rotation")
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (error) setEtat("injoignable");
        else { setVibes((data ?? []) as Vibe[]); setEtat("pret"); }
      });

    const channel = supabase
      .channel("public-vibes")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "vibes" }, (payload) => {
        addVibe(payload.new as Vibe);
      })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, []);
  useEffect(() => {
    const update = (event: Event) => setLanguage((event as CustomEvent<string>).detail);
    window.addEventListener("language-change", update);
    return () => window.removeEventListener("language-change", update);
  }, []);

  const fermer = () => { setMode("board"); setOuvert(null); setPublishError(""); };
  const fenetre = mode !== "board" || ouvert !== null;

  useEffect(() => {
    if (!fenetre) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") { setMode("board"); setOuvert(null); setPublishError(""); } };
    // Derrière une fenêtre ouverte, le mur ne défile plus.
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { window.removeEventListener("keydown", close); document.body.style.overflow = avant; };
  }, [fenetre]);

  // Le mot qu'on vient de publier est tout en bas du mur : on y va.
  useEffect(() => {
    if (dernier.current === null || mode !== "board") return;
    document.getElementById(`vibe-${dernier.current}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    dernier.current = null;
  }, [vibes, mode]);

  useEffect(() => {
    if (mode !== "draw" || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = 700;
    canvas.height = 580;
    const context = canvas.getContext("2d");
    if (context) { context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.lineCap = "round"; context.lineJoin = "round"; }
    setADessine(false);
  }, [mode]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
  };
  const startDraw = (event: PointerEvent<HTMLCanvasElement>) => {
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event); const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.strokeStyle = color; context.lineWidth = 7;
    context.beginPath(); context.moveTo(p.x, p.y); context.lineTo(p.x, p.y); context.stroke();
    setADessine(true);
  };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const context = canvasRef.current?.getContext("2d"); if (!context) return;
    const p = point(event); context.strokeStyle = color; context.lineWidth = 7; context.lineTo(p.x, p.y); context.stroke();
  };
  const stopDraw = () => { drawing.current = false; };
  const publish = async () => {
    if (isPublishing || !pret) return;
    if (!supabase) { setPublishError(t.injoignable); return; }

    setIsPublishing(true);
    setPublishError("");

    try {
      let content = message.trim().slice(0, MAX_MOT);
      const type: Vibe["type"] = mode === "draw" ? "drawing" : "note";

      if (type === "drawing") {
        if (!canvasRef.current) throw new Error("Canvas indisponible.");
        const drawing = await canvasToBlob(canvasRef.current);
        const extension = drawing.type === "image/png" ? "png" : "webp";
        const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("vibe-drawings").upload(path, drawing, {
          contentType: drawing.type || "image/webp",
          cacheControl: "31536000",
        });
        if (uploadError) throw uploadError;
        content = supabase.storage.from("vibe-drawings").getPublicUrl(path).data.publicUrl;
      }

      if (!content) return;
      const { data, error } = await supabase.from("vibes").insert({
        type,
        content,
        name: name.trim().slice(0, MAX_NOM) || "Anonyme",
        color: type === "note" ? noteColor : "#ffffff",
        rotation: (vibes.length % 5 - 2) * 1.5,
      }).select("id,type,content,name,color,rotation").single();
      if (error) throw error;

      dernier.current = data.id;
      setVibes((current) => current.some((item) => item.id === data.id) ? current : [...current, data as Vibe]);
      setMessage("");
      setName("");
      setMode("board");
    } catch (error) {
      console.error("Vibe Check publication error", error);
      setPublishError(t.echec);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <main className={`min-h-screen px-5 font-mono transition-colors duration-500 md:px-8 ${darkMode ? "bg-[#101010] text-[#d3d0c5]" : "bg-[#f7f7f5] text-[#101010]"}`}>
      <MobileSiteMenu />
      <div className={darkMode ? "" : "vibe-header--light"}><DesktopSiteHeader active="vibe" /></div>
      {/* En mobile la barre nom/heure flotte par-dessus le haut de page :
          le cadre descend pour ne plus passer dessous. */}
      <div className="mb-16 md:mb-6" />

      <section className={`relative min-h-[calc(100vh-110px)] overflow-hidden shadow-[0_0_25px_rgba(0,0,0,.06)] transition-colors duration-500 ${darkMode ? "bg-[#181818]" : "bg-white"}`}>
        <div className={`relative z-20 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 text-[10px] backdrop-blur transition-colors md:text-sm ${darkMode ? "border-white/10 bg-[#181818]/90 text-white/55" : "border-black/10 bg-white/90 text-black/45"}`}>
          <p>&gt; {t.intro}</p>
        </div>
        {(etat !== "pret" || vibes.length === 0) && <p role="status" className={`relative z-20 px-5 py-8 text-xs md:text-sm ${darkMode ? "text-white/55" : "text-black/55"}`}>{etat === "charge" ? t.charge : etat === "injoignable" ? t.injoignable : t.vide}</p>}
        <div className="grid auto-rows-[190px] grid-cols-2 gap-0 p-2 pb-40 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7">
          {vibes.map((vibe) => (
            <button type="button" id={`vibe-${vibe.id}`} key={vibe.id} onClick={() => setOuvert(vibe)} aria-label={`${vibe.type === "drawing" ? t.voir : t.lire} ${signature(vibe)}`} className="relative -m-2 flex min-w-0 cursor-pointer flex-col justify-between gap-2 overflow-hidden p-5 text-left text-black shadow-[0_5px_18px_rgba(0,0,0,.14)] transition-transform duration-300 hover:z-20 hover:scale-105 focus-visible:z-20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#38a6ea]" style={{ backgroundColor: vibe.color, rotate: `${vibe.rotation}deg` }}>
              {vibe.type === "drawing" ? <img loading="lazy" decoding="async" src={vibe.content} alt="" className="min-h-0 w-full flex-1 object-contain" /> : <span className={`w-full overflow-hidden break-words font-sans font-semibold leading-tight ${tailleMot(vibe.content)}`}>{vibe.content}</span>}
              <span className="w-full shrink-0 truncate text-[10px] text-black/60">{signature(vibe)}</span>
            </button>
          ))}
        </div>

        <div className="fixed bottom-6 right-5 z-30 flex flex-col gap-2 rounded-3xl bg-white p-2 text-black shadow-xl md:right-8">
          <button onClick={() => setMode("note")} className="grid size-12 place-items-center rounded-full bg-[#eeeeec] text-xl text-black transition-transform hover:scale-110" aria-label={t.mot} title={t.mot}>▤</button>
          <button onClick={() => setMode("draw")} className="grid size-12 place-items-center rounded-full bg-[#eeeeec] text-2xl text-black transition-transform hover:scale-110" aria-label={t.dessin} title={t.dessin}>〰</button>
        </div>
      </section>

      {ouvert && (
        <div role="dialog" aria-modal="true" aria-label={`${ouvert.type === "drawing" ? t.dessinDe : t.lire} ${signature(ouvert)}`} onClick={fermer} className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_60%_90%,#5d3b51,#475956_48%,#575757)] px-5 pb-24 pt-24 text-white md:pt-10">
          <div onClick={(event) => event.stopPropagation()} className="flex max-h-full w-[min(88vw,640px)] flex-col bg-white p-7 text-black shadow-2xl md:p-9" style={{ backgroundColor: ouvert.color }}>
            {ouvert.type === "drawing" ? <img src={ouvert.content} alt={`${t.dessinDe} ${signature(ouvert)}`} className="min-h-0 w-full object-contain" /> : <p className="min-h-[7rem] overflow-y-auto whitespace-pre-wrap break-words font-sans text-xl font-semibold leading-snug md:text-3xl">{ouvert.content}</p>}
            <p className="mt-6 shrink-0 text-xs text-black/60">{signature(ouvert)}</p>
          </div>
          <button autoFocus onClick={fermer} className="fixed bottom-7 left-5 text-2xl md:left-10 md:text-5xl">{t.fermer}<span className="hidden md:inline"> [esc]</span></button>
        </div>
      )}

      {mode !== "board" && (
        <div role="dialog" aria-modal="true" aria-label={mode === "draw" ? t.dessin : t.mot} className="fixed inset-0 z-50 flex flex-col items-center gap-6 overflow-y-auto bg-[radial-gradient(circle_at_60%_90%,#5d3b51,#475956_48%,#575757)] px-5 pb-28 pt-24 text-white md:pt-5">
          <div className="flex w-full flex-col items-center gap-4 md:flex-row md:items-start md:justify-between md:px-5">
            <p className="w-full max-w-md text-[11px] md:text-sm">&gt; {mode === "draw" ? t.aideDessin : t.aideMot}</p>
            <div role="group" aria-label={mode === "draw" ? t.couleurTrait : t.couleurPapier} className="flex shrink-0 gap-1.5 rounded-full bg-white p-2 md:gap-2">
              {(mode === "draw" ? traits : colors).map((item, i) => { const choisie = item === (mode === "draw" ? color : noteColor); return <button data-poster-sound key={item} onClick={() => mode === "draw" ? setColor(item) : setNoteColor(item)} aria-pressed={choisie} className={`size-7 rounded-full border-2 transition-transform ${choisie ? "scale-110 border-black" : "border-black/15"}`} style={{ backgroundColor: item }} aria-label={(mode === "draw" ? t.traits : t.couleurs)[i]} />; })}
            </div>
          </div>
          <div className="my-auto w-[min(88vw,560px)] bg-white p-6 text-black shadow-2xl" style={mode === "note" ? { backgroundColor: noteColor } : undefined}>
            {mode === "draw" ? <canvas ref={canvasRef} onPointerDown={startDraw} onPointerMove={draw} onPointerUp={stopDraw} onPointerCancel={stopDraw} className="aspect-[7/5.8] w-full touch-none bg-white" /> : <textarea autoFocus maxLength={MAX_MOT} value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void publish(); }} placeholder={t.ecris} aria-label={t.ecris} className="h-60 w-full resize-none bg-transparent font-sans text-2xl outline-none placeholder:text-black/45 md:h-72" />}
            {mode === "note" && message.length > MAX_MOT - 200 && <p className="text-right text-xs text-black/60">{message.length} / {MAX_MOT}</p>}
            <label htmlFor="vibe-nom" className="mt-5 block font-sans text-sm font-semibold">{t.nom} <span className="font-normal">({t.facultatif})</span></label>
            <input id="vibe-nom" maxLength={MAX_NOM} value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void publish(); }} placeholder={t.nomIci} className="mt-2 w-full bg-transparent font-sans text-lg outline-none placeholder:text-black/45" />
            {publishError && <p role="alert" className="mt-4 font-sans text-sm font-semibold text-[#a3180b]">{publishError}</p>}
          </div>
          <button onClick={fermer} className="fixed bottom-7 left-5 text-2xl md:left-10 md:text-5xl">{t.fermer}<span className="hidden md:inline"> [esc]</span></button>
          <button disabled={isPublishing || !pret} onClick={() => void publish()} className="fixed bottom-7 right-5 text-2xl transition-opacity disabled:cursor-not-allowed disabled:opacity-40 md:right-10 md:text-5xl">{isPublishing ? t.publication : t.publier}<span className="hidden md:inline"> ↵</span></button>
        </div>
      )}
    </main>
  );
};

export default VibeCheckPage;
