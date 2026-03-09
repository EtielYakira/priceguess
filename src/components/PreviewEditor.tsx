import { useState, useCallback, useEffect } from "react";
import strings from "../i18n/he.json";

type ColorVar = {
  name: string;
  label: string;
  value: string;
};

type TokenGroup = {
  title: string;
  tokens: ColorVar[];
};

/* ── Complete light-mode token set (must match theme.css :root) ── */
const LIGHT_TOKENS: TokenGroup[] = [
  {
    title: "Brand",
    tokens: [
      { name: "--color-primary", label: "Primary", value: "#2563eb" },
      { name: "--color-primary-light", label: "Primary Light", value: "#60a5fa" },
      { name: "--color-primary-dark", label: "Primary Dark", value: "#1d4ed8" },
    ],
  },
  {
    title: "Surfaces",
    tokens: [
      { name: "--color-bg-body", label: "Body BG", value: "#2563eb" },
      { name: "--color-bg-page", label: "Page BG", value: "#f8fafc" },
      { name: "--color-bg-card-solid", label: "Card BG", value: "#ffffff" },
      { name: "--color-bg-input", label: "Input BG", value: "#ffffff" },
      { name: "--color-bg-subtle", label: "Subtle BG", value: "#eff6ff" },
    ],
  },
  {
    title: "Text",
    tokens: [
      { name: "--color-text-primary", label: "Text Primary", value: "#1e293b" },
      { name: "--color-text-secondary", label: "Text Secondary", value: "#475569" },
      { name: "--color-text-muted", label: "Text Muted", value: "#94a3b8" },
      { name: "--color-text-inverse", label: "Text Inverse", value: "#f8fafc" },
    ],
  },
  {
    title: "Status",
    tokens: [
      { name: "--color-correct", label: "Correct", value: "#059669" },
      { name: "--color-correct-bg", label: "Correct BG", value: "#ecfdf5" },
      { name: "--color-correct-border", label: "Correct Border", value: "#a7f3d0" },
      { name: "--color-near", label: "Near", value: "#d97706" },
      { name: "--color-near-bg", label: "Near BG", value: "#fffbeb" },
      { name: "--color-near-border", label: "Near Border", value: "#fde68a" },
      { name: "--color-far", label: "Far", value: "#dc2626" },
      { name: "--color-far-bg", label: "Far BG", value: "#fef2f2" },
      { name: "--color-far-border", label: "Far Border", value: "#fecaca" },
    ],
  },
  {
    title: "Borders",
    tokens: [
      { name: "--color-border", label: "Border", value: "#e2e8f0" },
      { name: "--color-border-input", label: "Input Border", value: "#bfdbfe" },
      { name: "--color-border-input-focus", label: "Input Focus", value: "#3b82f6" },
    ],
  },
];

/* ── Complete dark-mode token set (must match theme.css .dark) ── */
const DARK_TOKENS: TokenGroup[] = [
  {
    title: "Brand",
    tokens: [
      { name: "--color-primary", label: "Primary", value: "#60a5fa" },
      { name: "--color-primary-light", label: "Primary Light", value: "#93c5fd" },
      { name: "--color-primary-dark", label: "Primary Dark", value: "#3b82f6" },
    ],
  },
  {
    title: "Surfaces",
    tokens: [
      { name: "--color-bg-body", label: "Body BG", value: "#0f172a" },
      { name: "--color-bg-page", label: "Page BG", value: "#1e293b" },
      { name: "--color-bg-card-solid", label: "Card BG", value: "#334155" },
      { name: "--color-bg-input", label: "Input BG", value: "#1e293b" },
      { name: "--color-bg-subtle", label: "Subtle BG", value: "#172554" },
    ],
  },
  {
    title: "Text",
    tokens: [
      { name: "--color-text-primary", label: "Text Primary", value: "#e2e8f0" },
      { name: "--color-text-secondary", label: "Text Secondary", value: "#94a3b8" },
      { name: "--color-text-muted", label: "Text Muted", value: "#64748b" },
      { name: "--color-text-inverse", label: "Text Inverse", value: "#1e293b" },
    ],
  },
  {
    title: "Status",
    tokens: [
      { name: "--color-correct", label: "Correct", value: "#34d399" },
      { name: "--color-correct-bg", label: "Correct BG", value: "#064e3b4d" },
      { name: "--color-correct-border", label: "Correct Border", value: "#34d3994d" },
      { name: "--color-near", label: "Near", value: "#fbbf24" },
      { name: "--color-near-bg", label: "Near BG", value: "#78350f4d" },
      { name: "--color-near-border", label: "Near Border", value: "#fbbf244d" },
      { name: "--color-far", label: "Far", value: "#f87171" },
      { name: "--color-far-bg", label: "Far BG", value: "#991b1b4d" },
      { name: "--color-far-border", label: "Far Border", value: "#f871714d" },
    ],
  },
  {
    title: "Borders",
    tokens: [
      { name: "--color-border", label: "Border", value: "#475569" },
      { name: "--color-border-input", label: "Input Border", value: "#475569" },
      { name: "--color-border-input-focus", label: "Input Focus", value: "#60a5fa" },
    ],
  },
];

