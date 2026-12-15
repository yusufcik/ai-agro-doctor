import { useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import {
  Analysis, AppError, Ctx, Prepared, Saved, analyze, prepareImage, loadHistory, saveHistory,
  PARTS, SYMPTOMS, DURATIONS, WATERINGS, ENVIRONMENTS,
} from "./lib";

type View = "home" | "form" | "loading" | "result" | "history" | "privacy";

const CONF: Record<string, string> = { high: "Yuqori ishonch", medium: "O'rta ishonch", low: "Past ishonch" };

function Disclaimer() {
  return (
    <p className="notice" role="note">
      AI tahlili dastlabki ma'lumot beradi. Bu professional agronom xulosasining o'rnini bosmaydi.
    </p>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="block">
      <h3>{title}</h3>
      <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </section>
  );
}

function Result({ a }: { a: Analysis }) {
  return (
    <>
      <Disclaimer />
      <section className="block">
        <h3>Tahlil xulosasi</h3>
        <p>{a.short_summary}</p>
      </section>
      {a.professional_help_recommended && (
        <section className="block alert-pro">
          <h3>Qachon mutaxassisga murojaat qilish kerak?</h3>
          <p>{a.professional_help_reason || "Aniq xulosa uchun mahalliy agronomga ko'rsatish tavsiya etiladi."}</p>
        </section>
      )}
      <List title="Suratda ko'ringan belgilar" items={a.observed_symptoms} />
      {a.possible_causes.length > 0 && (
        <section className="block">
          <h3>Ehtimoliy sabablar</h3>
          {a.possible_causes.map((c, i) => (
            <article key={i} className={`cause ${c.confidence}`}>
              <h4>{c.name}</h4>
              <span className="chip">{CONF[c.confidence]}</span>
              <p><b>Nega bunday taxmin qilindi?</b> {c.reason}</p>
            </article>
          ))}
        </section>
      )}
      <List title="Hozir nimalarni tekshirish mumkin?" items={a.safe_checks} />
      <List title="Xavfsiz dastlabki choralar" items={a.safe_actions} />
      <List title="Aniqroq natija uchun kerak" items={a.more_information_needed} />
      <List title="Tahlilning cheklovlari" items={a.limitations} />
    </>
  );
}

export default function App() {
  const [view, setView] = useState<View>("home");
  const [history, setHistory] = useState<Saved[]>(loadHistory);
  const [current, setCurrent] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [img, setImg] = useState<Prepared | null>(null);
  const [name, setName] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [part, setPart] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [duration, setDuration] = useState("");
  const [watering, setWatering] = useState("");
  const [env, setEnv] = useState("");
  const [region, setRegion] = useState("");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const h = CapApp.addListener("backButton", () => {
      if (view === "loading") return;
      if (view !== "home") setView("home");
      else CapApp.exitApp();
    });
    return () => { h.then((x) => x.remove()); };
  }, [view]);

  const canSubmit = !!img && (unknown || name.trim().length > 0) && consent;

  async function pick(file?: File) {
    if (!file) return;
    setError(null);
    try {
      setImg(await prepareImage(file));
    } catch (e) {
      setImg(null);
      setError(e instanceof AppError ? e.message : "Rasmni o'qib bo'lmadi.");
    }
  }

  async function submit() {
    if (busy.current || !img || !canSubmit) return;
    busy.current = true;
    setError(null);
    setView("loading");
    const ctx: Ctx = {
      plantName: unknown ? "unknown" : name.trim().slice(0, 100),
      plantPart: part || undefined,
      symptoms,
      duration: duration || undefined,
      watering: watering || undefined,
      environment: env || undefined,
      region: region.trim().slice(0, 100) || undefined,
      notes: notes.trim().slice(0, 1000) || undefined,
    };
    try {
      const result = await analyze(img, ctx);
      const item: Saved = {
        id: crypto.randomUUID?.() ?? Date.now().toString(36),
        createdAt: Date.now(),
        plantName: unknown ? "Noma'lum o'simlik" : name.trim(),
        thumb: img.thumb,
        result,
      };
      if (result.is_plant && result.can_analyze) {
        const next = [item, ...history].slice(0, 20);
        setHistory(next);
        saveHistory(next);
      }
      setCurrent(item);
      setView("result");
    } catch (e) {
      setError(e instanceof AppError ? e.message : "Kutilmagan xatolik. Qayta urinib ko'ring.");
      setView("form");
    } finally {
      busy.current = false;
    }
  }

  function remove(id: string) {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    saveHistory(next);
    setConfirmId(null);
  }

  function startNew() {
    setImg(null); setName(""); setUnknown(false); setPart(""); setSymptoms([]);
    setDuration(""); setWatering(""); setEnv(""); setRegion(""); setNotes("");
    setError(null);
    setView("form");
  }

  const toggle = (s: string) =>
    setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const Sel = ({ label, value, set, opts }: { label: string; value: string; set: (v: string) => void; opts: string[] }) => (
    <label className="field">{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Tanlanmagan</option>
        {opts.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  return (
    <div className="shell">
      <header className="top">
        <button className="brand" onClick={() => setView("home")}>AI Agro Doctor</button>
        <button className="link" onClick={() => setView("history")}>Tarix{history.length ? ` (${history.length})` : ""}</button>
      </header>

      <main>
        {view === "home" && (
          <>
            <section className="hero">
              <svg className="vein" viewBox="0 0 120 120" aria-hidden="true">
                <path d="M60 112V20M60 88 32 64M60 72 90 46M60 54 38 38M60 40 78 26" />
                <path d="M60 8C28 24 22 66 60 112c38-46 32-88 0-104Z" />
              </svg>
              <h1>O'simligingiz holatini AI yordamida tekshiring</h1>
              <p>Barg yoki o'simlik suratini yuboring. AI ko'rinadigan belgilarni tahlil qilib, ehtimoliy sabablar va xavfsiz dastlabki tavsiyalarni beradi.</p>
              <button className="primary" onClick={startNew}>O'simlikni tekshirish</button>
            </section>
            <Disclaimer />
            <ol className="steps">
              <li>Suratga oling.</li>
              <li>O'simlik haqida ma'lumot kiriting.</li>
              <li>Dastlabki tahlilni oling.</li>
            </ol>
            <button className="link" onClick={() => setView("privacy")}>Maxfiylik haqida</button>
          </>
        )}

        {view === "form" && (
          <>
            <h2>Surat va ma'lumot</h2>
            {error && <p className="error" role="alert">{error}</p>}
            {img ? (
              <div className="preview">
                <img src={`data:${img.mime};base64,${img.base64}`} alt="Tanlangan o'simlik surati" />
                <button className="secondary" onClick={() => setImg(null)}>Suratni olib tashlash</button>
              </div>
            ) : (
              <div className="pickers">
                <label className="primary btn">Kamera bilan olish
                  <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <label className="secondary btn">Galereyadan tanlash
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
            )}

            <label className="field">O'simlik nomi
              <input value={name} disabled={unknown} maxLength={100} placeholder="Masalan: pomidor" onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="check"><input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} /> O'simlik nomini bilmayman</label>

            <details>
              <summary>Qo'shimcha ma'lumot (ixtiyoriy)</summary>
              <Sel label="Muammo qaysi qismida?" value={part} set={setPart} opts={PARTS} />
              <fieldset>
                <legend>Belgilar</legend>
                {SYMPTOMS.map((s) => (
                  <button key={s} type="button" aria-pressed={symptoms.includes(s)} className={`tag ${symptoms.includes(s) ? "on" : ""}`} onClick={() => toggle(s)}>{s}</button>
                ))}
              </fieldset>
              <Sel label="Qachondan beri kuzatilmoqda?" value={duration} set={setDuration} opts={DURATIONS} />
              <Sel label="Sug'orish holati" value={watering} set={setWatering} opts={WATERINGS} />
              <Sel label="O'simlik qayerda?" value={env} set={setEnv} opts={ENVIRONMENTS} />
              <label className="field">Viloyat yoki tuman
                <input value={region} maxLength={100} onChange={(e) => setRegion(e.target.value)} />
              </label>
              <label className="field">Qo'shimcha izoh
                <textarea value={notes} maxLength={1000} rows={3} onChange={(e) => setNotes(e.target.value)} />
              </label>
            </details>

            <label className="check consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Surat va kiritilgan ma'lumot tahlil uchun tashqi AI xizmatiga (Google Gemini) yuborilishiga roziman. <button type="button" className="link inline" onClick={() => setView("privacy")}>Batafsil</button></span>
            </label>
            <button className="primary" disabled={!canSubmit} onClick={submit}>Tahlil qilish</button>
          </>
        )}

        {view === "loading" && (
          <div className="loading" role="status" aria-live="polite">
            <div className="spinner" />
            <p>Tahlil qilinmoqda…</p>
          </div>
        )}

        {view === "result" && current && (
          <>
            <h2>{current.plantName}</h2>
            <Result a={current.result} />
            <button className="primary" onClick={startNew}>Yangi tahlil</button>
          </>
        )}

        {view === "history" && (
          <>
            <h2>Tahlillar tarixi</h2>
            <p className="muted">Tarix faqat shu telefonda saqlanadi, serverga yuborilmaydi.</p>
            {history.length === 0 && <p>Hali tahlil yo'q. Birinchi tahlilni boshlang.</p>}
            {history.map((h) => (
              <article className="hist" key={h.id}>
                <img src={h.thumb} alt="" />
                <div>
                  <h4>{h.plantName}</h4>
                  <p className="muted">{new Date(h.createdAt).toLocaleDateString("uz-UZ")}</p>
                  <p>{h.result.short_summary.slice(0, 90)}{h.result.short_summary.length > 90 ? "…" : ""}</p>
                  <div className="row">
                    <button className="link" onClick={() => { setCurrent(h); setView("result"); }}>Ochish</button>
                    {confirmId === h.id ? (
                      <button className="link danger" onClick={() => remove(h.id)}>Ha, o'chirish</button>
                    ) : (
                      <button className="link danger" onClick={() => setConfirmId(h.id)}>O'chirish</button>
                    )}
                  </div>
                </div>
              </article>
            ))}
            <button className="primary" onClick={startNew}>Yangi tahlil</button>
          </>
        )}

        {view === "privacy" && (
          <>
            <h2>Maxfiylik</h2>
            <p>Siz yuborgan surat va kiritgan ma'lumot faqat tahlil uchun tashqi AI xizmatiga (Google Gemini) yuboriladi. Ilova suratdan joylashuv (GPS) ma'lumotini olib tashlaydi.</p>
            <p>Tahlillar tarixi faqat telefoningizda saqlanadi. Uni istalgan vaqtda "Tarix" bo'limida o'chirishingiz mumkin. Ilovani o'chirsangiz, tarix ham o'chadi.</p>
            <p>Bizning serverimiz surat va matnni saqlamaydi. Ro'yxatdan o'tish talab qilinmaydi.</p>
            <p>AI natijasi dastlabki ma'lumot, xolos. Aniq xulosa uchun agronomga murojaat qiling.</p>
          </>
        )}
      </main>
    </div>
  );
}
