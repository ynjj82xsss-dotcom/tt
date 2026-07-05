import React, { useState } from "react";
import { 
  Grid, 
  AlignLeft, 
  Sparkles, 
  BrainCircuit, 
  Terminal, 
  Activity, 
  Shield, 
  Check, 
  Zap, 
  Globe, 
  HelpCircle,
  FileText
} from "lucide-react";
import { motion } from "motion/react";
import Markdown from "react-markdown";

interface BentoFormatterProps {
  content: string;
  renderStandardMarkdown: () => React.ReactNode;
}

interface BentoItem {
  id: number;
  title: string;
  body: string;
  size: "small" | "medium" | "large";
  icon: React.ReactNode;
}

export const BentoFormatter: React.FC<BentoFormatterProps> = ({
  content,
  renderStandardMarkdown
}) => {
  const [viewMode, setViewMode] = useState<"bento" | "standard">("bento");

  // Determine if content is structured enough for Bento grid
  // Standard split pattern: splits on "### " or "## " headers
  const sections = content.split(/\n(?:###|##)\s+/);
  const isEligible = sections.length >= 3; // Must have at least 3 distinct blocks/headers

  if (!isEligible) {
    return <>{renderStandardMarkdown()}</>;
  }

  // Parse sections into Bento items
  const bentoItems: BentoItem[] = [];
  
  // The first block before the first heading is the intro text
  const introText = sections[0].trim();

  // Helper to assign rich semantic icons to cards
  const getBentoIcon = (title: string, index: number) => {
    const lowerTitle = title.toLowerCase();
    if (lowerTitle.includes("security") || lowerTitle.includes("безопасность") || lowerTitle.includes("защита")) {
      return <Shield className="w-4 h-4 text-emerald-500" />;
    }
    if (lowerTitle.includes("code") || lowerTitle.includes("код") || lowerTitle.includes("программ") || lowerTitle.includes("скрипт")) {
      return <Terminal className="w-4 h-4 text-[#E28D5E]" />;
    }
    if (lowerTitle.includes("performance") || lowerTitle.includes("производительность") || lowerTitle.includes("скорость") || lowerTitle.includes("быстро")) {
      return <Zap className="w-4 h-4 text-amber-500" />;
    }
    if (lowerTitle.includes("analysis") || lowerTitle.includes("анализ") || lowerTitle.includes("мышление") || lowerTitle.includes("логика")) {
      return <BrainCircuit className="w-4 h-4 text-sky-500" />;
    }
    if (lowerTitle.includes("stat") || lowerTitle.includes("активность") || lowerTitle.includes("диаграмм")) {
      return <Activity className="w-4 h-4 text-purple-500" />;
    }
    if (lowerTitle.includes("web") || lowerTitle.includes("сеть") || lowerTitle.includes("глобал")) {
      return <Globe className="w-4 h-4 text-blue-500" />;
    }

    // Default sequential icons to ensure premium graphics
    const defaults = [
      <Sparkles className="w-4 h-4 text-orange-400" />,
      <BrainCircuit className="w-4 h-4 text-sky-400" />,
      <Zap className="w-4 h-4 text-amber-400" />,
      <Activity className="w-4 h-4 text-[#E28D5E]" />
    ];
    return defaults[index % defaults.length];
  };

  // Convert parsed text sections to Bento Grid cards
  for (let i = 1; i < sections.length; i++) {
    const block = sections[i].trim();
    if (!block) continue;

    const lines = block.split("\n");
    const title = lines[0].replace(/[\#\*]/g, "").trim();
    const body = lines.slice(1).join("\n").trim();

    // Determine grid col span based on body length and position
    let size: "small" | "medium" | "large" = "small";
    if (body.length > 250) {
      size = "large";
    } else if (body.length > 120 || i % 3 === 0) {
      size = "medium";
    }

    bentoItems.push({
      id: i,
      title,
      body,
      size,
      icon: getBentoIcon(title, i)
    });
  }

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Smart Structuring Mode Toggle Toolbar */}
      <div className="flex items-center justify-between shrink-0 select-none pb-1 border-b border-stone-200/40 dark:border-stone-800/40">
        <span className="text-[10px] font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest font-mono flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#E28D5E] animate-pulse" />
          <span>Smart Structuring Enabled</span>
        </span>

        <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-900/60 p-0.5 rounded-lg border border-stone-200/50 dark:border-stone-850">
          <button
            onClick={() => setViewMode("bento")}
            className={`px-2.5 py-1 text-[10px] font-bold rounded-md flex items-center gap-1 transition-all cursor-pointer ${
              viewMode === "bento"
                ? "bg-white dark:bg-stone-800 text-[#E28D5E] shadow-2xs"
                : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-300"
            }`}
          >
            <Grid className="w-3 h-3" />
            <span>Bento Grid</span>
          </button>
          <button
            onClick={() => setViewMode("standard")}
            className={`px-2.5 py-1 text-[10px] font-bold rounded-md flex items-center gap-1 transition-all cursor-pointer ${
              viewMode === "standard"
                ? "bg-white dark:bg-stone-800 text-[#E28D5E] shadow-2xs"
                : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-300"
            }`}
          >
            <AlignLeft className="w-3 h-3" />
            <span>Standard</span>
          </button>
        </div>
      </div>

      {viewMode === "standard" ? (
        renderStandardMarkdown()
      ) : (
        <div className="w-full flex flex-col gap-4">
          {/* Main message header content */}
          {introText && (
            <div className="text-sm text-stone-700 dark:text-stone-300 pl-1 leading-relaxed">
              <Markdown>{introText}</Markdown>
            </div>
          )}

          {/* Grid Layout Container */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3.5 w-full">
            {bentoItems.map((item) => {
              // Determine grid classes based on sizing property
              let gridClasses = "col-span-1 md:col-span-1 lg:col-span-2";
              if (item.size === "medium") {
                gridClasses = "col-span-1 md:col-span-2 lg:col-span-3";
              } else if (item.size === "large") {
                gridClasses = "col-span-1 md:col-span-2 lg:col-span-4";
              }

              return (
                <motion.div
                  whileHover={{ y: -2, scale: 1.005 }}
                  transition={{ duration: 0.15 }}
                  key={item.id}
                  className={`bg-white dark:bg-[#1C1B1A] border border-[#E5E2DE] dark:border-stone-850 p-4.5 rounded-2xl flex flex-col justify-between gap-3 shadow-3xs hover:shadow-2xs hover:border-[#E28D5E]/30 dark:hover:border-[#E28D5E]/30 group transition-all relative overflow-hidden ${gridClasses}`}
                >
                  {/* Visual Background Accent Accent Glow */}
                  <div className="absolute top-0 right-0 w-12 h-12 bg-gradient-to-br from-[#E28D5E]/5 to-transparent rounded-bl-full opacity-0 group-hover:opacity-100 transition-opacity" />

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#E28D5E]/5 dark:bg-[#E28D5E]/10 border border-[#E28D5E]/15 flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 tracking-tight group-hover:text-[#E28D5E] transition-colors leading-snug">
                        {item.title}
                      </h4>
                    </div>

                    <div className="text-[12.5px] text-stone-600 dark:text-stone-350 leading-relaxed font-normal whitespace-pre-wrap">
                      <Markdown>{item.body}</Markdown>
                    </div>
                  </div>

                  <div className="text-[9.5px] font-mono text-stone-400 dark:text-stone-500 font-bold uppercase tracking-wider flex items-center gap-1 border-t border-stone-100 dark:border-stone-850/50 pt-2 select-none">
                    <Check className="w-3 h-3 text-[#E28D5E]" />
                    <span>Analytical Section {item.id}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