/** Flatten token groups into a flat array */
function flattenGroups(groups: TokenGroup[]): ColorVar[] {
  return groups.flatMap((g) => g.tokens);
}

/** Read the actual computed CSS variable value from the document */
function readCSSVar(name: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw || "";
}

export default function PreviewEditor() {
  const [lightGroups, setLightGroups] = useState<TokenGroup[]>(LIGHT_TOKENS);
  const [darkGroups, setDarkGroups] = useState<TokenGroup[]>(DARK_TOKENS);
  const [editedStrings, setEditedStrings] = useState<Record<string, string>>({});
  const [copiedCSS, setCopiedCSS] = useState(false);
  const [copiedJSON, setCopiedJSON] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState<"colors" | "strings">("colors");

  /** On mount, read actual CSS variable values from the document */
  useEffect(() => {
    const dark = document.documentElement.classList.contains("dark");
    setIsDark(dark);

    // Read current (active mode) CSS vars and sync to the matching state
    const syncGroup = (groups: TokenGroup[]): TokenGroup[] =>
      groups.map((g) => ({
        ...g,
        tokens: g.tokens.map((t) => {
          const live = readCSSVar(t.name);
          return live ? { ...t, value: live } : t;
        }),
      }));

    if (dark) {
      setDarkGroups(syncGroup(DARK_TOKENS));
    } else {
      setLightGroups(syncGroup(LIGHT_TOKENS));
    }
  }, []);

  /** Apply a set of CSS variables to the document */
  const applyColors = useCallback((groups: TokenGroup[]) => {
    for (const g of groups) {
      for (const t of g.tokens) {
        document.documentElement.style.setProperty(t.name, t.value);
      }
    }
  }, []);

  const toggleDark = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("priceguess-theme", next ? "dark" : "light");
    applyColors(next ? darkGroups : lightGroups);
  };

  const updateToken = useCallback(
    (mode: "light" | "dark", groupIdx: number, tokenIdx: number, value: string) => {
      const setter = mode === "light" ? setLightGroups : setDarkGroups;
      setter((prev) => {
        const next = prev.map((g, gi) =>
          gi !== groupIdx
            ? g
            : {
                ...g,
                tokens: g.tokens.map((t, ti) => (ti !== tokenIdx ? t : { ...t, value })),
              }
        );
        // Apply live if this is the active mode
        const isActiveMode = (mode === "dark") === document.documentElement.classList.contains("dark");
        if (isActiveMode) {
          document.documentElement.style.setProperty(next[groupIdx].tokens[tokenIdx].name, value);
        }
        return next;
      });
    },
    []
  );

  // ── Strings helpers ──
  const flattenStrings = (obj: Record<string, unknown>, prefix = ""): Record<string, string> => {
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === "string") result[path] = value;
      else if (typeof value === "object" && value !== null)
        Object.assign(result, flattenStrings(value as Record<string, unknown>, path));
    }
    return result;
  };

  const unflattenStrings = (flat: Record<string, string>): Record<string, unknown> => {
    const result: Record<string, unknown> = {};
    for (const [path, value] of Object.entries(flat)) {
      const keys = path.split(".");
      let cur: Record<string, unknown> = result;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!(keys[i] in cur) || typeof cur[keys[i]] !== "object") cur[keys[i]] = {};
        cur = cur[keys[i]] as Record<string, unknown>;
      }
      cur[keys[keys.length - 1]] = value;
    }
    return result;
  };

  const allStrings = flattenStrings(strings);

  const generateCSS = () => {
    const lightLines = flattenGroups(lightGroups).map((c) => `  ${c.name}: ${c.value};`);
    const darkLines = flattenGroups(darkGroups).map((c) => `  ${c.name}: ${c.value};`);
    return `:root {\n${lightLines.join("\n")}\n}\n\n.dark {\n${darkLines.join("\n")}\n}`;
  };

  const copyCSS = async () => {
    try {
      await navigator.clipboard.writeText(generateCSS());
      setCopiedCSS(true);
      setTimeout(() => setCopiedCSS(false), 2000);
    } catch { /* ignore */ }
  };

  const copyJSON = async () => {
    const edited = { ...allStrings, ...editedStrings };
    const nested = unflattenStrings(edited);
    try {
      await navigator.clipboard.writeText(JSON.stringify(nested, null, 2));
      setCopiedJSON(true);
      setTimeout(() => setCopiedJSON(false), 2000);
    } catch { /* ignore */ }
  };

  const activeGroups = isDark ? darkGroups : lightGroups;
  const cv = (name: string) => {
    for (const g of activeGroups) {
      const found = g.tokens.find((t) => t.name === name);
      if (found) return found.value;
    }
    return "";
  };

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto p-6" dir="ltr">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">🎨 Preview Editor</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Edit all CSS design tokens live. Changes apply instantly.
          </p>
        </div>
        <button
          onClick={toggleDark}
          className={`flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold shadow-md transition-all duration-300 active:scale-95 ${
            isDark
              ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-900 hover:from-amber-500 hover:to-yellow-400"
              : "bg-gradient-to-r from-slate-700 to-slate-800 text-white hover:from-slate-800 hover:to-slate-900"
          }`}
        >
          {isDark ? "☀️ Switch to Light" : "🌙 Switch to Dark"}
        </button>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1">
        <button
          onClick={() => setActiveTab("colors")}
          className={`flex-1 rounded-xl px-4 py-2 text-sm font-bold transition-all ${
            activeTab === "colors"
              ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
          }`}
        >
          🎨 Design Tokens
        </button>
        <button
          onClick={() => setActiveTab("strings")}
          className={`flex-1 rounded-xl px-4 py-2 text-sm font-bold transition-all ${
            activeTab === "strings"
              ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
          }`}
        >
          📝 Text Strings
        </button>
      </div>

      {/* ══ Colors Tab ══ */}
      {activeTab === "colors" && (
        <>
          {/* Side-by-side light/dark panels */}
          <div className="grid gap-6 lg:grid-cols-2">
            <TokenPanel
              modeLabel="☀️ Light Mode"
              groups={lightGroups}
              isActive={!isDark}
              onUpdate={(gi, ti, v) => updateToken("light", gi, ti, v)}
            />
            <TokenPanel
              modeLabel="🌙 Dark Mode"
              groups={darkGroups}
              isActive={isDark}
              onUpdate={(gi, ti, v) => updateToken("dark", gi, ti, v)}
            />
          </div>

          {/* Copy CSS */}
          <div className="flex justify-center">
            <button
              onClick={copyCSS}
              className="rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95"
            >
              {copiedCSS ? "✓ Copied!" : "📋 Copy Both Themes as CSS"}
            </button>
          </div>

          {/* ── Live Preview ── */}
          <section className="card-themed rounded-2xl p-6 border border-slate-200 dark:border-slate-600">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
              👁️ Live Preview — {isDark ? "Dark Mode" : "Light Mode"}
            </h2>
            <div className="space-y-4">
              {/* Page + text preview */}
              <div
                className="rounded-2xl p-4 border"
                style={{ backgroundColor: cv("--color-bg-page"), borderColor: cv("--color-border") }}
              >
                <p className="text-sm font-bold mb-1" style={{ color: cv("--color-text-primary") }}>
                  Primary text on page background
                </p>
                <p className="text-xs" style={{ color: cv("--color-text-secondary") }}>
                  Secondary text — readable but quieter
                </p>
                <p className="text-[10px] mt-1" style={{ color: cv("--color-text-muted") }}>
                  Muted text — hints and captions
                </p>
              </div>

              {/* Status colors */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "✓ Correct", color: cv("--color-correct"), bg: cv("--color-correct-bg"), border: cv("--color-correct-border") },
                  { label: "↑ Near", color: cv("--color-near"), bg: cv("--color-near-bg"), border: cv("--color-near-border") },
                  { label: "↓ Far", color: cv("--color-far"), bg: cv("--color-far-bg"), border: cv("--color-far-border") },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-2xl p-3 text-center border-2"
                    style={{ backgroundColor: s.bg, borderColor: s.border }}
                  >
                    <p className="text-xs font-bold" style={{ color: s.color }}>{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Card-on-page preview */}
              <div className="rounded-2xl overflow-hidden border" style={{ borderColor: cv("--color-border") }}>
                <div
                  className="px-4 py-2 text-xs font-bold"
                  style={{ backgroundColor: cv("--color-bg-body"), color: cv("--color-text-inverse") }}
                >
                  Header (body BG color)
                </div>
                <div className="px-4 py-3" style={{ backgroundColor: cv("--color-bg-page") }}>
                  <div
                    className="rounded-xl p-3 border"
                    style={{
                      backgroundColor: cv("--color-bg-card-solid"),
                      borderColor: cv("--color-border"),
                    }}
                  >
                    <p className="text-xs font-bold" style={{ color: cv("--color-text-primary") }}>Card (elevated)</p>
                    <p className="text-[10px]" style={{ color: cv("--color-text-secondary") }}>Card content</p>
                    <div className="mt-2 flex gap-2 flex-wrap">
                      <button
                        className="rounded-lg px-3 py-1.5 text-[10px] font-bold"
                        style={{ backgroundColor: cv("--color-primary"), color: cv("--color-text-inverse") }}
                      >
                        Primary Button
                      </button>
                      <button
                        className="rounded-lg px-3 py-1.5 text-[10px] font-bold border"
                        style={{
                          backgroundColor: cv("--color-bg-subtle"),
                          borderColor: cv("--color-border"),
                          color: cv("--color-primary"),
                        }}
                      >
                        Secondary
                      </button>
                      <input
                        className="rounded-lg border px-2 py-1 text-[10px]"
                        style={{
                          backgroundColor: cv("--color-bg-input"),
                          borderColor: cv("--color-border-input"),
                          color: cv("--color-text-primary"),
                        }}
                        placeholder="Input field"
                        readOnly
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* ══ Strings Tab ══ */}
      {activeTab === "strings" && (
        <section className="card-themed rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">📝 Text Strings (he.json)</h2>
            <button
              onClick={copyJSON}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-blue-700 active:scale-95"
            >
              {copiedJSON ? "✓ Copied!" : "Copy JSON"}
            </button>
          </div>
          <div className="max-h-[32rem] overflow-y-auto space-y-2 pr-1">
            {Object.entries(allStrings).map(([path, value]) => (
              <div key={path} className="flex flex-col gap-1 rounded-lg bg-slate-50 dark:bg-slate-700/30 p-2">
                <label className="text-[10px] font-mono text-slate-400">{path}</label>
                <input
                  type="text"
                  dir="rtl"
                  defaultValue={value}
                  onChange={(e) => setEditedStrings((prev) => ({ ...prev, [path]: e.target.value }))}
                  className="w-full rounded bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600 focus:border-blue-400 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   Token Panel — shows one mode's design tokens
   grouped by category (Brand, Surfaces, Text, etc.)
   ═══════════════════════════════════════════ */
function TokenPanel({
  modeLabel,
  groups,
  isActive,
  onUpdate,
}: {
  modeLabel: string;
  groups: TokenGroup[];
  isActive: boolean;
  onUpdate: (groupIdx: number, tokenIdx: number, value: string) => void;
}) {
  return (
    <div
      className={`rounded-2xl p-5 transition-all duration-300 ${
        isActive
          ? "card-themed ring-2 ring-blue-400/40"
          : "bg-slate-50 dark:bg-slate-800/40 opacity-60 border border-dashed border-slate-300 dark:border-slate-600"
      }`}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{modeLabel}</h3>
        {isActive && (
          <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
            Active
          </span>
        )}
      </div>

      <div className="space-y-4">
        {groups.map((group, gi) => (
          <div key={group.title}>
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
              {group.title}
            </p>
            <div className="grid gap-1.5">
              {group.tokens.map((token, ti) => (
                <div
                  key={token.name}
                  className="flex items-center gap-2 rounded-lg bg-white/70 dark:bg-slate-700/30 px-2 py-1.5"
                >
                  <input
                    type="color"
                    value={token.value.startsWith("#") && token.value.length <= 7 ? token.value : "#000000"}
                    onChange={(e) => onUpdate(gi, ti, e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border-0 shrink-0"
                  />
                  <div
                    className="w-6 h-6 rounded border border-slate-200 dark:border-slate-600 shrink-0"
                    style={{ backgroundColor: token.value }}
                    title="Actual color (including rgba)"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate">
                      {token.label}
                    </p>
                    <input
                      type="text"
                      value={token.value}
                      onChange={(e) => onUpdate(gi, ti, e.target.value)}
                      className="w-full bg-transparent text-[10px] text-slate-400 dark:text-slate-500 border-none p-0 focus:outline-none font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
