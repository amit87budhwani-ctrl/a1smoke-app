import React, { useState, useEffect, useMemo } from "react";
import { Check, Download, ChevronLeft, ChevronRight, AlertCircle, Calculator, History, Lock, Unlock, Trash2, TrendingUp, TrendingDown } from "lucide-react";

/* ==========================================================================
   Employee Daily Cash Entry — A1 Smoke
   - Enter TODAY's shift data
   - Review the last 7 days (read-only unless unlocked)
   - Persists to localStorage (survives across sessions)
   - Export CSV anytime
   ========================================================================== */

const STORAGE_KEY = "daily_entries_v1";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const blankEntry = (dateStr) => ({
  date: dateStr,
  gmNumber: "",
  gmIn: "",
  gmOut: "",
  freePlay: "",
  cashBack: "",
  cashDrop: "",
  payroll: "",
  atm: "",
  vendor: "",
  expense: "",
  deposit: "",
  notes: "",
  submittedAt: null,
  submittedBy: "",
});

const isoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const prettyDate = (iso) => {
  const [y, m, d] = iso.split("-");
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  return dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
};

const shortDate = (iso) => {
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}`;
};

const dayName = (iso) => {
  const [y, m, d] = iso.split("-");
  return DAYS[new Date(Number(y), Number(m) - 1, Number(d)).getDay()];
};

const num = (v) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? 0 : Number(v));

const money = (n) => {
  const v = Number(n) || 0;
  const abs = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < 0 ? `-$${abs}` : `$${abs}`;
};

const derived = (e) => {
  const gmDiff = num(e.gmIn) - num(e.gmOut) - num(e.freePlay) - num(e.cashBack);
  const netDrop = num(e.cashDrop) - num(e.payroll) - num(e.atm) - num(e.vendor) - num(e.expense);
  const totalDrop = gmDiff + netDrop;
  return { gmDiff, netDrop, totalDrop };
};

export default function DailyEntryApp() {
  const [entries, setEntries] = useState({});   // { "2026-04-23": {...} }
  const [loading, setLoading] = useState(true);
  const [viewDate, setViewDate] = useState(isoDate(new Date()));
  const [screen, setScreen] = useState("today"); // "today" | "history"
  const [employeeName, setEmployeeName] = useState("");
  const [toast, setToast] = useState(null);
  const [unlocked, setUnlocked] = useState(false);

  const todayIso = isoDate(new Date());

  /* ----- Load from storage ----- */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setEntries(parsed.entries || {});
        setEmployeeName(parsed.employeeName || "");
      }
    } catch (e) {
      console.error("Load failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  /* ----- Persist ----- */
  const persist = (newEntries, newName) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        entries: newEntries ?? entries,
        employeeName: newName ?? employeeName,
      }));
    } catch (e) {
      setToast({ type: "error", msg: "Couldn't save. Try again." });
    }
  };

  const showToast = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 2800);
  };

  /* ----- Get or create current entry ----- */
  const currentEntry = entries[viewDate] || blankEntry(viewDate);
  const isToday = viewDate === todayIso;
  const isSubmitted = !!currentEntry.submittedAt;
  const canEdit = isToday || unlocked || !isSubmitted;

  /* ----- Update field ----- */
  const updateField = (field, value) => {
    const newEntry = { ...currentEntry, [field]: value };
    const newEntries = { ...entries, [viewDate]: newEntry };
    setEntries(newEntries);
    persist(newEntries);
  };

  /* ----- Submit today ----- */
  const submit = async () => {
    if (!employeeName.trim()) {
      showToast("error", "Please enter your name first");
      return;
    }
    const e = currentEntry;
    const anyFilled = [e.gmIn, e.gmOut, e.cashDrop].some((v) => v !== "" && v !== null && v !== undefined);
    if (!anyFilled) {
      showToast("error", "Fill in at least GM In, GM Out, or Cash Drop");
      return;
    }
    const submitted = {
      ...e,
      submittedAt: new Date().toISOString(),
      submittedBy: employeeName.trim(),
    };
    const newEntries = { ...entries, [viewDate]: submitted };
    setEntries(newEntries);
    persist(newEntries, employeeName.trim());
    showToast("success", "Saved! Good work.");
    setUnlocked(false);
  };

  /* ----- History: last 7 days ----- */
  const history = useMemo(() => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = isoDate(d);
      const e = entries[iso];
      out.push({
        date: iso,
        entry: e,
        derived: e ? derived(e) : null,
      });
    }
    return out; // most recent first
  }, [entries]);

  /* ----- CSV export ----- */
  const exportCSV = () => {
    const sorted = Object.keys(entries).sort();
    if (sorted.length === 0) {
      showToast("error", "No entries to export yet");
      return;
    }
    const header = [
      "Date", "Day", "Submitted By", "Submitted At",
      "GM #",
      "GM In", "GM Out", "Free Play", "Cash Back", "GM Diff",
      "Cash Drop", "Payroll", "ATM", "Vendor", "Expense", "Net Drop",
      "Total Drop", "Deposit", "Notes",
    ];
    const rows = [header.join(",")];
    sorted.forEach((iso) => {
      const e = entries[iso];
      const d = derived(e);
      const row = [
        iso,
        dayName(iso),
        `"${(e.submittedBy || "").replace(/"/g, '""')}"`,
        e.submittedAt || "",
        `"${(e.gmNumber || "").toString().replace(/"/g, '""')}"`,
        num(e.gmIn), num(e.gmOut), num(e.freePlay), num(e.cashBack), d.gmDiff,
        num(e.cashDrop), num(e.payroll), num(e.atm), num(e.vendor), num(e.expense), d.netDrop,
        d.totalDrop, num(e.deposit),
        `"${(e.notes || "").replace(/"/g, '""')}"`,
      ];
      rows.push(row.join(","));
    });
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daily_cash_${sorted[0]}_to_${sorted[sorted.length - 1]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", `Exported ${sorted.length} days`);
  };

  /* ----- Delete entry (with confirm) ----- */
  const deleteEntry = async () => {
    if (!confirm(`Delete the entry for ${prettyDate(viewDate)}? This cannot be undone.`)) return;
    const newEntries = { ...entries };
    delete newEntries[viewDate];
    setEntries(newEntries);
    persist(newEntries);
    showToast("success", "Entry deleted");
    setUnlocked(false);
  };

  /* ----- Live calcs for current entry ----- */
  const calc = derived(currentEntry);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-slate-400">Loading…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif' }}>
      <style>{`
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        input[type=number] { -moz-appearance: textfield; }
        .num { font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; }
        .big-input { font-size: 28px; font-weight: 600; }
        .big-input:focus { outline: none; }
      `}</style>

      {/* Header */}
      <header className="bg-slate-900 text-white sticky top-0 z-20 shadow-lg">
        <div className="max-w-xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] tracking-widest text-amber-400 font-semibold uppercase">A1 Smoke · Covington</div>
            <div className="text-lg font-semibold">Daily Cash Entry</div>
          </div>
          <button onClick={exportCSV} className="p-3 rounded-full bg-slate-800 hover:bg-slate-700 active:bg-slate-600 transition-colors" title="Export CSV">
            <Download size={20} />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="max-w-xl mx-auto px-4 flex">
          <TabBtn active={screen === "today"} onClick={() => { setScreen("today"); setViewDate(todayIso); setUnlocked(false); }}>
            Today
          </TabBtn>
          <TabBtn active={screen === "history"} onClick={() => setScreen("history")}>
            <History size={15} className="inline mr-1.5 -mt-0.5" />Last 7 Days
          </TabBtn>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 animate-[slideDown_.25s_ease-out]">
          <div className={`px-5 py-3 rounded-full shadow-2xl text-white font-medium text-sm flex items-center gap-2 ${
            toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
          }`}>
            {toast.type === "success" ? <Check size={16} /> : <AlertCircle size={16} />}
            {toast.msg}
          </div>
        </div>
      )}

      <main className="max-w-xl mx-auto px-4 py-5 pb-28">
        {screen === "today" ? (
          <EntryScreen
            entry={currentEntry}
            updateField={updateField}
            calc={calc}
            isToday={isToday}
            isSubmitted={isSubmitted}
            canEdit={canEdit}
            unlocked={unlocked}
            setUnlocked={setUnlocked}
            viewDate={viewDate}
            setViewDate={setViewDate}
            todayIso={todayIso}
            employeeName={employeeName}
            setEmployeeName={(n) => { setEmployeeName(n); persist(null, n); }}
            submit={submit}
            deleteEntry={deleteEntry}
          />
        ) : (
          <HistoryScreen
            history={history}
            onOpen={(iso) => { setViewDate(iso); setScreen("today"); setUnlocked(false); }}
          />
        )}
      </main>
    </div>
  );
}

