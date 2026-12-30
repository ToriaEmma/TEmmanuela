// Une petite visite à la base du Vibe Check, plusieurs fois par jour : sans visite pendant une semaine, Supabase la met en pause.
// Lancée par les « crons » de vercel.json. Elle lit seulement, elle n'écrit rien et ne renvoie aucun contenu.
export async function GET() {
  const base = process.env.VITE_SUPABASE_URL, cle = process.env.VITE_SUPABASE_ANON_KEY, dire = (reveillee, status) => Response.json({ reveillee }, { status, headers: { "cache-control": "no-store" } });
  if (!base || !cle) return dire(false, 500);
  try {
    const visites = ["vibes?select=id&limit=1", "vibes?select=created_at&order=created_at.desc&limit=1", "vibes?select=type&limit=1"];
    for (const v of visites) { const r = await fetch(`${base}/rest/v1/${v}`, { headers: { apikey: cle, authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`réponse ${r.status}`); await r.arrayBuffer(); }
    return dire(true, 200);
  } catch (e) { console.log("Vibe Check : la base ne répond pas,", e.message); return dire(false, 503); }
}
