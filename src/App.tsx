import { useState, useEffect } from "react";

const STORAGE_KEY = "gw-journal-entries";
const REVIEW_KEY = "gw-journal-reviews";

const MOODS = ["flat","heavy","drained","foggy","anxious","okay","restless","mixed","settled","grounded","clear","sharp","light"];

const GW = {
  bg: "#001a1a",
  forest: "#003333",
  forestMid: "#012a2a",
  forestLight: "#014040",
  forestBorder: "#025050",
  lime: "#deff66",
  white: "#ffffff",
  offWhite: "#f2f2f2",
  muted: "#7a9e9e",
  dimmed: "#3a6060",
  black: "#000000",
  card: "#002626",
};

function getTodayKey() {
  return new Date().toISOString().split("T")[0];
}
function isFriday() {
  return new Date().getDay() === 5;
}
function getWeekEntries(entries) {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
  monday.setHours(0,0,0,0);
  return Object.entries(entries)
    .filter(([k]) => new Date(k) >= monday)
    .sort(([a],[b]) => a.localeCompare(b));
}
function formatDate(key) {
  const d = new Date(key + "T12:00:00");
  return d.toLocaleDateString("en-AU", { weekday:"long", day:"numeric", month:"short" });
}

const globalStyles = `
  @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Inter:wght@300;400;500&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  input[type=range] { -webkit-appearance: none; appearance: none; height: 2px; background: #025050; border-radius: 1px; outline: none; cursor: pointer; width: 100%; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #deff66; cursor: pointer; }
  input[type=range]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #deff66; border: none; cursor: pointer; }
  textarea { resize: vertical; }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: #001a1a; }
  ::-webkit-scrollbar-thumb { background: #025050; border-radius: 2px; }
`;