/* =================== Tab Button =================== */
function TabBtn({ active, onClick, children }) {
  return (
    <button onClick={onClick}
      className={`flex-1 py-3 text-sm font-medium tracking-wide border-b-2 transition-colors ${
        active ? "border-amber-400 text-white" : "border-transparent text-slate-400 hover:text-slate-200"
      }`}>
      {children}
    </button>
  );
}

/* =================== ENTRY SCREEN =================== */
function EntryScreen({ entry, updateField, calc, isToday, isSubmitted, canEdit, unlocked, setUnlocked, viewDate, setViewDate, todayIso, employeeName, setEmployeeName, submit, deleteEntry }) {

  const shiftDay = (delta) => {
    const [y, m, d] = viewDate.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    // Don't allow future dates beyond today
    if (isoDate(dt) > todayIso) return;
    setViewDate(isoDate(dt));
    setUnlocked(false);
  };

  return (
    <div className="space-y-4">

      {/* Date pill */}
      <div className="flex items-center justify-between bg-white rounded-2xl px-3 py-2.5 shadow-sm border border-slate-200">
        <button onClick={() => shiftDay(-1)} className="p-2 rounded-full hover:bg-slate-100 active:bg-slate-200">
          <ChevronLeft size={22} />
        </button>
        <div className="text-center">
          <div className="text-[10px] tracking-widest text-slate-400 uppercase font-semibold">
            {isToday ? "Today" : "Viewing"}
          </div>
          <div className="font-semibold text-slate-800">{prettyDate(viewDate)}</div>
        </div>
        <button onClick={() => shiftDay(1)} disabled={viewDate >= todayIso}
          className="p-2 rounded-full hover:bg-slate-100 active:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed">
          <ChevronRight size={22} />
        </button>
      </div>

      {/* Employee name */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
        <label className="block text-[10px] tracking-widest text-slate-500 uppercase font-semibold mb-2">
          Your Name
        </label>
        <input type="text" value={employeeName} onChange={(e) => setEmployeeName(e.target.value)}
          placeholder="Enter your name"
          className="w-full text-lg font-medium text-slate-800 border-b-2 border-slate-200 focus:border-amber-500 focus:outline-none pb-1" />
      </div>

      {/* Submitted banner */}
      {isSubmitted && (
        <div className={`rounded-2xl p-4 border flex items-center gap-3 ${
          unlocked ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200"
        }`}>
          {unlocked ? <Unlock size={20} className="text-amber-700 shrink-0" /> : <Check size={20} className="text-emerald-700 shrink-0" />}
          <div className="flex-1">
            <div className={`font-semibold ${unlocked ? "text-amber-900" : "text-emerald-900"}`}>
              {unlocked ? "Editing enabled" : "Already submitted"}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Submitted {new Date(entry.submittedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              {entry.submittedBy && <> by <span className="font-medium">{entry.submittedBy}</span></>}
            </div>
          </div>
          {!unlocked ? (
            <button onClick={() => setUnlocked(true)}
              className="text-xs font-medium px-3 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 active:bg-emerald-100">
              Edit
            </button>
          ) : (
            <button onClick={() => setUnlocked(false)}
              className="text-xs font-medium px-3 py-2 rounded-lg bg-white border border-amber-300 text-amber-700 hover:bg-amber-50 active:bg-amber-100">
              Lock
            </button>
          )}
        </div>
      )}

      {/* GAME MACHINES */}
      <Section title="Game Machines" accent="slate">
        <GmNumberInput value={entry.gmNumber} onChange={(v) => updateField("gmNumber", v)} disabled={!canEdit} />
        <BigNumInput label="GM In" sublabel="Money in" value={entry.gmIn} onChange={(v) => updateField("gmIn", v)} disabled={!canEdit} />
        <BigNumInput label="GM Out" sublabel="Money out" value={entry.gmOut} onChange={(v) => updateField("gmOut", v)} disabled={!canEdit} />
        <div className="grid grid-cols-2 gap-3">
          <SmallNumInput label="Free Play" value={entry.freePlay} onChange={(v) => updateField("freePlay", v)} disabled={!canEdit} />
          <SmallNumInput label="Cash Back" value={entry.cashBack} onChange={(v) => updateField("cashBack", v)} disabled={!canEdit} />
        </div>
        <DerivedPill label="GM Net Drop" value={calc.gmDiff} tone={calc.gmDiff >= 0 ? "emerald" : "rose"}
          formula="(In − Out − Free Play − Cash Back)" />
      </Section>

      {/* STORE CASH */}
      <Section title="Store Cash" accent="amber">
        <BigNumInput label="Cash Drop" sublabel="Store sales cash" value={entry.cashDrop} onChange={(v) => updateField("cashDrop", v)} disabled={!canEdit} />
        <div className="grid grid-cols-2 gap-3">
          <SmallNumInput label="Payroll Paid" value={entry.payroll} onChange={(v) => updateField("payroll", v)} disabled={!canEdit} />
          <SmallNumInput label="ATM Load" value={entry.atm} onChange={(v) => updateField("atm", v)} disabled={!canEdit} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <SmallNumInput label="Vendor Pay" value={entry.vendor} onChange={(v) => updateField("vendor", v)} disabled={!canEdit} />
          <SmallNumInput label="Other Expense" value={entry.expense} onChange={(v) => updateField("expense", v)} disabled={!canEdit} />
        </div>
        <DerivedPill label="Store Net Drop" value={calc.netDrop} tone={calc.netDrop >= 0 ? "emerald" : "rose"}
          formula="(Cash Drop − Payroll − ATM − Vendor − Expense)" />
      </Section>

      {/* BANK */}
      <Section title="Bank" accent="slate">
        <BigNumInput label="Deposit Made" sublabel="Sent to bank" value={entry.deposit} onChange={(v) => updateField("deposit", v)} disabled={!canEdit} />
      </Section>

      {/* NOTES */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
        <label className="block text-[10px] tracking-widest text-slate-500 uppercase font-semibold mb-2">
          Notes (optional)
        </label>
        <textarea value={entry.notes || ""} onChange={(e) => updateField("notes", e.target.value)}
          disabled={!canEdit}
          placeholder="Anything unusual? Write it here."
          rows={2}
          className="w-full text-[15px] text-slate-800 border border-slate-200 rounded-xl p-3 focus:outline-none focus:border-amber-500 disabled:bg-slate-50 disabled:text-slate-500 resize-none" />
      </div>

      {/* Total drop hero */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-1">
          <div className="text-[10px] tracking-widest text-amber-400 uppercase font-semibold flex items-center gap-1.5">
            <Calculator size={14} /> Today's Total Drop
          </div>
          {calc.totalDrop >= 0 ? <TrendingUp size={18} className="text-emerald-400" /> : <TrendingDown size={18} className="text-rose-400" />}
        </div>
        <div className="num text-4xl font-bold">{money(calc.totalDrop)}</div>
        <div className="text-xs text-slate-400 mt-1">
          GM Drop + Store Drop = {money(calc.gmDiff)} + {money(calc.netDrop)}
        </div>
      </div>

      {/* Submit button */}
      {canEdit && (
        <button onClick={submit}
          className="w-full bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-semibold py-5 rounded-2xl shadow-lg text-lg transition-colors flex items-center justify-center gap-2">
          <Check size={22} />
          {isSubmitted ? "Update Entry" : "Submit Today's Entry"}
        </button>
      )}

      {/* Delete (only for submitted + unlocked non-today) */}
      {isSubmitted && unlocked && !isToday && (
        <button onClick={deleteEntry}
          className="w-full text-rose-600 hover:text-rose-700 text-sm font-medium py-3 flex items-center justify-center gap-2">
          <Trash2 size={16} /> Delete this entry
        </button>
      )}
    </div>
  );
}

/* =================== Section wrapper =================== */
function Section({ title, accent, children }) {
  const barColor = accent === "amber" ? "bg-amber-400" : "bg-slate-800";
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
        <div className={`w-1 h-5 rounded-full ${barColor}`}></div>
        <h2 className="text-[11px] tracking-widest text-slate-700 uppercase font-bold">{title}</h2>
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </div>
  );
}

/* =================== Big currency input =================== */
function BigNumInput({ label, sublabel, value, onChange, disabled }) {
  return (
    <div className={`rounded-xl border-2 transition-colors p-3 ${
      disabled ? "bg-slate-50 border-slate-200" : "bg-white border-slate-200 focus-within:border-amber-500"
    }`}>
      <div className="flex items-baseline justify-between mb-1">
        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">{label}</label>
        {sublabel && <span className="text-[10px] text-slate-400 italic">{sublabel}</span>}
      </div>
      <div className="flex items-baseline">
        <span className={`text-2xl font-semibold mr-1 ${disabled ? "text-slate-300" : value ? "text-slate-800" : "text-slate-300"}`}>$</span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="0.00"
          className={`big-input num w-full bg-transparent ${disabled ? "text-slate-400" : "text-slate-900"} placeholder-slate-300`}
        />
      </div>
    </div>
  );
}

/* =================== GM Report Number input =================== */
function GmNumberInput({ value, onChange, disabled }) {
  return (
    <div className={`rounded-xl border-2 transition-colors p-3 ${
      disabled ? "bg-slate-50 border-slate-200" : "bg-white border-slate-200 focus-within:border-amber-500"
    }`}>
      <div className="flex items-baseline justify-between mb-1">
        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">GM # <span className="text-rose-500">*</span></label>
        <span className="text-[10px] text-slate-400 italic">Daily report number</span>
      </div>
      <div className="flex items-baseline">
        <span className={`text-2xl font-semibold mr-1 ${value ? "text-slate-800" : "text-slate-300"}`}>#</span>
        <input
          type="text"
          inputMode="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="e.g. 793 or 807-808"
          className={`big-input num w-full bg-transparent ${disabled ? "text-slate-400" : "text-slate-900"} placeholder-slate-300`}
        />
      </div>
    </div>
  );
}

/* =================== Smaller input for secondary fields =================== */
function SmallNumInput({ label, value, onChange, disabled }) {
  return (
    <div className={`rounded-xl border-2 transition-colors p-2.5 ${
      disabled ? "bg-slate-50 border-slate-200" : "bg-white border-slate-200 focus-within:border-amber-500"
    }`}>
      <label className="block text-[10px] font-semibold text-slate-600 uppercase tracking-wide mb-1">{label}</label>
      <div className="flex items-baseline">
        <span className={`text-lg font-medium mr-0.5 ${value ? "text-slate-700" : "text-slate-300"}`}>$</span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="0"
          className="num w-full text-lg font-semibold bg-transparent focus:outline-none text-slate-800 disabled:text-slate-400 placeholder-slate-300"
        />
      </div>
    </div>
  );
}

/* =================== Derived pill =================== */
function DerivedPill({ label, value, tone, formula }) {
  const bg = tone === "emerald" ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200";
  const text = tone === "emerald" ? "text-emerald-800" : "text-rose-800";
  return (
    <div className={`rounded-xl border px-4 py-3 ${bg}`}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className={`text-[10px] tracking-widest uppercase font-bold ${text}`}>{label}</div>
          <div className="text-[10px] text-slate-500 italic mt-0.5">{formula}</div>
        </div>
        <div className={`num text-xl font-bold ${text}`}>{money(value)}</div>
      </div>
    </div>
  );
}

/* =================== HISTORY SCREEN =================== */
function HistoryScreen({ history, onOpen }) {
  const filled = history.filter((h) => h.entry);
  const totals = filled.reduce(
    (acc, h) => ({
      gmDiff: acc.gmDiff + h.derived.gmDiff,
      netDrop: acc.netDrop + h.derived.netDrop,
      totalDrop: acc.totalDrop + h.derived.totalDrop,
      cashDrop: acc.cashDrop + num(h.entry.cashDrop),
      deposit: acc.deposit + num(h.entry.deposit),
    }),
    { gmDiff: 0, netDrop: 0, totalDrop: 0, cashDrop: 0, deposit: 0 }
  );

  return (
    <div className="space-y-4">
      {/* 7-day summary */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-lg">
        <div className="text-[10px] tracking-widest text-amber-400 uppercase font-semibold mb-3">Last 7 Days Summary</div>
        <div className="grid grid-cols-2 gap-4">
          <Stat label="GM Drop" value={money(totals.gmDiff)} />
          <Stat label="Store Drop" value={money(totals.cashDrop)} />
          <Stat label="Bank Deposits" value={money(totals.deposit)} />
          <Stat label="Total Drop" value={money(totals.totalDrop)} emphasis />
        </div>
        <div className="mt-3 pt-3 border-t border-slate-700 text-xs text-slate-400">
          {filled.length} of 7 days entered
        </div>
      </div>

      {/* List */}
      <div className="space-y-2">
        {history.map((h, i) => (
          <HistoryRow key={h.date} item={h} onOpen={() => onOpen(h.date)} />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, emphasis }) {
  return (
    <div>
      <div className="text-[10px] tracking-widest text-slate-400 uppercase font-semibold mb-1">{label}</div>
      <div className={`num ${emphasis ? "text-2xl font-bold text-amber-400" : "text-lg font-semibold text-white"}`}>{value}</div>
    </div>
  );
}

function HistoryRow({ item, onOpen }) {
  const { date, entry, derived: d } = item;
  const hasEntry = !!entry;
  const isToday = date === isoDate(new Date());

  return (
    <button onClick={onOpen}
      className="w-full bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-amber-400 active:bg-slate-50 transition-colors text-left">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 text-center">
            <div className="text-[10px] tracking-widest text-slate-400 uppercase font-semibold">{dayName(date).slice(0, 3)}</div>
            <div className="text-xl font-bold text-slate-800">{shortDate(date).split("/")[1]}</div>
          </div>
          <div className="flex-1">
            {hasEntry ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="text-sm font-semibold text-slate-800">
                    {isToday && <span className="text-amber-600">Today · </span>}
                    Total: {money(d.totalDrop)}
                  </div>
                  {entry.submittedAt && <Check size={13} className="text-emerald-600" />}
                </div>
                {entry.gmNumber && (
                  <div className="text-[11px] text-slate-600 mt-0.5 font-medium">
                    GM #<span className="num">{entry.gmNumber}</span>
                  </div>
                )}
                <div className="text-xs text-slate-500 mt-0.5">
                  GM {money(d.gmDiff)} · Store {money(d.netDrop)} · Deposit {money(num(entry.deposit))}
                </div>
                {entry.submittedBy && (
                  <div className="text-[10px] text-slate-400 mt-0.5 italic">by {entry.submittedBy}</div>
                )}
              </>
            ) : (
              <>
                <div className="text-sm text-slate-400 italic">No entry yet</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {isToday ? "Tap to enter today's numbers" : "Tap to add"}
                </div>
              </>
            )}
          </div>
        </div>
        <ChevronRight size={18} className="text-slate-300" />
      </div>
    </button>
  );
}
