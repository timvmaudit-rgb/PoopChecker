import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  RotateCw,
  SlidersHorizontal,
  MapPin,
  ExternalLink,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Database,
  ArrowUpDown,
  Info,
  Calendar,
  Layers,
  Trash2,
  Sparkles,
  Compass
} from "lucide-react";
import { useIndexedDB } from "./hooks/useIndexedDB";
import { Bench, RiskLevel } from "./types";

export default function App() {
  const [cityName, setCityName] = useState("");
  const [filter, setFilter] = useState<"all" | RiskLevel>("all");
  const [sortBy, setSortBy] = useState<"risk" | "distance">("risk");
  
  const {
    benches,
    trash,
    loading,
    error,
    progress,
    searchSummary,
    fetchCity,
    forceRefreshCity,
    getCacheAge,
  } = useIndexedDB();

  // Preset cities for fast AAA-level demoing
  const PRESETS = [
    { name: "Bochum", country: "DE" },
    { name: "Essen", country: "DE" },
    { name: "Heidelberg", country: "DE" },
    { name: "Kyoto", country: "JP" },
  ];

  // Initiate default lookup with Bochum or let user trigger
  const handlePresetSearch = (pName: string) => {
    setCityName(pName);
    fetchCity(pName);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cityName.trim()) {
      fetchCity(cityName);
    }
  };

  // Compute stats on the current search
  const stats = useMemo(() => {
    const total = benches.length;
    if (total === 0) return { total: 0, redCount: 0, yellowCount: 0, greenCount: 0, redPct: 0, yellowPct: 0, greenPct: 0 };

    let red = 0;
    let yellow = 0;
    let green = 0;

    benches.forEach((b) => {
      if (b.riskLevel === "RED") red++;
      else if (b.riskLevel === "YELLOW") yellow++;
      else green++;
    });

    return {
      total,
      redCount: red,
      yellowCount: yellow,
      greenCount: green,
      redPct: Math.round((red / total) * 100),
      yellowPct: Math.round((yellow / total) * 100),
      greenPct: Math.round((green / total) * 100),
    };
  }, [benches]);

  // Calculate Cache information
  const cacheDetails = useMemo(() => {
    if (!searchSummary || !searchSummary.lastFetchTime) return null;
    
    const lastFetch = searchSummary.lastFetchTime;
    const humanAge = getCacheAge(lastFetch);
    const expiryDate = new Date(lastFetch + 7 * 24 * 60 * 60 * 1000);
    const formattedExpiry = expiryDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });

    return {
      source: searchSummary.source,
      age: humanAge,
      expiry: formattedExpiry
    };
  }, [searchSummary, getCacheAge]);

  // Filter and Sort benches list
  const processedBenches = useMemo(() => {
    let list = [...benches];

    // Filter
    if (filter !== "all") {
      list = list.filter((b) => b.riskLevel === filter);
    }

    // Sort
    if (sortBy === "risk") {
      // Risk order: RED first, then YELLOW, then GREEN. Within same group, sort by distance ascending
      const levelMap: Record<RiskLevel, number> = { RED: 0, YELLOW: 1, GREEN: 2 };
      list.sort((a, b) => {
        const lvlDiff = levelMap[a.riskLevel] - levelMap[b.riskLevel];
        if (lvlDiff !== 0) return lvlDiff;
        // If equal levels, sort closer distance first
        const distA = a.nearestTrash?.distance ?? Infinity;
        const distB = b.nearestTrash?.distance ?? Infinity;
        return distA - distB;
      });
    } else {
      // Distance order: nearest trash first (Infinity/none goes last)
      list.sort((a, b) => {
        const distA = a.nearestTrash?.distance ?? Infinity;
        const distB = b.nearestTrash?.distance ?? Infinity;
        return distA - distB;
      });
    }

    return list;
  }, [benches, filter, sortBy]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans select-none overflow-x-hidden antialiased">
      {/* Visual background atmospheric map vibes */}
      <div className="absolute top-0 left-0 w-full h-[500px] pointer-events-none overflow-hidden bg-radial from-violet-950/20 via-zinc-950/0 to-zinc-950/0" />
      <div className="absolute top-1/2 left-1/4 w-[400px] h-[400px] pointer-events-none rounded-full bg-violet-900/5 blur-[120px]" />

      {/* Header telemetry rail */}
      <header className="border-b border-zinc-900 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40">
        <div id="main-header" className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600/10 border border-orange-500/20 flex items-center justify-center shadow-[0_0_15px_rgba(234,88,12,0.1)]">
              <Sparkles className="w-5 h-5 text-orange-500 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white uppercase font-sans">
                  PoopCheck
                </h1>
                <span className="text-[10px] bg-orange-500/10 text-orange-400 border border-orange-500/30 font-mono px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                  v0.0.1
                </span>
              </div>
              <p className="text-xs text-zinc-500 font-mono uppercase tracking-wider">
                Bench-to-Trash Boundary Diagnostics
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-zinc-400">
            <Database className="w-3.5 h-3.5 text-zinc-500" />
            <span>IndexedDB Caching Engine</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 relative z-10 flex flex-col gap-8">
        
        {/* Row 1: Search Control Grid */}
        <section id="search-section" className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Panel Left: Search Input & Presets */}
          <div className="md:col-span-2 bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 backdrop-blur-sm shadow-xl flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-4 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-500" />
                Select Analysis Grid
              </h2>

              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <div className="absolute left-4 text-zinc-500 pointer-events-none">
                  <Search className="w-5 h-5" />
                </div>
                <input
                  type="text"
                  placeholder="Enter city name (e.g., Bochum, Essen, Kyoto)..."
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-zinc-700 hover:border-zinc-800 rounded-xl pl-12 pr-32 py-3.5 text-sm text-white placeholder-zinc-500 focus:outline-none transition-all font-mono"
                  disabled={loading}
                />
                <button
                  type="submit"
                  disabled={loading || !cityName.trim()}
                  className="absolute right-2 px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-semibold text-xs uppercase tracking-wider rounded-lg transition-all shadow-[0_4px_12px_rgba(234,88,12,0.2)] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {loading ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    "Trigger Scan"
                  )}
                </button>
              </form>

              {/* Preset Targets */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">Presets:</span>
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    onClick={() => handlePresetSearch(p.name)}
                    disabled={loading}
                    className="px-2.5 py-1 text-xs font-mono border border-zinc-800/80 bg-zinc-900/60 hover:bg-zinc-800 hover:text-white rounded-md transition-all text-zinc-400 cursor-pointer disabled:opacity-50"
                  >
                    {p.name} <span className="opacity-40 text-[9px]">{p.country}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Cache Status Banner */}
            {cacheDetails && (
              <div className="mt-6 pt-4 border-t border-zinc-900/80 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <div className="flex items-center gap-2">
                  <div className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </div>
                  <span className="text-zinc-500 uppercase">Status:</span>
                  <span className="text-zinc-300 font-semibold uppercase tracking-wider">
                    {cacheDetails.source === "cache" 
                      ? `LOADED FROM CACHE (${cacheDetails.age})` 
                      : "FETCHED LIVE"}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-zinc-500">EXPIRES: {cacheDetails.expiry}</span>
                  <button
                    onClick={() => forceRefreshCity(searchSummary!.cityName)}
                    className="flex items-center gap-1 text-orange-400 hover:text-orange-300 transition-colors uppercase font-bold text-[10px] tracking-wider"
                    title="Bypass cache and force update from Overpass"
                    disabled={loading}
                  >
                    <RotateCw className="w-3 h-3" /> Force Refresh
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Panel Right: System Diagnostics & Risk Level Legend */}
          <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 backdrop-blur-sm shadow-xl flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-3 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-orange-500" />
                Boundary Indicators
              </h2>
              <p className="text-xs text-zinc-500 mb-4 leading-relaxed font-mono">
                Risk calculation relies on exact geodetic distance between public benches and disposal receptacles.
              </p>

              {/* Legends list */}
              <div className="space-y-3 font-mono text-xs">
                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-red-950/20 border border-red-500/20">
                  <div className="w-2 h-2 rounded-full bg-red-500 mt-1.5 shadow-[0_0_8px_rgba(239,68,68,0.7)]" />
                  <div>
                    <div className="font-bold text-red-400 uppercase tracking-tight">RED (0m – 5m)</div>
                    <div className="text-[10px] text-red-200/50 leading-relaxed">Toxic proximity zone. Severe odor/poop hazard. Avoid extended sitting.</div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-amber-950/25 border border-amber-500/20">
                  <div className="w-2 h-2 rounded-full bg-amber-500 mt-1.5 shadow-[0_0_8px_rgba(245,158,11,0.7)]" />
                  <div>
                    <div className="font-bold text-amber-500 uppercase tracking-tight">YELLOW (5m – 20m)</div>
                    <div className="text-[10px] text-amber-200/50 leading-relaxed">Mild proximity zone. Disposals/recycling bins observable; localized scent waves.</div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
                  <div>
                    <div className="font-bold text-emerald-400 uppercase tracking-tight font-sans">GREEN (&gt;20m)</div>
                    <div className="text-[10px] text-emerald-200/50 leading-relaxed">Pristine sanctuary. Zero localized waste receptacles in smelling vectors.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Loading overlay panel */}
        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-12 text-center shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-orange-600 via-amber-500 to-rose-600 animate-pulse" />
              <div className="flex flex-col items-center justify-center gap-4">
                <div className="relative">
                  <RotateCw className="w-10 h-10 text-orange-500 animate-spin" />
                  <div className="absolute inset-0 bg-orange-500/10 blur-xl rounded-full" />
                </div>
                <div className="font-mono text-sm text-zinc-300 font-bold tracking-wider uppercase animate-pulse">
                  GRID ANALYSIS IN PROGRESS
                </div>
                
                {/* Secondary status stream */}
                <div className="max-w-md bg-zinc-950 border border-zinc-900 px-4 py-2.5 rounded-lg text-xs font-mono text-zinc-500 flex items-center justify-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping" />
                  <span>{progress}</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error panel */}
        <AnimatePresence>
          {error && !loading && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="bg-red-950/20 border border-red-500/30 text-red-200 p-5 rounded-2xl flex items-start gap-4 shadow-xl"
            >
              <div className="p-2 bg-red-500/10 rounded-lg text-red-400 mt-0.5">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-sm tracking-wide uppercase text-red-400 font-mono">SCAN DIAGNOSTIC FAILURE</h3>
                <p className="text-xs mt-1 text-red-200/80 leading-relaxed font-mono">{error}</p>
                <div className="mt-3 flex gap-4">
                  <button
                    onClick={() => {
                      if (cityName.trim()) {
                        fetchCity(cityName, true);
                      }
                    }}
                    className="text-[10px] font-mono font-bold tracking-wider uppercase text-red-400 hover:text-red-300 transition-colors cursor-pointer border border-red-500/20 px-2 py-1 rounded bg-red-950/20"
                  >
                    🚀 RETRY LIVE WITH PURGE
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Results layout */}
        {benches.length > 0 && !loading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
            
            {/* Stats Sidebar */}
            <div className="space-y-6">
              
              {/* Statistical distribution board */}
              <div id="stats" className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 backdrop-blur-sm shadow-xl font-mono">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-4 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-zinc-400" />
                  ANALYSIS METRICS
                </h3>

                {/* Main counter dial */}
                <div className="bg-zinc-950/60 border border-zinc-900 rounded-xl p-4 text-center mb-6">
                  <div className="text-5xl font-bold text-white tracking-tighter">
                    {stats.total}
                  </div>
                  <span className="text-[10px] text-zinc-500 uppercase tracking-widest">Calculated Benches</span>
                </div>

                {/* Progress scales bar */}
                <div className="space-y-4">
                  {/* RED scale */}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-red-400 font-extrabold flex items-center gap-1">
                        🔴 RED ZONE
                      </span>
                      <span className="text-zinc-400">
                        {stats.redCount} ({stats.redPct}%)
                      </span>
                    </div>
                    {/* Visual meter */}
                    <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900">
                      <div
                        className="h-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]"
                        style={{ width: `${stats.redPct}%` }}
                      />
                    </div>
                  </div>

                  {/* YELLOW scale */}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-amber-500 font-extrabold flex items-center gap-1">
                        🟡 WARNING ZONE
                      </span>
                      <span className="text-zinc-400">
                        {stats.yellowCount} ({stats.yellowPct}%)
                      </span>
                    </div>
                    {/* Visual meter */}
                    <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900">
                      <div
                        className="h-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"
                        style={{ width: `${stats.yellowPct}%` }}
                      />
                    </div>
                  </div>

                  {/* GREEN scale */}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-emerald-400 font-extrabold flex items-center gap-1">
                        🟢 PRISTINE ZONE
                      </span>
                      <span className="text-zinc-400">
                        {stats.greenCount} ({stats.greenPct}%)
                      </span>
                    </div>
                    {/* Visual meter */}
                    <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900">
                      <div
                        className="h-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                        style={{ width: `${stats.greenPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Expiry summary */}
                {searchSummary && (
                  <div className="mt-6 pt-4 border-t border-zinc-900 text-[10px] text-zinc-500 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 opacity-60" />
                      <span>CACHE EXPIRE ON: {cacheDetails?.expiry}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 opacity-60" />
                      <span className="uppercase">STORED TRASH NODES: {trash.length}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Tips for city planners or users */}
              <div className="bg-zinc-900/20 border border-zinc-900 p-5 rounded-2xl space-y-3">
                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-mono">BENCH ADVISORY</h4>
                <p className="text-xs text-zinc-500 leading-relaxed font-mono">
                  Benches categorized as <span className="text-red-400">RED</span> have public dustbins within standard smelling radius. Ideal in winters to reduce walking; critical in summer heat indexes.
                </p>
              </div>
            </div>

            {/* List and Filters */}
            <div className="md:col-span-2 flex flex-col gap-6">
              
              {/* Filter controls heading */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900/30 border border-zinc-800/60 p-4 rounded-xl backdrop-blur-sm">
                
                {/* Left: Filter Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider mr-2 flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Filter:
                  </span>
                  
                  <button
                    onClick={() => setFilter("all")}
                    className={`px-3 py-1 text-xs font-mono font-bold tracking-tight rounded-md border transition-all cursor-pointer ${
                      filter === "all"
                        ? "bg-zinc-800 text-white border-zinc-700"
                        : "bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-white"
                    }`}
                  >
                    ALL [{benches.length}]
                  </button>

                  <button
                    onClick={() => setFilter("RED")}
                    className={`px-3 py-1 text-xs font-mono font-bold tracking-tight rounded-md border transition-all cursor-pointer ${
                      filter === "RED"
                        ? "bg-red-950/60 text-red-400 border-red-500/40"
                        : "bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-red-400"
                    }`}
                  >
                    🔴 RED [{stats.redCount}]
                  </button>

                  <button
                    onClick={() => setFilter("YELLOW")}
                    className={`px-3 py-1 text-xs font-mono font-bold tracking-tight rounded-md border transition-all cursor-pointer ${
                      filter === "YELLOW"
                        ? "bg-amber-950/60 text-amber-500 border-amber-500/40"
                        : "bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-amber-500"
                    }`}
                  >
                    🟡 YELLOW [{stats.yellowCount}]
                  </button>

                  <button
                    onClick={() => setFilter("GREEN")}
                    className={`px-3 py-1 text-xs font-mono font-bold tracking-tight rounded-md border transition-all cursor-pointer ${
                      filter === "GREEN"
                        ? "bg-emerald-950/60 text-emerald-400 border-emerald-500/40"
                        : "bg-zinc-950 border-zinc-900 text-zinc-300 hover:text-emerald-400"
                    }`}
                  >
                    🟢 GREEN [{stats.greenCount}]
                  </button>
                </div>

                {/* Right: Sort controls */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider flex items-center gap-1">
                    <ArrowUpDown className="w-3.5 h-3.5" /> Sort:
                  </span>
                  
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                    <button
                      onClick={() => setSortBy("risk")}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider rounded-md transition-all cursor-pointer ${
                        sortBy === "risk"
                          ? "bg-zinc-800 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      Risk (Worst First)
                    </button>
                    <button
                      onClick={() => setSortBy("distance")}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider rounded-md transition-all cursor-pointer ${
                        sortBy === "distance"
                          ? "bg-zinc-800 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      Distance
                    </button>
                  </div>
                </div>
              </div>

              {/* Bench Cards dynamic stream */}
              <div id="bench-list" className="space-y-4">
                {processedBenches.length === 0 ? (
                  <div className="text-center py-16 border border-dashed border-zinc-900 bg-zinc-950/20 rounded-2xl">
                    <SlidersHorizontal className="w-8 h-8 text-zinc-700 mx-auto mb-3" />
                    <p className="text-sm font-mono text-zinc-500 uppercase tracking-wider">
                      Zero matching benches found under filter &apos;{filter}&apos;
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {processedBenches.map((bench) => {
                      const ageFormatted = getCacheAge(bench.lastUpdated);
                      
                      return (
                        <div
                          key={bench.id}
                          className={`relative border rounded-2xl bg-zinc-900/30 overflow-hidden backdrop-blur-sm transition-all duration-300 hover:bg-zinc-900/50 hover:border-zinc-700/60 ${
                            bench.riskLevel === "RED"
                              ? "border-red-950/40 hover:shadow-[0_0_20px_rgba(239,68,68,0.04)]"
                              : bench.riskLevel === "YELLOW"
                              ? "border-amber-950/40 hover:shadow-[0_0_20px_rgba(245,158,11,0.04)]"
                              : "border-zinc-900 hover:shadow-[0_0_20px_rgba(24,24,27,0.4)]"
                          }`}
                        >
                          {/* Colored category strip on left side of the card */}
                          <div
                            className={`absolute top-0 bottom-0 left-0 w-1 ${
                              bench.riskLevel === "RED"
                                ? "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,1)]"
                                : bench.riskLevel === "YELLOW"
                                ? "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,1)]"
                                : "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,1)]"
                            }`}
                          />

                          <div className="p-5 pl-7">
                            
                            {/* Card grid header */}
                            <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full ${
                                    bench.riskLevel === "RED"
                                      ? "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,1)]"
                                      : bench.riskLevel === "YELLOW"
                                      ? "bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,1)]"
                                      : "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,1)]"
                                  }`}
                                />
                                <span className="font-mono text-sm font-bold text-white uppercase tracking-tight">
                                  BENCH #{bench.id}
                                </span>
                              </div>

                              {/* External OSM navigation anchors */}
                              <div className="flex items-center gap-2">
                                <a
                                  href={`https://www.openstreetmap.org/node/${bench.id}`}
                                  target="_blank"
                                  referrerPolicy="no-referrer"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-zinc-400 hover:text-white uppercase tracking-widest transition-all cursor-pointer bg-zinc-950 border border-zinc-800 hover:border-zinc-700 px-2.5 py-1 rounded-lg"
                                >
                                  View Bench <ExternalLink className="w-3 h-3" />
                                </a>
                                {bench.nearestTrash && (
                                  <a
                                    href={`https://www.openstreetmap.org/node/${bench.nearestTrash.id}`}
                                    target="_blank"
                                    referrerPolicy="no-referrer"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-orange-400 border border-orange-500/20 bg-orange-500/5 hover:bg-orange-500/15 hover:text-orange-300 uppercase tracking-widest transition-all cursor-pointer px-2.5 py-1 rounded-lg"
                                  >
                                    View Disposal <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* Risk parameters dashboard row */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-4 font-mono text-xs">
                              
                              {/* 1. Proximity Meter block */}
                              <div className="bg-zinc-950/65 border border-zinc-900 rounded-xl p-3 flex flex-col justify-between">
                                <span className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1 block">
                                  NEAREST DISPOSAL
                                </span>
                                <div>
                                  {bench.nearestTrash ? (
                                    <span
                                      className={`text-sm font-extrabold pb-0.5 block ${
                                        bench.riskLevel === "RED"
                                          ? "text-red-400"
                                          : bench.riskLevel === "YELLOW"
                                          ? "text-amber-500"
                                          : "text-emerald-400"
                                      }`}
                                    >
                                      {bench.nearestTrash.distance}m
                                    </span>
                                  ) : (
                                    <span className="text-sm font-extrabold text-zinc-400 block pb-0.5">
                                      Infinity
                                    </span>
                                  )}
                                  <span className="text-[9px] text-zinc-600 block uppercase font-bold tracking-tight">
                                    {bench.riskLevel === "RED"
                                      ? "🔴 DANGER ZONE"
                                      : bench.riskLevel === "YELLOW"
                                      ? "🟡 WARNING COOLDOWN"
                                      : "🟢 ALL CLEAN"}
                                  </span>
                                </div>
                              </div>

                              {/* 2. Receptacle parameters block */}
                              <div className="bg-zinc-950/65 border border-zinc-900 rounded-xl p-3 flex flex-col justify-between">
                                <span className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1 block">
                                  RECEPTACLE TYPE
                                </span>
                                <div>
                                  <span className="text-sm font-semibold text-zinc-300 capitalize block pb-0.5">
                                    {bench.nearestTrash
                                      ? bench.nearestTrash.type === "recycling"
                                        ? "Recycling Center"
                                        : "Waste Basket"
                                      : "None Configured"}
                                  </span>
                                  <span className="text-[9px] text-zinc-600 block uppercase font-bold tracking-tight">
                                    {bench.nearestTrash ? (
                                      <a
                                        href={`https://www.openstreetmap.org/node/${bench.nearestTrash.id}`}
                                        target="_blank"
                                        referrerPolicy="no-referrer"
                                        rel="noopener noreferrer"
                                        className="text-orange-400/80 hover:text-orange-400 underline transition-colors cursor-pointer inline-flex items-center gap-0.5"
                                      >
                                        OSM Node: #{bench.nearestTrash.id}
                                      </a>
                                    ) : (
                                      "No interference nearby"
                                    )}
                                  </span>
                                </div>
                              </div>

                              {/* 3. Coordinates geographic block */}
                              <div className="bg-zinc-950/65 border border-zinc-900 rounded-xl p-3 flex flex-col justify-between">
                                <span className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1 block">
                                  LATITUDE / LONGITUDE
                                </span>
                                <div>
                                  <span className="text-xs text-zinc-300 block font-bold leading-normal">
                                    lat: {bench.lat.toFixed(5)}
                                  </span>
                                  <span className="text-xs text-zinc-300 block font-bold leading-normal">
                                    lon: {bench.lon.toFixed(5)}
                                  </span>
                                </div>
                              </div>

                            </div>

                            {/* Render osm metadata tags to show technical art fidelity */}
                            {Object.keys(bench.osmTags).length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5 items-center">
                                <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest mr-1">OSM TAGS:</span>
                                {Object.entries(bench.osmTags).map(([key, val]) => (
                                  <span
                                    key={key}
                                    className="bg-zinc-950 border border-zinc-900 text-zinc-400 text-[10px] font-mono px-2 py-0.5 rounded-md"
                                  >
                                    {key}: <span className="text-zinc-500">{val}</span>
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Refresh relative status index */}
                            <div className="mt-4 pt-3 border-t border-zinc-950 text-[10px] font-mono text-zinc-600 uppercase tracking-wider flex items-center justify-between">
                              <span>Diagnostics recorded</span>
                              <span>Synced {ageFormatted || "recently"}</span>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* Empty state dashboard before query */}
        {benches.length === 0 && !loading && !error && (
          <div className="max-w-lg w-full mx-auto text-center py-16 px-4 bg-zinc-900/20 border border-zinc-900/60 rounded-3xl backdrop-blur-sm mt-8">
            <div className="w-16 h-16 bg-zinc-950 border border-zinc-800 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-2xl relative">
              <Compass className="w-7 h-7 text-orange-500 animate-spin-pulse" />
              <div className="absolute inset-0 bg-orange-500/5 blur-lg rounded-full" />
            </div>
            <h3 className="text-lg font-bold text-white uppercase tracking-wider font-sans mb-2">
              Ready for Diagnostics scan
            </h3>
            <p className="text-xs text-zinc-500 leading-relaxed font-mono max-w-sm mx-auto mb-6">
              Enter a target city name above to load local municipality map nodes. The system will look up coordinates, compute bench-to-trash smelling proximity ranges, and save local checkpoints directly to IndexedDB.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => handlePresetSearch("Bochum")}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-850 hover:border-zinc-700 text-xs font-mono uppercase tracking-wider rounded-xl transition-all w-full sm:w-auto"
              >
                Scan Bochum, DE
              </button>
              <button
                onClick={() => handlePresetSearch("Kyoto")}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-850 hover:border-zinc-700 text-xs font-mono uppercase tracking-wider rounded-xl transition-all w-full sm:w-auto"
              >
                Scan Kyoto, JP
              </button>
            </div>
          </div>
        )}

      </main>

      {/* Aesthetic AAA console status footer banner */}
      <footer className="border-t border-zinc-900 mt-auto py-5 bg-zinc-950/40">
        <div id="main-footer" className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[10px] text-zinc-650">
          <div className="text-zinc-600 uppercase tracking-widest">
            POOPCHECK TACTICAL APPARATUS &middot; NO MAP OVERLAY SPECIALTY
          </div>
          <div className="flex items-center gap-3">
            <span className="text-zinc-650 uppercase">User: <span className="text-zinc-500">tim.woell@gmail.com</span></span>
            <span className="text-zinc-700">|</span>
            <span className="text-zinc-650 uppercase">SYSTEM: ONLINE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