export default function Journal() {
  const [entries, setEntries] = useState({});
  const [reviews, setReviews] = useState({});
  const [view, setView] = useState("entry");
  const [today] = useState(getTodayKey());
  const [saved, setSaved] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [form, setForm] = useState({
    mood: "",
    energy: 5,
    body: "",
    onMind: ["","","","",""],
    sittingWith: "",
  });

  useEffect(() => {
    try {
      const e = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const r = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
      setEntries(e);
      setReviews(r);
      if (e[today]) {
        const t = e[today];
        setForm({
          mood: t.mood || "",
          energy: t.energy ?? 5,
          body: t.body || "",
          onMind: t.onMind?.length ? [...t.onMind, ...Array(5).fill("")].slice(0,5) : ["","","","",""],
          sittingWith: t.sittingWith || "",
        });
        setSaved(true);
      }
    } catch {}
  }, [today]);

  function saveEntry() {
    const entry = {
      mood: form.mood,
      energy: form.energy,
      body: form.body,
      onMind: form.onMind.filter(Boolean),
      sittingWith: form.sittingWith,
      savedAt: new Date().toISOString(),
    };
    const updated = { ...entries, [today]: entry };
    setEntries(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setSaved(true);
  }

  async function runWeeklyReview() {
    setReviewLoading(true);
    setReviewText("");
    const weekEntries = getWeekEntries(entries);
    if (weekEntries.length === 0) {
      setReviewText("No entries this week to review.");
      setReviewLoading(false);
      return;
    }
    const entryText = weekEntries.map(([key,e]) =>
      `${formatDate(key)}\nMood: ${e.mood||"—"} | Energy: ${e.energy}/10\nBody: ${e.body||"—"}\nOn mind: ${(e.onMind||[]).join("; ")||"—"}\nSitting with: ${e.sittingWith||"—"}`
    ).join("\n\n");

    const prompt = `You are a grounded, direct journaling coach reviewing a week of daily entries for Pete, a personal trainer and business owner (GreyWolf) based in Wagga Wagga, who is early in building his business. He has ADHD and values directness over padding. He journals to stay honest with himself, not for motivation.

Here are this week's entries:

${entryText}

Provide a weekly review with the following structure. Be concise and specific. No generic observations. No em dashes.

**What this week was actually about**
2 to 3 sentences. The real theme, not a summary.

**Patterns worth naming**
2 to 4 bullets. Recurring moods, energy dips, things that kept surfacing.

**The thing with teeth**
The one issue, fear, or tension that kept showing up. Name it plainly.

**What is true**
Cut through any stories Pete may be telling himself. One short paragraph.

**One move**
The single most useful action for next week. Specific, not motivational.

**Something to carry forward**
One grounding sentence. Not a platitude.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          model:"claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages:[{role:"user",content:prompt}],
        }),
      });
      const data = await res.json();
      const text = data.content?.map(b => b.text||"").join("") || "Review failed.";
      setReviewText(text);
      const weekKey = "week-" + today;
      const updatedReviews = { ...reviews, [weekKey]: { text, generatedAt: new Date().toISOString() } };
      setReviews(updatedReviews);
      localStorage.setItem(REVIEW_KEY, JSON.stringify(updatedReviews));
    } catch {
      setReviewText("Something went wrong generating the review.");
    }
    setReviewLoading(false);
  }

  function updateMind(i, val) {
    const updated = [...form.onMind];
    updated[i] = val;
    setForm({...form, onMind: updated});
    if (saved) setSaved(false);
  }

  const allEntries = Object.entries(entries).sort(([a],[b]) => b.localeCompare(a));
  const weekEntries = getWeekEntries(entries);

  return (
    <>
      <style>{globalStyles}</style>
      <div style={{minHeight:"100vh", background:GW.bg, color:GW.offWhite, fontFamily:"'Inter',sans-serif"}}>

        {/* Header */}
        <div style={{background:GW.forest, borderBottom:`1px solid ${GW.forestBorder}`, position:"sticky", top:0, zIndex:20}}>
          <div style={{maxWidth:560, margin:"0 auto", display:"flex", alignItems:"center", justifyContent:"space-between", height:54, padding:"0 20px"}}>
            <div style={{display:"flex", alignItems:"baseline", gap:10}}>
              <span style={{fontFamily:"'Montserrat',sans-serif", fontWeight:700, fontSize:13, letterSpacing:"0.14em", textTransform:"uppercase", color:GW.lime}}>
                GreyWolf
              </span>
              <span style={{fontSize:11, color:GW.dimmed, letterSpacing:"0.08em", textTransform:"uppercase"}}>
                Journal
              </span>
            </div>
            <div style={{display:"flex", gap:2}}>
              {[["entry","Daily"],["history","Log"],["review","Week"]].map(([v,label]) => (
                <button key={v} onClick={() => setView(v)} style={{
                  background: view===v ? GW.forestLight : "transparent",
                  border:"none",
                  color: view===v ? GW.white : GW.dimmed,
                  padding:"6px 14px",
                  fontSize:11,
                  fontWeight: view===v ? 700 : 400,
                  letterSpacing:"0.08em",
                  textTransform:"uppercase",
                  cursor:"pointer",
                  borderRadius:2,
                  fontFamily:"'Montserrat',sans-serif",
                }}>
                  {label}
                  {v==="review" && isFriday() && <span style={{marginLeft:5, color:GW.lime}}>·</span>}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{maxWidth:560, margin:"0 auto", padding:"28px 20px 100px"}}>

          {/* DAILY ENTRY */}
          {view==="entry" && (
            <div>
              <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:28}}>
                <span style={{fontSize:12, color:GW.muted, letterSpacing:"0.03em"}}>{formatDate(today)}</span>
                {saved && <span style={{fontSize:10, color:GW.lime, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", fontFamily:"'Montserrat',sans-serif"}}>Saved</span>}
              </div>

              <Block label="State">
                <FieldLabel>Mood</FieldLabel>
                <div style={{display:"flex", flexWrap:"wrap", gap:6, marginTop:8, marginBottom:18}}>
                  {MOODS.map(m => (
                    <button key={m} onClick={() => {setForm({...form, mood:m}); setSaved(false);}} style={{
                      background: form.mood===m ? GW.lime : "transparent",
                      border:`1px solid ${form.mood===m ? GW.lime : GW.forestBorder}`,
                      color: form.mood===m ? GW.black : GW.muted,
                      padding:"5px 11px",
                      fontSize:12,
                      fontWeight: form.mood===m ? 600 : 400,
                      cursor:"pointer",
                      borderRadius:2,
                      fontFamily:"'Inter',sans-serif",
                      letterSpacing:"0.02em",
                    }}>{m}</button>
                  ))}
                </div>

                <FieldLabel>Energy — <span style={{color:GW.lime, fontWeight:600}}>{form.energy}</span>/10</FieldLabel>
                <div style={{padding:"10px 0 18px"}}>
                  <input type="range" min="1" max="10" value={form.energy}
                    onChange={e => {setForm({...form, energy:+e.target.value}); setSaved(false);}}
                  />
                </div>

                <FieldLabel>Body</FieldLabel>
                <textarea
                  placeholder="How does your body feel today..."
                  value={form.body}
                  onChange={e => {setForm({...form, body:e.target.value}); setSaved(false);}}
                  style={taStyle(2)}
                />
              </Block>

              <Block label="On Mind">
                {form.onMind.map((item,i) => (
                  <input key={i}
                    placeholder={`${i+1}.`}
                    value={item}
                    onChange={e => updateMind(i, e.target.value)}
                    style={{...inStyle(), display:"block", width:"100%", marginBottom:6}}
                  />
                ))}
              </Block>

              <Block label="Sitting With">
                <p style={{fontSize:11, color:GW.dimmed, marginBottom:10, lineHeight:1.6}}>
                  What are you avoiding or carrying? Just name it.
                </p>
                <textarea
                  placeholder="..."
                  value={form.sittingWith}
                  onChange={e => {setForm({...form, sittingWith:e.target.value}); setSaved(false);}}
                  style={taStyle(2)}
                />
              </Block>

              <button onClick={saveEntry} style={{
                background:GW.lime,
                color:GW.black,
                border:"none",
                padding:"13px",
                fontSize:12,
                fontWeight:700,
                letterSpacing:"0.12em",
                textTransform:"uppercase",
                cursor:"pointer",
                fontFamily:"'Montserrat',sans-serif",
                borderRadius:2,
                width:"100%",
                marginTop:8,
              }}>
                {saved ? "Update Entry" : "Save Entry"}
              </button>
            </div>
          )}

          {/* LOG */}
          {view==="history" && (
            <div>
              <div style={{fontSize:12, color:GW.muted, marginBottom:24}}>
                {allEntries.length} {allEntries.length===1?"entry":"entries"} recorded
              </div>
              {allEntries.length===0 && <p style={{color:GW.dimmed, fontSize:13}}>No entries yet.</p>}
              {allEntries.map(([key,e]) => (
                <div key={key} style={{background:GW.card, border:`1px solid ${GW.forestBorder}`, borderRadius:3, padding:"16px 18px", marginBottom:10}}>
                  <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10}}>
                    <span style={{fontFamily:"'Montserrat',sans-serif", fontWeight:600, fontSize:10, color:GW.muted, letterSpacing:"0.08em", textTransform:"uppercase"}}>
                      {formatDate(key)}
                    </span>
                    <div style={{display:"flex", gap:10}}>
                      {e.mood && <span style={{fontSize:11, color:GW.lime, fontWeight:600}}>{e.mood}</span>}
                      <span style={{fontSize:11, color:GW.dimmed}}>{e.energy}/10</span>
                    </div>
                  </div>
                  {e.body && <p style={{fontSize:13, color:GW.offWhite, marginBottom:8, lineHeight:1.6}}>{e.body}</p>}
                  {e.onMind?.length>0 && (
                    <ul style={{paddingLeft:14, marginBottom:8}}>
                      {e.onMind.map((m,i) => <li key={i} style={{fontSize:12, color:GW.muted, marginBottom:3, lineHeight:1.5}}>{m}</li>)}
                    </ul>
                  )}
                  {e.sittingWith && (
                    <p style={{fontSize:12, color:GW.dimmed, fontStyle:"italic", borderTop:`1px solid ${GW.forestBorder}`, paddingTop:10, marginTop:8}}>
                      "{e.sittingWith}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* WEEKLY REVIEW */}
          {view==="review" && (
            <div>
              <div style={{display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:20}}>
                <span style={{fontSize:12, color:GW.muted}}>
                  {weekEntries.length} {weekEntries.length===1?"entry":"entries"} this week
                </span>
                {!isFriday() && <span style={{fontSize:11, color:GW.dimmed}}>Review day is Friday</span>}
              </div>

              {weekEntries.length===0 ? (
                <p style={{color:GW.dimmed, fontSize:13}}>No entries this week yet.</p>
              ) : (
                <>
                  <div style={{background:GW.card, border:`1px solid ${GW.forestBorder}`, borderRadius:3, padding:"14px 16px", marginBottom:20}}>
                    {weekEntries.map(([key,e]) => (
                      <div key={key} style={{display:"flex", gap:12, alignItems:"baseline", marginBottom:8, fontSize:12}}>
                        <span style={{color:GW.dimmed, minWidth:34, fontFamily:"'Montserrat',sans-serif", fontWeight:700, fontSize:10, letterSpacing:"0.06em", textTransform:"uppercase"}}>
                          {new Date(key+"T12:00:00").toLocaleDateString("en-AU",{weekday:"short"})}
                        </span>
                        <span style={{color:GW.lime, minWidth:68}}>{e.mood||"—"}</span>
                        <span style={{color:GW.dimmed, minWidth:28}}>{e.energy}/10</span>
                        {e.sittingWith && (
                          <span style={{color:GW.muted, fontStyle:"italic", fontSize:11, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>
                            {e.sittingWith}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <button onClick={runWeeklyReview} disabled={reviewLoading} style={{
                    background: reviewLoading ? GW.forestMid : GW.forest,
                    color: reviewLoading ? GW.dimmed : GW.lime,
                    border:`1px solid ${GW.forestBorder}`,
                    padding:"12px",
                    fontSize:12,
                    fontWeight:700,
                    letterSpacing:"0.1em",
                    textTransform:"uppercase",
                    cursor: reviewLoading ? "default" : "pointer",
                    fontFamily:"'Montserrat',sans-serif",
                    borderRadius:2,
                    width:"100%",
                    marginBottom:28,
                  }}>
                    {reviewLoading ? "Generating..." : "Generate Weekly Review"}
                  </button>
                </>
              )}

              {reviewText && (
                <div>
                  {reviewText.split("\n").map((line,i) => {
                    if (line.startsWith("**") && line.endsWith("**")) return (
                      <div key={i} style={{fontFamily:"'Montserrat',sans-serif", fontWeight:700, fontSize:10, letterSpacing:"0.14em", textTransform:"uppercase", color:GW.lime, marginTop:28, marginBottom:8, paddingBottom:6, borderBottom:`1px solid ${GW.forestBorder}`}}>
                        {line.replace(/\*\*/g,"")}
                      </div>
                    );
                    if (line.startsWith("- ")) return (
                      <div key={i} style={{fontSize:13, color:GW.offWhite, marginBottom:6, paddingLeft:12, lineHeight:1.6, borderLeft:`2px solid ${GW.forestBorder}`}}>
                        {line.slice(2)}
                      </div>
                    );
                    if (line.trim()==="") return <div key={i} style={{height:4}} />;
                    return <p key={i} style={{fontSize:13, color:GW.offWhite, marginBottom:8, lineHeight:1.7}}>{line}</p>;
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Block({label, children}) {
  return (
    <div style={{marginBottom:28}}>
      <div style={{fontFamily:"'Montserrat',sans-serif", fontWeight:700, fontSize:10, letterSpacing:"0.14em", textTransform:"uppercase", color:"#3a6060", marginBottom:14, paddingBottom:8, borderBottom:"1px solid #012a2a"}}>
        {label}
      </div>
      {children}
    </div>
  );
}

function FieldLabel({children}) {
  return <div style={{fontSize:11, color:"#3a6060", letterSpacing:"0.04em", marginBottom:4}}>{children}</div>;
}

function inStyle(extra={}) {
  return {
    background:"#002222",
    border:"1px solid #025050",
    color:"#f2f2f2",
    padding:"9px 12px",
    fontSize:13,
    borderRadius:2,
    outline:"none",
    lineHeight:1.5,
    ...extra,
  };
}

function taStyle(rows=3) {
  return {
    background:"#002222",
    border:"1px solid #025050",
    color:"#f2f2f2",
    padding:"9px 12px",
    fontSize:13,
    borderRadius:2,
    outline:"none",
    width:"100%",
    minHeight:rows*28,
    lineHeight:1.6,
    display:"block",
    marginTop:6,
  };
}