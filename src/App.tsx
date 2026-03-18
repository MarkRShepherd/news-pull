import { useState, useEffect } from "react";

interface Source {
  id: string;
  label: string;
  category: string;
  query: string;
}

interface Article {
  title: string;
  summary: string;
  url: string;
  date: string;
}

const DEFAULT_SOURCES: Source[] = [
  // Insurance - Casualty & Renewable Energy MGA focus
  { id: "coverager", label: "Coverager", category: "insurance", query: "site:coverager.com MGA casualty general liability workers compensation renewable energy" },
  { id: "insurance_journal", label: "Insurance Journal", category: "insurance", query: "site:insurancejournal.com casualty general liability auto liability workers compensation MGA renewable energy" },
  { id: "artemis", label: "Artemis", category: "insurance", query: "site:artemis.bm reinsurance casualty P&C renewable energy" },
  { id: "itl", label: "Insurance Thought Leadership", category: "insurance", query: "site:insurancethoughtleadership.com P&C casualty underwriting claims pricing MGA insurtech" },
  { id: "reinsurance_news", label: "Reinsurance News", category: "insurance", query: "site:reinsurancene.ws casualty P&C reinsurance renewable energy" },
  { id: "carrier_mgmt", label: "Carrier Management", category: "insurance", query: "site:carriermanagement.com MGA casualty workers compensation general liability" },
  // Data Engineering & Pipelines
  { id: "de_weekly", label: "Data Engineering Weekly", category: "data", query: "site:dataengineeringweekly.com data pipelines dbt dagster python" },
  { id: "dbt_blog", label: "dbt Blog", category: "data", query: "site:getdbt.com/blog dbt analytics engineering data modeling" },
  { id: "dagster_blog", label: "Dagster Blog", category: "data", query: "site:dagster.io/blog data pipelines orchestration python" },
  { id: "pydantic_blog", label: "Pydantic Blog", category: "data", query: "site:pydantic.dev/blog pydantic python data validation" },
  // AI/ML & Actuarial Tech
  { id: "the_batch", label: "The Batch (DeepLearning.AI)", category: "tech", query: "site:deeplearning.ai/the-batch AI ML insurance actuarial" },
  { id: "fastapi", label: "FastAPI / Tiangolo", category: "tech", query: "site:fastapi.tiangolo.com OR site:tiangolo.com fastapi python API" },
  { id: "towards_ds", label: "Towards Data Science", category: "tech", query: "site:towardsdatascience.com actuarial insurance python machine learning predictive modeling" },
];

const CATEGORY_COLORS: Record<string, { bg: string; badge: string; border: string }> = {
  insurance: { bg: "bg-blue-50", badge: "bg-blue-100 text-blue-700", border: "border-blue-200" },
  data: { bg: "bg-emerald-50", badge: "bg-emerald-100 text-emerald-700", border: "border-emerald-200" },
  tech: { bg: "bg-purple-50", badge: "bg-purple-100 text-purple-700", border: "border-purple-200" },
};

const CATEGORY_LABELS: Record<string, string> = { insurance: "Insurance", data: "Data Engineering", tech: "Tech" };
const CATEGORIES = ["insurance", "data", "tech"];

