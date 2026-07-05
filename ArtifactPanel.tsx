@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}

@variant dark (.dark &);

html, body, #root {
  height: 100dvh;
  margin: 0;
  padding: 0;
  overflow: hidden;
  width: 100vw;
  position: fixed;
}

/* Custom scrollbar styling for the whole app to match the elegant design */
* {
  scrollbar-width: thin;
  scrollbar-color: rgba(138, 133, 126, 0.2) transparent;
}

.dark * {
  scrollbar-color: rgba(120, 113, 108, 0.25) transparent;
}

/* WebKit scrollbar rules */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background-color: rgba(138, 133, 126, 0.25);
  border-radius: 9999px;
}

::-webkit-scrollbar-thumb:hover {
  background-color: rgba(226, 141, 94, 0.55); /* Elegant terracotta orange accent on hover */
}

.dark ::-webkit-scrollbar-thumb {
  background-color: rgba(120, 113, 108, 0.35);
}

.dark ::-webkit-scrollbar-thumb:hover {
  background-color: rgba(226, 141, 94, 0.6);
}

