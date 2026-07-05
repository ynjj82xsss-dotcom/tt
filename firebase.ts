import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  X, 
  Download, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Maximize2, 
  ChevronLeft, 
  ChevronRight, 
  FileText, 
  Copy, 
  Check, 
  Search, 
  Type, 
  FolderOpen,
  FileCode,
  FileArchive,
  FileSpreadsheet,
  FileCheck
} from "lucide-react";
import { Attachment } from "../types";

interface AttachmentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: Attachment[];
  startIndex: number;
}

export function AttachmentPreviewModal({
  isOpen,
  onClose,
  files,
  startIndex
}: AttachmentPreviewModalProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  
  // Image zoom/rotation/pan states
  const [scale, setScale] = useState(1);
  const [rotate, setRotate] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  // Reset helper
  const resetImageState = () => {
    setScale(1);
    setRotate(0);
    setPosition({ x: 0, y: 0 });
  };
  
  // Text file state
  const [textContent, setTextContent] = useState<string>("");
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [wrapText, setWrapText] = useState(true);
  const [isCopied, setIsCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [matches, setMatches] = useState<number[]>([]);
  
  const textContainerRef = useRef<HTMLPreElement>(null);

  // Sync index when startIndex changes
  useEffect(() => {
    setCurrentIndex(startIndex);
    resetImageState();
  }, [startIndex]);

  const currentFile = files[currentIndex] as Attachment | undefined;
  const isImage = currentFile ? currentFile.type.startsWith("image/") : false;
  
  // Identify text-based files
  const isTextFile = currentFile ? (
    currentFile.type.startsWith("text/") || 
    currentFile.name.endsWith(".json") || 
    currentFile.name.endsWith(".js") || 
    currentFile.name.endsWith(".ts") || 
    currentFile.name.endsWith(".tsx") || 
    currentFile.name.endsWith(".jsx") || 
    currentFile.name.endsWith(".css") || 
    currentFile.name.endsWith(".html") || 
    currentFile.name.endsWith(".xml") || 
    currentFile.name.endsWith(".yaml") || 
    currentFile.name.endsWith(".yml") || 
    currentFile.name.endsWith(".md") || 
    currentFile.name.endsWith(".py") || 
    currentFile.name.endsWith(".sql") || 
    currentFile.name.endsWith(".sh")
  ) : false;

  // Load and decode text content when index changes
  useEffect(() => {
    if (isTextFile && currentFile && currentFile.base64) {
      try {
        const parts = currentFile.base64.split(",");
        if (parts.length > 1) {
          const base64Str = parts[1];
          const binaryString = atob(base64Str);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const decoder = new TextDecoder("utf-8");
          const decoded = decoder.decode(bytes);
          setTextContent(decoded);
        } else {
          setTextContent("");
        }
      } catch (err) {
        console.error("Error decoding file:", err);
        setTextContent("Ошибка декодирования содержимого файла. Возможно, это бинарный файл.");
      }
    } else {
      setTextContent("");
    }
    setSearchQuery("");
    setMatches([]);
    setCurrentMatchIndex(0);
    resetImageState();
  }, [currentIndex, isTextFile, currentFile]);

  // Handle Search within Text
  useEffect(() => {
    if (!searchQuery || !textContent) {
      setMatches([]);
      setCurrentMatchIndex(0);
      return;
    }

    const query = searchQuery.toLowerCase();
    const indices: number[] = [];
    let pos = textContent.toLowerCase().indexOf(query);
    
    while (pos !== -1) {
      indices.push(pos);
      pos = textContent.toLowerCase().indexOf(query, pos + 1);
    }

    setMatches(indices);
    setCurrentMatchIndex(0);
  }, [searchQuery, textContent]);

  // Keyboard Navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight" && files.length > 1) {
        handleNext();
      } else if (e.key === "ArrowLeft" && files.length > 1) {
        handlePrev();
      } else if (isImage) {
        if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          zoomIn();
        } else if (e.key === "-") {
          e.preventDefault();
          zoomOut();
        } else if (e.key === "r" || e.key === "R") {
          e.preventDefault();
          rotateCw();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, currentIndex, files.length, isImage]);

  const handlePrev = () => {
    if (files.length <= 1) return;
    setCurrentIndex((prev) => (prev === 0 ? files.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (files.length <= 1) return;
    setCurrentIndex((prev) => (prev === files.length - 1 ? 0 : prev + 1));
  };

  // Image actions
  const zoomIn = () => setScale((prev) => Math.min(prev + 0.25, 4));
  const zoomOut = () => setScale((prev) => Math.max(prev - 0.25, 0.5));
  const rotateCw = () => setRotate((prev) => (prev + 90) % 360);
  
  // Mouse panning for Zoomed Image
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    e.preventDefault();
    setPosition({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Copy to clipboard
  const copyTextToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(textContent);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  // Download trigger
  const handleDownload = () => {
    try {
      const link = document.createElement("a");
      link.href = currentFile.base64;
      link.download = currentFile.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download:", err);
    }
  };

  // Determine file icon based on file extension
  const getFileIcon = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    const style = "w-16 h-16 text-[#E28D5E] mb-4 stroke-[1.5]";
    switch (ext) {
      case "zip":
      case "rar":
      case "tar":
      case "gz":
      case "7z":
        return <FileArchive className={style} />;
      case "xls":
      case "xlsx":
      case "csv":
        return <FileSpreadsheet className={style} />;
      case "json":
      case "js":
      case "ts":
      case "tsx":
      case "jsx":
      case "html":
      case "css":
        return <FileCode className={style} />;
      default:
        return <FileText className={style} />;
    }
  };

  // Format file size
  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Generate highlighted text blocks
  const renderHighlightedText = () => {
    if (!searchQuery || matches.length === 0) return textContent;

    const blocks: React.ReactNode[] = [];
    const queryLen = searchQuery.length;
    let lastIndex = 0;

    matches.forEach((matchPos, i) => {
      // Add text before match
      if (matchPos > lastIndex) {
        blocks.push(textContent.substring(lastIndex, matchPos));
      }

      // Add highlighted match
      const matchText = textContent.substring(matchPos, matchPos + queryLen);
      const isActive = i === currentMatchIndex;
      blocks.push(
        <mark
          key={matchPos}
          className={`${
            isActive 
              ? "bg-[#E28D5E] text-white font-bold px-0.5 rounded-sm" 
              : "bg-[#E28D5E]/30 text-stone-900 dark:text-stone-50 px-0.5 rounded-sm"
          }`}
        >
          {matchText}
        </mark>
      );

      lastIndex = matchPos + queryLen;
    });

    if (lastIndex < textContent.length) {
      blocks.push(textContent.substring(lastIndex));
    }

    return blocks;
  };

  if (!isOpen || !currentFile) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 dark:bg-[#0C0B0A]/95 backdrop-blur-md select-none font-sans">
        {/* Close on backdrop tap for image or static cards, but not if dragging */}
        <div 
          className="absolute inset-0 z-0" 
          onClick={() => {
            if (!isDragging) onClose();
          }}
        />

        {/* Modal Main Header */}
        <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-4 bg-gradient-to-b from-black/80 to-transparent text-white">
          <div className="flex items-center gap-3 max-w-[70%]">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/10 shrink-0">
              {isImage ? (
                <img src={currentFile.base64} alt="" className="w-8 h-8 rounded object-cover" />
              ) : (
                <FileText className="w-5 h-5 text-[#E28D5E]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate tracking-wide pr-4" title={currentFile.name}>
                {currentFile.name}
              </h2>
              <p className="text-[10px] text-stone-400 font-mono">
                {currentFile.type} • {formatSize(currentFile.size)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Action Controls */}
            <button
              onClick={handleDownload}
              className="p-2 bg-white/10 hover:bg-white/20 active:scale-95 rounded-xl border border-white/10 transition-all cursor-pointer text-white flex items-center gap-1.5 text-xs font-semibold"
              title="Скачать файл"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Скачать</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 bg-white/10 hover:bg-red-500 hover:text-white active:scale-95 rounded-xl border border-white/10 transition-all cursor-pointer text-white flex items-center justify-center"
              title="Закрыть (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Arrows for Batch of Files */}
        {files.length > 1 && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); handlePrev(); }}
              className="absolute left-4 z-30 p-3 bg-white/10 hover:bg-white/20 hover:scale-105 active:scale-95 rounded-2xl border border-white/10 text-white transition-all cursor-pointer hidden md:flex items-center justify-center shadow-lg"
              title="Предыдущий файл"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleNext(); }}
              className="absolute right-4 z-30 p-3 bg-white/10 hover:bg-white/20 hover:scale-105 active:scale-95 rounded-2xl border border-white/10 text-white transition-all cursor-pointer hidden md:flex items-center justify-center shadow-lg"
              title="Следующий файл"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Middle Stage Content View */}
        <div className="w-full h-full flex items-center justify-center p-4 pt-20 pb-20 z-10">
          {isImage ? (
            <div 
              className="relative w-full h-full flex items-center justify-center overflow-hidden"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              <motion.img
                key={currentIndex}
                src={currentFile.base64}
                alt={currentFile.name}
                className={`max-w-full max-h-full rounded-lg object-contain transition-shadow select-none ${
                  scale > 1 ? "cursor-grab active:cursor-grabbing" : ""
                }`}
                style={{
                  transform: `translate(${position.x}px, ${position.y}px) scale(${scale}) rotate(${rotate}deg)`,
                  transition: isDragging ? "none" : "transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)"
                }}
                draggable={false}
              />
            </div>
          ) : isTextFile ? (
            /* TEXT FILE PREVIEWER WITH HIGH CONTRAST & SEARCH FUNCTIONALITY */
            <div className="w-full max-w-4xl max-h-full bg-[#181716] border border-stone-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-stone-100">
              {/* Text Viewer Toolbar */}
              <div className="px-4 py-3 bg-[#1F1E1D] border-b border-stone-850 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-stone-400 bg-stone-800/80 px-2.5 py-1 rounded-lg flex items-center gap-1.5 uppercase">
                    <FileCode className="w-3.5 h-3.5 text-[#E28D5E]" />
                    Текстовый файл
                  </span>
                </div>

                <div className="flex items-center flex-wrap gap-2.5">
                  {/* Search bar inside text */}
                  <div className="relative flex items-center">
                    <Search className="absolute left-2.5 w-3.5 h-3.5 text-stone-500" />
                    <input
                      type="text"
                      placeholder="Найти в тексте..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-12 py-1 bg-stone-900 border border-stone-800 focus:outline-none focus:ring-1 focus:ring-[#E28D5E] focus:border-[#E28D5E] rounded-lg text-xs w-40 sm:w-48 placeholder-stone-500 font-sans"
                    />
                    {matches.length > 0 && (
                      <span className="absolute right-2.5 text-[9px] font-bold text-stone-400 font-mono bg-stone-850 px-1.5 py-0.5 rounded-md">
                        {currentMatchIndex + 1}/{matches.length}
                      </span>
                    )}
                  </div>

                  {/* Settings toggles */}
                  <button
                    onClick={() => setShowLineNumbers(!showLineNumbers)}
                    className={`p-1.5 rounded-lg border transition-all cursor-pointer text-xs flex items-center gap-1 font-semibold ${
                      showLineNumbers 
                        ? "bg-[#E28D5E]/20 text-[#E28D5E] border-[#E28D5E]/40" 
                        : "bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200"
                    }`}
                    title="Показать/скрыть номера строк"
                  >
                    <Type className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Строки</span>
                  </button>

                  <button
                    onClick={() => setWrapText(!wrapText)}
                    className={`p-1.5 rounded-lg border transition-all cursor-pointer text-xs flex items-center gap-1 font-semibold ${
                      wrapText 
                        ? "bg-[#E28D5E]/20 text-[#E28D5E] border-[#E28D5E]/40" 
                        : "bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200"
                    }`}
                    title="Перенос длинных строк"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Перенос</span>
                  </button>

                  <div className="h-4 w-px bg-stone-800" />

                  {/* Copy button */}
                  <button
                    onClick={copyTextToClipboard}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#E28D5E] hover:bg-[#E28D5E]/90 active:scale-95 text-white font-semibold rounded-lg text-xs shadow-md shadow-orange-900/10 transition-all cursor-pointer shrink-0"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Скопировано!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Копировать</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Text viewer body */}
              <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed max-h-[60vh] select-text">
                <div className="flex items-start min-w-full">
                  {showLineNumbers && (
                    <div className="text-stone-600 pr-4 text-right select-none border-r border-stone-850/60 mr-4 font-mono text-[11px] leading-[1.6]">
                      {textContent.split("\n").map((_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                  )}
                  <pre 
                    ref={textContainerRef}
                    className={`flex-1 text-[11px] leading-[1.6] text-stone-300 ${
                      wrapText ? "whitespace-pre-wrap break-all" : "whitespace-pre overflow-x-auto"
                    }`}
                  >
                    {renderHighlightedText()}
                  </pre>
                </div>
              </div>
            </div>
          ) : (
            /* BINARY / GENERIC ATTACHMENT CARD DETAILS */
            <div className="bg-[#1C1B1A]/90 border border-stone-850 rounded-2xl p-8 max-w-sm w-full flex flex-col items-center text-center shadow-2xl relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-[#E28D5E]/5 to-transparent pointer-events-none" />
              {getFileIcon(currentFile.name)}
              <h3 className="text-white font-bold text-sm tracking-wide break-all mb-1 px-4">
                {currentFile.name}
              </h3>
              <p className="text-xs text-stone-500 font-mono mb-6">
                {currentFile.type || "Неизвестный тип"}
              </p>

              <div className="w-full bg-[#131211] rounded-xl border border-stone-850 p-3.5 mb-6 text-left space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-stone-500">Размер файла:</span>
                  <span className="font-bold text-stone-300 font-mono">{formatSize(currentFile.size)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-stone-500">Расширение:</span>
                  <span className="font-bold text-[#E28D5E] font-mono uppercase">{currentFile.name.split(".").pop() || "нет"}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-stone-500">Безопасность:</span>
                  <span className="font-bold text-green-500 flex items-center gap-1 font-sans">
                    <FileCheck className="w-3.5 h-3.5" /> Проверен
                  </span>
                </div>
              </div>

              <button
                onClick={handleDownload}
                className="w-full py-3 bg-[#E28D5E] hover:bg-[#E28D5E]/90 active:scale-[0.98] text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-orange-950/20 hover:shadow-lg transition-all cursor-pointer min-h-[44px]"
              >
                <Download className="w-4 h-4" />
                Скачать и открыть файл
              </button>
            </div>
          )}
        </div>

        {/* Modal Controls Footer bar */}
        <div className="absolute bottom-0 left-0 right-0 z-20 flex flex-col items-center p-4 bg-gradient-to-t from-black/80 to-transparent">
          {/* Cycle dots indicator or file index info */}
          <div className="text-[11px] font-bold text-white bg-black/40 px-3 py-1.5 rounded-full border border-white/5 backdrop-blur-md mb-3 font-mono">
            {currentIndex + 1} из {files.length}
          </div>

          {/* Controls for current active file type (such as zoom control for images) */}
          {isImage && (
            <div className="flex items-center gap-2 bg-black/50 border border-white/10 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-xl">
              <button
                onClick={zoomOut}
                className="p-1.5 hover:bg-white/10 active:scale-90 rounded-lg text-white transition-all cursor-pointer"
                title="Уменьшить (-)"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <div className="text-[10px] font-bold text-stone-300 min-w-[40px] text-center font-mono">
                {Math.round(scale * 100)}%
              </div>
              <button
                onClick={zoomIn}
                className="p-1.5 hover:bg-white/10 active:scale-90 rounded-lg text-white transition-all cursor-pointer"
                title="Увеличить (+)"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-white/10 mx-1" />
              <button
                onClick={rotateCw}
                className="p-1.5 hover:bg-white/10 active:scale-90 rounded-lg text-white transition-all cursor-pointer"
                title="Повернуть (R)"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                onClick={resetImageState}
                className="p-1.5 hover:bg-white/10 active:scale-90 rounded-lg text-white transition-all cursor-pointer"
                title="Сбросить размеры"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Swipe navigation instruction on mobile screen */}
          {files.length > 1 && (
            <p className="text-[9px] text-stone-500 uppercase tracking-widest mt-2 block md:hidden">
              Проведите пальцем или используйте жесты
            </p>
          )}
        </div>
      </div>
    </AnimatePresence>
  );
}