function loadSources(): Source[] {
  try {
    const saved = localStorage.getItem("news-pull-sources");
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_SOURCES;
}

function saveSources(sources: Source[]) {
  localStorage.setItem("news-pull-sources", JSON.stringify(sources));
}

export default function App() {
  const envKey = import.meta.env.VITE_ANTHROPIC_API_KEY as string | undefined;
  const [apiKey, setApiKey] = useState(envKey ?? "");
  const [keySubmitted, setKeySubmitted] = useState(!!envKey);
  const [sources, setSources] = useState<Source[]>(loadSources);
  const [selected, setSelected] = useState<string[]>(() => loadSources().map(s => s.id));
  const [results, setResults] = useState<Record<string, Article[]>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [fetched, setFetched] = useState(false);
  const [timeRange, setTimeRange] = useState<"week" | "month" | "quarter">("week");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editMode, setEditMode] = useState(false);

  // Add form state
  const [newLabel, setNewLabel] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newCategory, setNewCategory] = useState<string>("insurance");
  const [newKeywords, setNewKeywords] = useState("");

  useEffect(() => { saveSources(sources); }, [sources]);

  const toggleSource = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const addSource = () => {
    if (!newLabel.trim() || !newUrl.trim()) return;

    // Extract domain from URL
    let domain: string;
    try {
      domain = new URL(newUrl.startsWith("http") ? newUrl : `https://${newUrl}`).hostname;
    } catch {
      domain = newUrl.replace(/https?:\/\//, "").split("/")[0];
    }

    const id = newLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const keywords = newKeywords.trim() || domain;
    const query = `site:${domain} ${keywords}`;

    const source: Source = { id, label: newLabel.trim(), category: newCategory, query };
    setSources(prev => [...prev, source]);
    setSelected(prev => [...prev, id]);

    // Reset form
    setNewLabel("");
    setNewUrl("");
    setNewKeywords("");
    setNewCategory("insurance");
    setShowAddForm(false);
  };

  const removeSource = (id: string) => {
    setSources(prev => prev.filter(s => s.id !== id));
    setSelected(prev => prev.filter(x => x !== id));
    setResults(prev => { const next = { ...prev }; delete next[id]; return next; });
  };

  const resetToDefaults = () => {
    setSources(DEFAULT_SOURCES);
    setSelected(DEFAULT_SOURCES.map(s => s.id));
    setEditMode(false);
  };

  const fetchSource = async (source: Source) => {
    setLoading(prev => ({ ...prev, [source.id]: true }));
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-beta": "interleaved-thinking-2025-05-14",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          messages: [{
            role: "user",
            content: `Search for the 3 most recent articles or posts from ${source.label} published within the past ${timeRange === "week" ? "week" : timeRange === "month" ? "month" : "3 months"} using this query: "${source.query}". Only include articles published within this time period — skip anything older.

Context: The reader is an actuary at a P&C casualty MGA who also works in data engineering and data science. They care about:
- Insurance: casualty lines (general liability, auto liability, workers comp), renewable energy, MGA/carrier/reinsurer/broker dynamics, underwriting, claims, pricing, distribution, compliance
- Tech: data pipelines, Python, dbt, dagster, pydantic, FastAPI, analytics, AI/ML, predictive modeling

Prioritize articles most relevant to this profile. For each article found, return:
- Title
- A 1-2 sentence summary focusing on why it matters for this reader
- URL if available
- Approximate date if available

Format your response as a JSON array like:
[{"title": "...", "summary": "...", "url": "...", "date": "..."}]

Return ONLY the JSON array, no other text.`
          }]
        })
      });

      const data = await res.json();
      if (data.error) throw new Error(data.error.message);

      const textBlock = data.content?.find((b: any) => b.type === "text");
      if (!textBlock) throw new Error("No response text");

      let parsed: Article[];
      try {
        const clean = textBlock.text.replace(/```json|```/g, "").trim();
        parsed = JSON.parse(clean);
      } catch {
        parsed = [{ title: "Could not parse results", summary: textBlock.text.slice(0, 200), url: "", date: "" }];
      }

      setResults(prev => ({ ...prev, [source.id]: parsed }));
    } catch (e: any) {
      setResults(prev => ({ ...prev, [source.id]: [{ title: "Error", summary: e.message, url: "", date: "" }] }));
    }
    setLoading(prev => ({ ...prev, [source.id]: false }));
  };

  const fetchAll = async () => {
    setFetched(true);
    setResults({});
    const sourcesToFetch = sources.filter(s => selected.includes(s.id));
    await Promise.all(sourcesToFetch.map(fetchSource));
  };

  const grouped = CATEGORIES.map(cat => ({
    cat,
    sources: sources.filter(s => s.category === cat)
  }));

  if (!keySubmitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-md w-full">
          <h1 className="text-xl font-semibold text-gray-900 mb-1">Industry News Dashboard</h1>
          <p className="text-sm text-gray-500 mb-6">Enter your Anthropic API key to get started. Your key is used only in this session and never stored.</p>
          <input
            type="password"
            placeholder="sk-ant-..."
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && apiKey.startsWith("sk-")) setKeySubmitted(true); }}
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-gray-300"
          />
          <button
            onClick={() => { if (apiKey.startsWith("sk-")) setKeySubmitted(true); else setError("Key should start with sk-"); }}
            className="w-full bg-gray-900 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-gray-800 transition-colors"
          >
            Continue
          </button>
          {error && <p className="text-red-500 text-xs mt-3">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Industry News Dashboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">Insurtech & data engineering pulse</p>
          </div>
          <button
            onClick={fetchAll}
            disabled={selected.length === 0 || Object.values(loading).some(Boolean)}
            className="bg-gray-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-40 transition-colors"
          >
            {Object.values(loading).some(Boolean) ? "Fetching..." : "Fetch Latest"}
          </button>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Sources</p>
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-400 mr-2">Time range:</span>
              {([["week", "Past Week"], ["month", "Past Month"], ["quarter", "Past Quarter"]] as const).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setTimeRange(value)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
                    timeRange === value
                      ? "bg-gray-900 text-white border-gray-900"
                      : "bg-gray-50 text-gray-500 border-gray-200 hover:border-gray-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {grouped.map(({ cat, sources: catSources }) => (
              catSources.map(s => {
                const colors = CATEGORY_COLORS[cat];
                const active = selected.includes(s.id);
                return (
                  <span key={s.id} className="relative group inline-flex">
                    <button
                      onClick={() => toggleSource(s.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                        active
                          ? `${colors.bg} ${colors.badge} ${colors.border}`
                          : "bg-gray-50 text-gray-400 border-gray-200"
                      } ${editMode ? "pr-7" : ""}`}
                    >
                      {s.label}
                    </button>
                    {editMode && (
                      <button
                        onClick={(e) => { e.stopPropagation(); removeSource(s.id); }}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white rounded-full text-[10px] leading-none flex items-center justify-center hover:bg-red-600"
                        title={`Remove ${s.label}`}
                      >
                        x
                      </button>
                    )}
                  </span>
                );
              })
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-gray-100">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
            >
              {showAddForm ? "Cancel" : "+ Add source"}
            </button>
            <span className="text-gray-200">|</span>
            <button
              onClick={() => setEditMode(!editMode)}
              className={`text-xs font-medium transition-colors ${editMode ? "text-red-500 hover:text-red-600" : "text-gray-500 hover:text-gray-700"}`}
            >
              {editMode ? "Done editing" : "Edit sources"}
            </button>
            {editMode && (
              <>
                <span className="text-gray-200">|</span>
                <button
                  onClick={resetToDefaults}
                  className="text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors"
                >
                  Reset to defaults
                </button>
              </>
            )}
          </div>

          {/* Add source form */}
          {showAddForm && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Risk & Insurance"
                    value={newLabel}
                    onChange={e => setNewLabel(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Website URL</label>
                  <input
                    type="text"
                    placeholder="e.g. riskandinsurance.com"
                    value={newUrl}
                    onChange={e => setNewUrl(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Category</label>
                  <select
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300 bg-white"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{CATEGORY_LABELS[cat]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Keywords <span className="text-gray-300">(optional)</span></label>
                  <input
                    type="text"
                    placeholder="e.g. casualty MGA underwriting"
                    value={newKeywords}
                    onChange={e => setNewKeywords(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
                  />
                </div>
              </div>
              <button
                onClick={addSource}
                disabled={!newLabel.trim() || !newUrl.trim()}
                className="bg-gray-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-40 transition-colors"
              >
                Add Source
              </button>
            </div>
          )}
        </div>

        {fetched && grouped.map(({ cat, sources: catSources }) => {
          const activeSources = catSources.filter(s => selected.includes(s.id));
          if (!activeSources.length) return null;
          const colors = CATEGORY_COLORS[cat];
          return (
            <div key={cat} className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${colors.badge}`}>
                  {CATEGORY_LABELS[cat]}
                </span>
              </div>
              <div className="space-y-3">
                {activeSources.map(source => {
                  const items = results[source.id];
                  const isLoading = loading[source.id];
                  return (
                    <div key={source.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                      <div className={`px-5 py-3 border-b ${colors.border} ${colors.bg} flex items-center justify-between`}>
                        <span className="text-sm font-medium text-gray-800">{source.label}</span>
                        {isLoading && (
                          <span className="text-xs text-gray-400 animate-pulse">Loading...</span>
                        )}
                      </div>
                      {!isLoading && items && (
                        <div className="divide-y divide-gray-50">
                          {items.map((item, i) => (
                            <div key={i} className="px-5 py-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                  {item.url ? (
                                    <a href={item.url} target="_blank" rel="noreferrer"
                                      className="text-sm font-medium text-gray-900 hover:text-blue-600 leading-snug block mb-1">
                                      {item.title}
                                    </a>
                                  ) : (
                                    <p className="text-sm font-medium text-gray-900 leading-snug mb-1">{item.title}</p>
                                  )}
                                  <p className="text-xs text-gray-500 leading-relaxed">{item.summary}</p>
                                </div>
                                {item.date && (
                                  <span className="text-xs text-gray-400 whitespace-nowrap shrink-0">{item.date}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {!isLoading && !items && (
                        <div className="px-5 py-4 text-xs text-gray-400">Not fetched yet</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {!fetched && (
          <div className="text-center py-16 text-gray-400 text-sm">
            Select your sources above and click <strong>Fetch Latest</strong> to pull recent articles.
          </div>
        )}
      </div>
    </div>
  );
}
