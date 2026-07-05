import React, { useState, useEffect, useRef } from "react";
import { 
  X, 
  Copy, 
  Check, 
  Download, 
  Play, 
  Code2, 
  Eye, 
  Laptop, 
  Tablet, 
  Smartphone, 
  RefreshCw,
  Sparkles,
  Edit3
} from "lucide-react";
import { motion } from "motion/react";
import Markdown from "react-markdown";

export interface Artifact {
  id: string;
  title: string;
  language: string;
  code: string;
}

interface ArtifactPanelProps {
  artifact: Artifact | null;
  onClose: () => void;
  onUpdateCode?: (newCode: string) => void;
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifact,
  onClose,
  onUpdateCode
}) => {
  const [activeTab, setActiveTab] = useState<"preview" | "code" | "edit">(
    artifact && ["html", "svg", "markdown"].includes(artifact.language) ? "preview" : "code"
  );
  const [copied, setCopied] = useState(false);
  const [deviceMode, setDeviceMode] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [editableCode, setEditableCode] = useState(artifact ? artifact.code : "");
  const [previewKey, setPreviewKey] = useState(0);

  // Sync state if artifact changes
  useEffect(() => {
    if (artifact) {
      setEditableCode(artifact.code);
      setActiveTab(["html", "svg", "markdown"].includes(artifact.language) ? "preview" : "code");
    }
  }, [artifact]);

  if (!artifact) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(editableCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    try {
      const ext = 
        artifact.language === "javascript" ? "js" : 
        artifact.language === "typescript" ? "ts" : 
        artifact.language === "markdown" ? "md" : 
        artifact.language;
      const blob = new Blob([editableCode], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `artifact_${artifact.id.substring(0, 6)}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download artifact:", err);
    }
  };

  const handleApplyChanges = () => {
    if (onUpdateCode) {
      onUpdateCode(editableCode);
    }
    setPreviewKey(prev => prev + 1);
    setActiveTab("preview");
  };

  // Generate safe HTML bundle for iframe preview
  const getIframeSrcDoc = () => {
    if (artifact.language === "svg") {
      return `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body {
                margin: 0;
                display: flex;
                justify-content: center;
                align-items: center;
                min-height: 100vh;
                background-color: #f7f5f2;
                font-family: system-ui, sans-serif;
              }
              .dark body {
                background-color: #121110;
              }
              svg {
                max-width: 90vw;
                max-height: 90vh;
                filter: drop-shadow(0 10px 20px rgba(0,0,0,0.08));
              }
            </style>
          </head>
          <body>
            ${editableCode}
          </body>
        </html>
      `;
    }

    if (artifact.language === "html" || artifact.language === "xml") {
      let baseHtml = editableCode;
      
      // Check if it already has head tag (case insensitive)
      const hasHead = /<head[^>]*>/i.test(baseHtml);
      const hasHtml = /<html[^>]*>/i.test(baseHtml);
      
      const tailwindAndGlobalStyle = `
        <script src="https://cdn.tailwindcss.com"></script>
        <style>
          /* Premium typography and default styling for quick prototypes */
          body {
            font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background-color: #FAF9F6;
            color: #1A1918;
            padding: 2rem;
            line-height: 1.6;
            margin: 0;
            transition: background-color 0.2s, color 0.2s;
          }
          
          /* Dark theme support */
          @media (prefers-color-scheme: dark) {
            body {
              background-color: #121110;
              color: #FAF9F6;
            }
          }
          
          /* Elegant defaults for naked HTML elements */
          h1 { font-size: 2.25rem; font-weight: 800; tracking: -0.025em; margin-bottom: 1.25rem; color: #E28D5E; }
          h2 { font-size: 1.5rem; font-weight: 700; tracking: -0.02em; margin-top: 1.5rem; margin-bottom: 1rem; }
          h3 { font-size: 1.25rem; font-weight: 600; margin-top: 1.25rem; margin-bottom: 0.75rem; }
          p { margin-bottom: 1.25rem; opacity: 0.9; max-width: 65ch; }
          
          button, .btn {
            background-color: #E28D5E;
            color: white;
            font-weight: 600;
            padding: 0.625rem 1.25rem;
            border-radius: 0.75rem;
            border: none;
            cursor: pointer;
            transition: all 0.15s ease-in-out;
            box-shadow: 0 2px 4px rgba(226, 141, 94, 0.2);
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          
          button:hover, .btn:hover {
            background-color: #D37A4B;
            transform: translateY(-1px);
            box-shadow: 0 4px 8px rgba(226, 141, 94, 0.3);
          }
          
          button:active, .btn:active {
            transform: translateY(0);
          }
          
          input, textarea, select {
            background: #FFFFFF;
            border: 1px solid #E5E2DE;
            border-radius: 0.75rem;
            padding: 0.625rem 1rem;
            color: #1A1918;
            outline: none;
            transition: all 0.15s ease;
            width: 100%;
            max-width: 320px;
          }
          
          @media (prefers-color-scheme: dark) {
            input, textarea, select {
              background: #1C1B1A;
              border-color: #2D2C2A;
              color: #FAF9F6;
            }
          }
          
          input:focus, textarea:focus, select:focus {
            border-color: #E28D5E;
            box-shadow: 0 0 0 3px rgba(226, 141, 94, 0.15);
          }
          
          /* Nice card preset */
          .card {
            background: #FFFFFF;
            border: 1px solid #E5E2DE;
            border-radius: 1rem;
            padding: 1.5rem;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.02);
            margin-bottom: 1.5rem;
          }
          
          @media (prefers-color-scheme: dark) {
            .card {
              background: #181716;
              border-color: #252422;
              box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
            }
          }
        </style>
      `;

      if (!hasHead) {
        if (hasHtml) {
          // Has html tag but no head tag, inject head right after <html>
          baseHtml = baseHtml.replace(/<html([^>]*)>/i, `<html$1><head>${tailwindAndGlobalStyle}</head>`);
        } else {
          // Neither html nor head tag, wrap the code inside a standard html skeleton
          baseHtml = `
            <!DOCTYPE html>
            <html lang="ru">
              <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                ${tailwindAndGlobalStyle}
              </head>
              <body>
                ${baseHtml}
              </body>
            </html>
          `;
        }
      } else {
        // Has head tag, prepend our style & script as the very first items inside head
        baseHtml = baseHtml.replace(/<head([^>]*)>/i, `<head$1>${tailwindAndGlobalStyle}`);
      }
      return baseHtml;
    }

    // Default code representation
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
            body { font-family: monospace; padding: 2rem; background: #faf9f6; }
          </style>
        </head>
        <body>
          <h3 class="text-sm font-bold text-stone-500 mb-2">OUTPUT PREVIEW</h3>
          <pre class="bg-stone-100 p-4 rounded-xl border border-stone-200 overflow-x-auto text-xs whitespace-pre-wrap">${editableCode.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
        </body>
      </html>
    `;
  };

  const getDeviceWidth = () => {
    if (deviceMode === "tablet") return "768px";
    if (deviceMode === "mobile") return "375px";
    return "100%";
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 100 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 100 }}
      transition={{ type: "spring", damping: 25, stiffness: 120 }}
      className="w-full lg:w-[48%] h-full flex flex-col bg-[#F6F4F1] dark:bg-[#121110] border-l border-[#E5E2DE] dark:border-stone-850 relative z-40 overflow-hidden shadow-2xl"
    >
      {/* Header Panel */}
      <div className="px-5 py-4 bg-white dark:bg-[#1C1B1A] border-b border-[#E5E2DE] dark:border-stone-850 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#E28D5E]/10 dark:bg-[#E28D5E]/15 border border-[#E28D5E]/20 flex items-center justify-center text-[#E28D5E] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate flex items-center gap-2">
              {artifact.title}
            </h2>
            <p className="text-[10px] font-mono font-bold text-stone-500 dark:text-stone-450 uppercase tracking-widest">
              Artifact Sandbox • {artifact.language}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleDownload}
            className="p-2 rounded-xl text-stone-600 dark:text-stone-400 hover:text-[#E28D5E] hover:bg-stone-100 dark:hover:bg-stone-800 transition-all cursor-pointer"
            title="Download Artifact file"
          >
            <Download className="w-4.5 h-4.5" />
          </button>
          <button
            onClick={handleCopy}
            className="p-2 rounded-xl text-stone-600 dark:text-stone-400 hover:text-[#E28D5E] hover:bg-stone-100 dark:hover:bg-stone-800 transition-all cursor-pointer"
            title="Copy all code"
          >
            {copied ? <Check className="w-4.5 h-4.5 text-green-500" /> : <Copy className="w-4.5 h-4.5" />}
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-600 dark:text-stone-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all cursor-pointer border border-[#E5E2DE] dark:border-stone-800 shadow-3xs"
            title="Close Panel"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* Control Tabs Toolbar */}
      <div className="px-5 py-2.5 bg-[#FAF9F7] dark:bg-[#171615] border-b border-[#E5E2DE] dark:border-stone-850 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-1 bg-stone-200/50 dark:bg-stone-800/40 p-1 rounded-xl border border-stone-200/20">
          {(["html", "svg", "markdown"].includes(artifact.language)) && (
            <button
              onClick={() => setActiveTab("preview")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "preview"
                  ? "bg-white dark:bg-[#201F1E] text-[#E28D5E] shadow-sm font-bold"
                  : "text-stone-600 dark:text-stone-400 hover:text-stone-900"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab("code")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "code"
                ? "bg-white dark:bg-[#201F1E] text-[#E28D5E] shadow-sm font-bold"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Code</span>
          </button>
          <button
            onClick={() => setActiveTab("edit")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "edit"
                ? "bg-white dark:bg-[#201F1E] text-[#E28D5E] shadow-sm font-bold"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900"
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Live</span>
          </button>
        </div>

        {/* Viewport resizing handles for HTML/SVG Previews */}
        {activeTab === "preview" && ["html", "svg"].includes(artifact.language) && (
          <div className="flex items-center gap-1 bg-stone-200/40 dark:bg-stone-800/20 p-0.5 rounded-lg border border-stone-200/20">
            <button
              onClick={() => setDeviceMode("desktop")}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                deviceMode === "desktop"
                  ? "bg-white dark:bg-stone-800 text-[#E28D5E] shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
              title="Desktop View (100%)"
            >
              <Laptop className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setDeviceMode("tablet")}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                deviceMode === "tablet"
                  ? "bg-white dark:bg-stone-800 text-[#E28D5E] shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
              title="Tablet View (768px)"
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setDeviceMode("mobile")}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                deviceMode === "mobile"
                  ? "bg-white dark:bg-stone-800 text-[#E28D5E] shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
              title="Mobile View (375px)"
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
            <div className="w-[1px] h-4 bg-stone-300 dark:bg-stone-800 mx-1" />
            <button
              onClick={() => setPreviewKey(k => k + 1)}
              className="p-1.5 rounded-md text-stone-500 hover:text-[#E28D5E] hover:bg-white dark:hover:bg-stone-800 transition-all cursor-pointer"
              title="Refresh Preview"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace Frame */}
      <div className="flex-1 overflow-auto bg-white dark:bg-[#181716] flex flex-col">
        {activeTab === "preview" && (
          <div className="flex-1 w-full flex items-center justify-center p-4 bg-stone-100 dark:bg-stone-950/40 relative">
            {artifact.language === "markdown" ? (
              <div className="w-full h-full max-w-3xl bg-white dark:bg-[#1C1B1A] border border-[#E5E2DE] dark:border-stone-800/80 rounded-2xl p-6 overflow-auto shadow-xs select-text">
                <div className="markdown-body prose max-w-none dark:prose-invert">
                  <Markdown>{editableCode}</Markdown>
                </div>
              </div>
            ) : (
              <div 
                className="h-full bg-white dark:bg-stone-900 rounded-2xl border border-[#E5E2DE] dark:border-stone-800 shadow-lg overflow-hidden transition-all duration-300 flex flex-col"
                style={{ width: getDeviceWidth() }}
              >
                {/* Simulated URL bar */}
                <div className="px-4 py-2 bg-stone-50 dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center gap-2 select-none">
                  <div className="flex gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
                  </div>
                  <div className="flex-1 max-w-md mx-auto h-5 bg-stone-150 dark:bg-stone-800 rounded-md text-[9px] font-mono text-stone-500 dark:text-stone-400 px-3 flex items-center justify-between">
                    <span className="truncate">truetype.artifacts.local/${artifact.id.substring(0,6)}</span>
                    <RefreshCw className="w-2.5 h-2.5 opacity-60" />
                  </div>
                </div>
                <iframe
                  key={previewKey}
                  title="Artifact interactive sandbox preview"
                  srcDoc={getIframeSrcDoc()}
                  className="w-full flex-1 border-0 bg-white"
                  sandbox="allow-scripts"
                />
              </div>
            )}
          </div>
        )}

        {activeTab === "code" && (
          <div className="flex-1 p-5 font-mono text-xs overflow-auto bg-[#FAFAF9] dark:bg-[#141312] select-text">
            <pre className="text-stone-800 dark:text-stone-300 whitespace-pre-wrap leading-relaxed">
              {editableCode}
            </pre>
          </div>
        )}

        {activeTab === "edit" && (
          <div className="flex-1 flex flex-col p-4 bg-[#FAFAF9] dark:bg-[#141312]">
            <div className="mb-2 text-[10px] font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest font-mono">
              Live Interactive Editor
            </div>
            <textarea
              value={editableCode}
              onChange={(e) => setEditableCode(e.target.value)}
              className="flex-1 w-full bg-white dark:bg-[#1C1B1A] border border-[#E5E2DE] dark:border-stone-800/80 rounded-2xl p-4 font-mono text-xs text-stone-850 dark:text-stone-200 focus:outline-none focus:ring-1 focus:ring-[#E28D5E]/50 focus:border-[#E28D5E]/60 transition-all shadow-inner whitespace-pre resize-none"
              spellCheck={false}
            />
            <div className="mt-4 flex items-center justify-end shrink-0">
              <button
                onClick={handleApplyChanges}
                className="px-5 py-2.5 bg-[#E28D5E] hover:bg-[#D47E4F] text-white rounded-xl text-xs font-bold tracking-wide flex items-center gap-2 shadow-md hover:shadow-lg hover:scale-101 active:scale-99 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Apply and Preview</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};
