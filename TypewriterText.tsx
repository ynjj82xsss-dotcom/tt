import React, { useState, useEffect, useRef } from "react";
import { 
  X, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  BrainCircuit, 
  Check, 
  Pause, 
  Play, 
  Send,
  HelpCircle,
  Globe
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface LiveVoicePortalProps {
  isOpen: boolean;
  onClose: () => void;
  appLang: string;
  onSendMessage: (text: string) => Promise<string | null>; // Call this to query the AI and get text response
}

type VoiceState = "idle" | "listening" | "thinking" | "speaking" | "muted" | "error";

export const LiveVoicePortal: React.FC<LiveVoicePortalProps> = ({
  isOpen,
  onClose,
  appLang,
  onSendMessage
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [transcriptLog, setTranscriptLog] = useState<{ role: "user" | "assistant" | "system"; text: string }[]>([
    { role: "system", text: appLang === "ru" ? "Live-режим активирован. Начните говорить!" : "Live mode active. Start speaking!" }
  ]);
  const [currentTranscription, setCurrentTranscription] = useState("");
  const [aiVoiceActive, setAiVoiceActive] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Web Speech references
  const recognitionRef = useRef<any>(null);
  const speechVolumeRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const isSpeakingRef = useRef(false);

  // Initialize Speech Recognition for Live Portal
  useEffect(() => {
    if (!isOpen) return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError(appLang === "ru" ? "Ваш браузер не поддерживает голосовой ввод" : "Speech recognition not supported in this browser");
      setVoiceState("error");
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = appLang === "ru" ? "ru-RU" : "en-US";

    rec.onstart = () => {
      setVoiceState("listening");
      setVoiceError(null);
    };

    rec.onerror = (e: any) => {
      console.error("Live Recognition error:", e.error);
      if (e.error === "not-allowed") {
        setVoiceError(appLang === "ru" ? "Доступ к микрофону заблокирован" : "Microphone access denied");
        setVoiceState("error");
      }
    };

    rec.onend = () => {
      // Loop or restart if not manually stopped or speaking
      if (isOpen && voiceState !== "muted" && !isSpeakingRef.current && voiceState !== "thinking" && voiceState !== "error") {
        try {
          rec.start();
        } catch (err) {
          // ignore double starts
        }
      }
    };

    let silenceTimer: NodeJS.Timeout | null = null;

    rec.onresult = (event: any) => {
      if (isSpeakingRef.current) {
        // Interrupt speaking if user talks
        window.speechSynthesis.cancel();
        isSpeakingRef.current = false;
        setVoiceState("listening");
      }

      let interim = "";
      let final = "";

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      const activeText = final || interim;
      if (activeText.trim()) {
        setCurrentTranscription(activeText);
        speechVolumeRef.current = 1.8; // Boost waveform animation on user voice
      }

      // Automatically send message after user stops talking (silence detection)
      if (final.trim()) {
        if (silenceTimer) clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          handleVoiceSubmit(final.trim());
        }, 1200); // 1.2s of silence triggers sending
      }
    };

    recognitionRef.current = rec;

    // Start recognition automatically
    try {
      rec.start();
    } catch (err) {
      console.warn("Failed to start speech recognition in setup:", err);
    }

    return () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
      window.speechSynthesis.cancel();
      isSpeakingRef.current = false;
    };
  }, [isOpen, appLang]);

  // Handle Voice Submitting to AI
  const handleVoiceSubmit = async (text: string) => {
    if (!text.trim() || voiceState === "thinking") return;

    // Add user voice message to local visual log
    setTranscriptLog(prev => [...prev, { role: "user", text }]);
    setCurrentTranscription("");
    setVoiceState("thinking");

    // Temporarily pause microphone recognition while processing & speaking
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
    }

    try {
      const response = await onSendMessage(text);
      if (response) {
        setTranscriptLog(prev => [...prev, { role: "assistant", text: response }]);
        
        if (aiVoiceActive) {
          speakText(response);
        } else {
          setVoiceState("idle");
          // Restart microphone listening
          restartMicrophone();
        }
      } else {
        setVoiceState("idle");
        restartMicrophone();
      }
    } catch (err) {
      console.error("Live Voice send error:", err);
      setVoiceState("error");
    }
  };

  // Speaks AI Text using Web Speech Synthesis with smooth voice profiles
  const speakText = (text: string) => {
    window.speechSynthesis.cancel(); // Clear any queued speech
    
    // Clean text from markdown tokens (e.g. asterisks, hashes) for perfect pronunciation
    const cleanText = text
      .replace(/[\*\#\`\_]/g, "")
      .replace(/<[^>]*>/g, "")
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = appLang === "ru" ? "ru-RU" : "en-US";

    // Select the best available system voice
    const voices = window.speechSynthesis.getVoices();
    const desiredVoice = voices.find(v => 
      appLang === "ru" 
        ? v.lang.includes("ru") || v.lang.includes("RU")
        : v.lang.includes("en-US") || v.lang.includes("en-GB")
    );
    if (desiredVoice) {
      utterance.voice = desiredVoice;
    }

    utterance.rate = 1.05; // Slightly faster for natural fluid feeling
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      isSpeakingRef.current = true;
      setVoiceState("speaking");
    };

    utterance.onend = () => {
      isSpeakingRef.current = false;
      setVoiceState("listening");
      restartMicrophone();
    };

    utterance.onerror = (e) => {
      console.error("SpeechSynthesis error:", e);
      isSpeakingRef.current = false;
      setVoiceState("listening");
      restartMicrophone();
    };

    window.speechSynthesis.speak(utterance);
  };

  const restartMicrophone = () => {
    if (recognitionRef.current && voiceState !== "muted") {
      try {
        recognitionRef.current.start();
      } catch (err) {
        // ignore double-start errors
      }
    }
  };

  // Toggle Mute mic
  const toggleMute = () => {
    if (voiceState === "muted") {
      setVoiceState("listening");
      setTranscriptLog(prev => [...prev, { role: "system", text: appLang === "ru" ? "Микрофон включен" : "Microphone unmuted" }]);
      restartMicrophone();
    } else {
      setVoiceState("muted");
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      window.speechSynthesis.cancel();
      isSpeakingRef.current = false;
      setTranscriptLog(prev => [...prev, { role: "system", text: appLang === "ru" ? "Микрофон выключен" : "Microphone muted" }]);
    }
  };

  // Canvas-based Waveform Animator using advanced fluid physics formulas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set high-DPI canvas resolution
    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };
    
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    let phase = 0;

    const drawWave = () => {
      if (!ctx || !canvas) return;
      
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;

      ctx.clearRect(0, 0, width, height);

      // Phase changes continuously
      phase += 0.08;

      // Define wave counts and properties depending on the state
      let wavesCount = 4;
      let baseAmplitude = 8;
      let waveSpeed = 0.05;
      let glowColor = "rgba(226, 141, 94, 0.4)"; // Terracotta primary
      let waveColor = "rgba(226, 141, 94, 0.25)";

      if (voiceState === "listening") {
        baseAmplitude = 24 + (speechVolumeRef.current * 18);
        waveSpeed = 0.12;
        glowColor = "rgba(226, 141, 94, 0.5)";
        waveColor = "rgba(226, 141, 94, 0.35)";
        // Decay speechVolume over time
        if (speechVolumeRef.current > 0.05) {
          speechVolumeRef.current -= 0.04;
        }
      } else if (voiceState === "speaking") {
        // Generate speech dynamic modulation
        const modulation = Math.sin(phase * 1.5) * 0.4 + 0.6;
        baseAmplitude = 32 * modulation;
        waveSpeed = 0.14;
        glowColor = "rgba(138, 133, 126, 0.4)"; // Warm grey
        waveColor = "rgba(138, 133, 126, 0.3)";
      } else if (voiceState === "thinking") {
        baseAmplitude = 16 + Math.sin(phase * 2) * 6;
        waveSpeed = 0.07;
        glowColor = "rgba(226, 141, 94, 0.6)";
        waveColor = "rgba(226, 141, 94, 0.4)";
      } else if (voiceState === "muted") {
        baseAmplitude = 1;
        waveSpeed = 0.01;
        glowColor = "rgba(239, 68, 68, 0.2)";
        waveColor = "rgba(239, 68, 68, 0.15)";
      }

      // Draw multi-layer overlapping fluid waves
      for (let i = 0; i < wavesCount; i++) {
        ctx.beginPath();
        
        const opacity = (1 - i / wavesCount) * 0.8;
        ctx.strokeStyle = i === 0 ? glowColor : waveColor;
        ctx.lineWidth = i === 0 ? 3 : 1.5;
        
        // Add glowing shadow to the main primary line
        if (i === 0) {
          ctx.shadowBlur = 12;
          ctx.shadowColor = glowColor;
        } else {
          ctx.shadowBlur = 0;
        }

        // Generate points along the canvas width
        for (let x = 0; x <= width; x += 3) {
          // Normalize x to a percentage
          const normalizedX = x / width;
          
          // Apply a bell curve envelop so the wave is pinched at both ends (like a cool audio scope)
          const envelop = Math.sin(normalizedX * Math.PI);

          // Sine equation components
          const frequency = 4 + i * 2;
          const offset = phase * waveSpeed * (i + 1) * 3;
          const y = (height / 2) + Math.sin(normalizedX * frequency * Math.PI + offset) * baseAmplitude * envelop;

          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }

        ctx.stroke();
      }

      animationFrameId.current = requestAnimationFrame(drawWave);
    };

    drawWave();

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [voiceState]);

  // Auto-scroll transcript log to bottom
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcriptLog, currentTranscription, isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-[#0E0D0C]/85 backdrop-blur-xl z-50 flex items-center justify-center p-4 sm:p-6 select-none"
        >
        <motion.div
          initial={{ scale: 0.95, y: 15 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 15 }}
          className="w-full max-w-2xl bg-[#141312] border border-stone-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[85vh] sm:h-[75vh]"
        >
          {/* Header */}
          <div className="px-6 py-4.5 border-b border-stone-850 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E28D5E]/15 border border-[#E28D5E]/30 flex items-center justify-center text-[#E28D5E]">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-stone-100 flex items-center gap-2">
                  TrueType Live Voice
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${voiceState === "muted" ? "bg-red-500" : "bg-green-500"}`} />
                  <span className="text-[10px] font-mono font-semibold text-stone-450 uppercase tracking-widest">
                    {voiceState === "idle" && (appLang === "ru" ? "Готов к разговору" : "Ready to speak")}
                    {voiceState === "listening" && (appLang === "ru" ? "Слушаю вас..." : "Listening...")}
                    {voiceState === "thinking" && (appLang === "ru" ? "Синхронизирую контекст..." : "Thinking...")}
                    {voiceState === "speaking" && (appLang === "ru" ? "Говорю..." : "AI speaking...")}
                    {voiceState === "muted" && (appLang === "ru" ? "Микрофон заглушен" : "Muted")}
                    {voiceState === "error" && (appLang === "ru" ? "Ошибка подключения" : "Error state")}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Language Indicator */}
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-850/60 border border-stone-800 rounded-xl text-[10px] text-stone-300 font-bold uppercase tracking-widest font-mono">
                <Globe className="w-3.5 h-3.5 text-[#E28D5E]" />
                <span>{appLang === "ru" ? "RU" : "EN"}</span>
              </div>
              
              <button
                onClick={onClose}
                className="p-2 bg-stone-850 hover:bg-stone-800 text-stone-400 hover:text-white rounded-xl border border-stone-800 transition-all cursor-pointer"
                title="Exit Live Mode"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Central Waveform View Area */}
          <div className="relative flex-1 bg-stone-950/40 p-6 flex flex-col items-center justify-center overflow-hidden border-b border-stone-850 min-h-[160px]">
            {/* Visual Halo / Portal */}
            <div className="absolute w-56 h-56 rounded-full bg-[#E28D5E]/5 blur-3xl -z-10 animate-pulse" />
            
            <div className="w-full max-w-lg flex flex-col items-center gap-6 z-10">
              {/* Live Canvas wave */}
              <canvas 
                ref={canvasRef} 
                className="w-full h-24 max-w-md bg-transparent"
                title="Voice Activity Visualization"
              />

              {/* Floating Realtime transcription */}
              <div className="min-h-12 flex items-center justify-center text-center px-4 max-w-md">
                <AnimatePresence mode="wait">
                  {currentTranscription ? (
                    <motion.p
                      key="trans"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-stone-300 text-sm font-medium italic"
                    >
                      "{currentTranscription}"
                    </motion.p>
                  ) : voiceState === "thinking" ? (
                    <motion.div
                      key="think"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center gap-2 text-[#E28D5E] text-xs font-bold uppercase tracking-widest font-mono"
                    >
                      <BrainCircuit className="w-4 h-4 animate-spin text-[#E28D5E]" />
                      <span>TrueType is crafting response...</span>
                    </motion.div>
                  ) : (
                    <motion.p
                      key="prompt"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.6 }}
                      className="text-stone-400 text-xs text-center"
                    >
                      {voiceState === "muted" 
                        ? (appLang === "ru" ? "Включите микрофон, чтобы продолжить диалог" : "Unmute mic to start speaking")
                        : (appLang === "ru" ? "Произнесите фразу, я сразу отвечу" : "Speak naturally, I will talk back")}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {voiceError && (
              <div className="absolute bottom-4 left-4 right-4 bg-red-500/15 border border-red-500/20 text-red-400 text-xs font-semibold px-4 py-3 rounded-xl flex flex-col gap-1.5 z-10 backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  <span>{voiceError}</span>
                </div>
                {(voiceError.includes("микрофон") || voiceError.includes("Microphone") || voiceError.includes("заблокирован") || voiceError.includes("denied")) && (
                  <p className="text-[10px] text-stone-400 font-normal leading-normal">
                    {appLang === "ru" 
                      ? "Подсказка: В AI Studio приложения работают во фрейме (iframe), что может блокировать микрофон. Пожалуйста, откройте приложение в отдельной вкладке (иконка в правом верхнем углу) или предоставьте разрешения в адресной строке." 
                      : "Tip: In AI Studio, apps run in an iframe which can restrict mic access. Please open the app in a new tab (using the button in the top-right corner of the preview) or grant microphone access in your browser's address bar."}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Scrolling Transcription Log */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-stone-900/20 select-text">
            <div className="text-[10px] text-stone-500 font-bold uppercase tracking-widest font-mono mb-2">
              {appLang === "ru" ? "ИСТОРИЯ ГОЛОСОВОЙ СЕССИИ" : "LIVE CONVERSATION HISTORY"}
            </div>
            
            <div className="space-y-3.5">
              {transcriptLog.map((log, index) => {
                if (log.role === "system") {
                  return (
                    <div key={index} className="flex justify-center">
                      <span className="text-[10px] text-stone-500 bg-stone-900 border border-stone-850 px-3 py-1 rounded-full font-semibold">
                        {log.text}
                      </span>
                    </div>
                  );
                }
                const isUser = log.role === "user";
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={index}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs font-medium leading-relaxed ${
                        isUser
                          ? "bg-[#E28D5E] text-white rounded-br-none"
                          : "bg-stone-850 text-stone-200 rounded-bl-none border border-stone-800"
                      }`}
                    >
                      {log.text}
                    </div>
                  </motion.div>
                );
              })}
              <div ref={transcriptEndRef} />
            </div>
          </div>

          {/* Footer Controls */}
          <div className="px-6 py-4.5 bg-stone-950/80 border-t border-stone-850 flex items-center justify-between gap-4 shrink-0">
            <button
              onClick={toggleMute}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-center shrink-0 min-w-[50px] min-h-[50px] ${
                voiceState === "muted"
                  ? "bg-red-500 hover:bg-red-600 border-transparent text-white"
                  : "bg-stone-850 hover:bg-stone-800 border-stone-800 text-stone-300"
              }`}
              title={voiceState === "muted" ? "Unmute Microphone" : "Mute Microphone"}
            >
              {voiceState === "muted" ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {/* Tap center element to interrupt synthesis */}
            <div className="flex-1 flex justify-center">
              <button
                onClick={() => {
                  if (voiceState === "speaking") {
                    window.speechSynthesis.cancel();
                    isSpeakingRef.current = false;
                    setVoiceState("listening");
                    restartMicrophone();
                  } else {
                    speakText(appLang === "ru" ? "Да, я слушаю вас!" : "Yes, I am listening!");
                  }
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all border flex items-center gap-2 cursor-pointer ${
                  voiceState === "speaking"
                    ? "bg-stone-800/80 border-stone-700 text-stone-300 hover:bg-red-950/20 hover:border-red-900/35 hover:text-red-400"
                    : "bg-[#E28D5E]/10 border-[#E28D5E]/25 text-[#E28D5E] hover:bg-[#E28D5E]/15"
                }`}
              >
                {voiceState === "speaking" ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>{appLang === "ru" ? "Остановить речь" : "Interrupt Voice"}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>{appLang === "ru" ? "Проверить звук" : "Test Output"}</span>
                  </>
                )}
              </button>
            </div>

            {/* Toggle synthesized speech fallback */}
            <button
              onClick={() => setAiVoiceActive(!aiVoiceActive)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-center shrink-0 min-w-[50px] min-h-[50px] ${
                aiVoiceActive
                  ? "bg-[#E28D5E]/15 border-[#E28D5E]/30 text-[#E28D5E]"
                  : "bg-stone-850 border-stone-800 text-stone-500"
              }`}
              title={aiVoiceActive ? "Turn off Voice speech output" : "Turn on Voice speech output"}
            >
              {aiVoiceActive ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
  );
};
