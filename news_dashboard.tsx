import { useState } from "react";

const SOURCES = [
  { id: "coverager", label: "Coverager", category: "insurance", query: "site:coverager.com insurance MGA insurtech" },
  { id: "insurance_journal", label: "Insurance Journal", category: "insurance", query: "site:insurancejournal.com insurtech MGA" },
  { id: "artemis", label: "Artemis", category: "insurance", query: "site:artemis.bm reinsurance" },
  { id: "itl", label: "Insurance Thought Leadership", category: "insurance", query: "site:insurancethoughtleadership.com insurance technology" },
  { id: "de_weekly", label: "Data Engineering Weekly", category: "data", query: "site:dataengineeringweekly.com data engineering" },
  { id: "dbt_blog", label: "dbt Blog", category: "data", query: "site:getdbt.com/blog analytics engineering" },
  { id: "pragmatic_eng", label: "The Pragmatic Engineer", category: "data", query: "site:pragmaticengineer.com engineering" },
  { id: "the_batch", label: "The Batch (DeepLearning.AI)", category: "tech", query: "site:deeplearning.ai/the-batch AI" },
];

const CATEGORY_COLORS = {
  insurance: { bg: "bg-blue-50", badge: "bg-blue-100 text-blue-700", border: "border-blue-200" },
  data: { bg: "bg-emerald-50", badge: "bg-emerald-100 text-emerald-700", border: "border-emerald-200" },
  tech: { bg: "bg-purple-50", badge: "bg-purple-100 text-purple-700", border: "border-purple-200" },
};

const CATEGORY_LABELS = { insurance: "Insurance", data: "Data Engineering", tech: "Tech" };

export default function App() {
  const [apiKey, setApiKey] = useState("");
  const [keySubmitted, setKeySubmitted] = useState(false);
  const [selected, setSelected] = useState(SOURCES.map(s => s.id));
  const [results, setResults] = useState({});
  const [loading, setLoading] = useState({});
  const [error, setError] = useState("");
  const [fetched, setFetched] = useState(false);

  const toggleSource = (id) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const fetchSource = async (source) => {
    setLoading(prev => ({ ...prev, [source.id]: true }));
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-beta": "interleaved-thinking-2025-05-14"
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          messages: [{
            role: "user",
            content: `Search for the 3 most recent articles or posts from ${source.label} using this query: "${source.query}". 
            
For each article found, return:
- Title
- A 1-2 sentence summary of what it's about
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

      const textBlock = data.content?.find(b => b.type === "text");
      if (!textBlock) throw new Error("No response text");

      let parsed;
      try {
        const clean = textBlock.text.replace(/```json|```/g, "").trim();
        parsed = JSON.parse(clean);
      } catch {
        parsed = [{ title: "Could not parse results", summary: textBlock.text.slice(0, 200), url: "", date: "" }];
      }

      setResults(prev => ({ ...prev, [source.id]: parsed }));
    } catch (e) {
      setResults(prev => ({ ...prev, [source.id]: [{ title: "Error", summary: e.message, url: "", date: "" }] }));
    }
    setLoading(prev => ({ ...prev, [source.id]: false }));
  };

  const fetchAll = async () => {
    setFetched(true);
    setResults({});
    const sourcesToFetch = SOURCES.filter(s => selected.includes(s.id));
    await Promise.all(sourcesToFetch.map(fetchSource));
  };

  const grouped = ["insurance", "data", "tech"].map(cat => ({
    cat,
    sources: SOURCES.filter(s => s.category === cat)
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
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-gray-300"
          />
          <button
            onClick={() => { if (apiKey.startsWith("sk-")) setKeySubmitted(true); else setError("Key should start with sk-ant-"); }}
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
        {/* Header */}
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

        {/* Source selector */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 mb-6">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Sources</p>
          <div className="flex flex-wrap gap-2">
            {grouped.map(({ cat, sources }) => (
              sources.map(s => {
                const colors = CATEGORY_COLORS[cat];
                const active = selected.includes(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => toggleSource(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      active
                        ? `${colors.bg} ${colors.badge} ${colors.border}`
                        : "bg-gray-50 text-gray-400 border-gray-200"
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })
            ))}
          </div>
        </div>

        {/* Results */}
        {fetched && grouped.map(({ cat, sources }) => {
          const activeSources = sources.filter(s => selected.includes(s.id));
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
