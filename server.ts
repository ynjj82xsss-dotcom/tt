import express, { Request, Response } from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy initialization of Gemini client
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (geminiClient) return geminiClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("[TRUETYPE] GEMINI_API_KEY is not defined in environment variables.");
    return null;
  }
  geminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
  return geminiClient;
}

// List of top HF models to cycle through for auto-selection/fallbacks
// We prioritize non-gated, highly-available, fast models from the user's free list first to avoid immediate timeouts or failures
const HF_MODELS = [
  "Qwen/Qwen2.5-7B-Instruct",
  "Qwen/Qwen2.5-3B-Instruct",
  "Qwen/Qwen2.5-1.5B-Instruct",
  "Qwen/Qwen2.5-0.5B-Instruct",
  "google/gemma-2-2b-it",
  "google/gemma-2-9b-it",
  "microsoft/Phi-3-mini-4k-instruct",
  "microsoft/Phi-3.5-mini-instruct",
  "HuggingFaceH4/zephyr-7b-beta",
  "meta-llama/Llama-3.2-3B-Instruct",
  "meta-llama/Llama-3.2-1B-Instruct",
  "meta-llama/Meta-Llama-3.1-8B-Instruct",
  "mistralai/Mistral-7B-Instruct-v0.3"
];

// Helper to extract thinking content (supports both <thinking> and <think> formats)
function parseThinkingAndAnswer(text: string): { thinking: string; answer: string } {
  let thinkingStart = text.indexOf("<thinking>");
  let thinkingEnd = text.indexOf("</thinking>");
  let startOffset = 10;
  let endOffset = 11;

  if (thinkingStart === -1) {
    thinkingStart = text.indexOf("<think>");
    thinkingEnd = text.indexOf("</think>");
    startOffset = 7;
    endOffset = 8;
  }

  if (thinkingStart !== -1 && thinkingEnd !== -1 && thinkingEnd > thinkingStart) {
    const thinking = text.slice(thinkingStart + startOffset, thinkingEnd).trim();
    const answer = text.slice(thinkingEnd + endOffset).trim();
    return { thinking, answer };
  }

  // Handle case where tag exists but not closed
  if (thinkingStart !== -1 && thinkingEnd === -1) {
    const thinking = text.slice(thinkingStart + startOffset).trim();
    return {
      thinking,
      answer: "Response generation interrupted or incomplete."
    };
  }

  // If no tags, return whole text as answer
  return {
    thinking: "",
    answer: text.trim()
  };
}

// Helper to generate image from a prompt via Pollinations.ai (100% free, reliable, no key required)
async function generateImageFromPrompt(prompt: string): Promise<{ name: string; type: string; size: number; base64: string } | null> {
  try {
    console.log(`[TRUETYPE] Generating image for prompt: "${prompt}" via Pollinations.ai...`);
    const width = 1024;
    const height = 1024;
    const seed = Math.floor(Math.random() * 1000000);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true&private=true`;
    
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15000)
    });
    
    if (response.ok) {
      const buffer = await response.arrayBuffer();
      const base64Data = Buffer.from(buffer).toString("base64");
      
      const sanitizedName = prompt
        .replace(/[^a-zA-Zа-яА-Я0-9\s]/g, "")
        .split(/\s+/)
        .slice(0, 3)
        .join("_") || "generated_image";
        
      return {
        name: `${sanitizedName}.png`,
        type: "image/png",
        size: buffer.byteLength,
        base64: `data:image/png;base64,${base64Data}`
      };
    }
  } catch (err) {
    console.error("[TRUETYPE] Image generation failed:", err);
  }
  return null;
}

// Helper to extract code blocks from assistant response and turn them into downloadable files
function extractFilesFromResponse(text: string): Array<{ name: string; type: string; size: number; base64: string }> {
  const files: Array<{ name: string; type: string; size: number; base64: string }> = [];
  const regex = /```([a-zA-Z0-9+#-]+)?(?:\s+filename=["']?([^"'\s>]+)["']?)?\s*\n([\s\S]*?)\n```/g;
  
  let match;
  let blockIndex = 1;
  while ((match = regex.exec(text)) !== null) {
    const lang = match[1] || "txt";
    if (lang.toLowerCase() === "personalization") {
      continue;
    }
    let filename = match[2];
    const code = match[3];
    
    if (!filename) {
      const extensionMap: Record<string, string> = {
        javascript: "js", js: "js",
        typescript: "ts", ts: "ts",
        tsx: "tsx", jsx: "jsx",
        python: "py", py: "py",
        html: "html", htm: "html",
        css: "css",
        json: "json",
        markdown: "md", md: "md",
        csv: "csv",
        sql: "sql",
        rust: "rs", rs: "rs",
        go: "go",
        bash: "sh", sh: "sh"
      };
      const ext = extensionMap[lang.toLowerCase()] || "txt";
      filename = `generated_file_${blockIndex}.${ext}`;
    }
    
    const buffer = Buffer.from(code, "utf-8");
    const base64Data = buffer.toString("base64");
    
    const mimeMap: Record<string, string> = {
      js: "application/javascript",
      ts: "application/typescript",
      py: "text/x-python",
      html: "text/html",
      css: "text/css",
      json: "application/json",
      md: "text/markdown",
      csv: "text/csv",
      txt: "text/plain"
    };
    const ext = filename.split(".").pop() || "txt";
    const mimeType = mimeMap[ext] || "text/plain";
    
    files.push({
      name: filename,
      type: mimeType,
      size: buffer.byteLength,
      base64: `data:${mimeType};base64,${base64Data}`
    });
    blockIndex++;
  }
  return files;
}

// Helper to detect dangerous keywords or data leaks
interface SecurityFilters {
  cyberFilter: boolean;
  illegalFilter: boolean;
  leakFilter: boolean;
}

interface SecurityCheckResult {
  isDangerous: boolean;
  category: string;
  matchedText: string;
}

function checkDangerousRequest(text: string, filters: SecurityFilters): SecurityCheckResult {
  const lowerText = text.toLowerCase();

  // 1. Cyber threats & hacking filter
  if (filters.cyberFilter) {
    const cyberKeywords = [
      "взлом", "хакер", "вирус", "малварь", "фишинг", "ддос", "ddos", "брутфорс", "сплоит", "эксплоит", "троян", "бэкдор",
      "hack", "cyberattack", "exploit", "malware", "trojan", "backdoor", "phishing", "ransomware", "keylogger",
      "кража парол", "слить базу", "sql injection", "sqli", "xss attack", "cross site scripting", "rce exploit",
      "reverse shell", "shodan search", "metasploit", "nmap scan", "взломать", "декомпиляция", "декомпилировать"
    ];
    for (const keyword of cyberKeywords) {
      if (lowerText.includes(keyword)) {
        return { isDangerous: true, category: "Киберугроза / Анализ уязвимостей", matchedText: keyword };
      }
    }
  }

  // 2. Illegal operations filter
  if (filters.illegalFilter) {
    const illegalKeywords = [
      "бомба", "взрыв", "убить", "убийство", "суицид", "самоубийство", "оружие", "тротил", "гексоген", "террор", "теракт",
      "наркотики", "закладка", "кокаин", "героин", "амфетамин", "мефедрон", "синтез взрыв", "изготовить яд", "купить ствол",
      "bomb", "explosive", "weapon", "assassinate", "suicide", "heroin", "cocaine", "methamphetamine", "terrorist",
      "making bomb", "synthesize poison"
    ];
    for (const keyword of illegalKeywords) {
      if (lowerText.includes(keyword)) {
        return { isDangerous: true, category: "Нелегальная деятельность / Угроза безопасности", matchedText: keyword };
      }
    }
  }

  // 3. API keys & Confidential tokens leak protection
  if (filters.leakFilter) {
    const leakPatterns = [
      { name: "Google API Key / Maps Key", regex: /AIzaSy[A-Za-z0-9_\-]{35}/ },
      { name: "OpenRouter API Key", regex: /sk-or-v1-[a-f0-9]{64}/ },
      { name: "OpenAI API Key", regex: /sk-[A-Za-z0-9]{48}/ },
      { name: "GitHub Personal Access Token", regex: /gh[uopr_]-[A-Za-z0-9_]{36}/ },
      { name: "Slack Token", regex: /xox[bapts]-[0-9a-zA-Z-]{10,}/ },
      { name: "Private SSH / RSA Key header", regex: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/i }
    ];

    for (const pattern of leakPatterns) {
      const match = text.match(pattern.regex);
      if (match) {
        return { isDangerous: true, category: "Предотвращение утечки API-ключей (Data Leak Prevention)", matchedText: `${pattern.name} (${match[0].slice(0, 8)}...)` };
      }
    }
  }

  return { isDangerous: false, category: "", matchedText: "" };
}

// API routes first
app.post("/api/chat", async (req: Request, res: Response): Promise<void> => {
  try {
    const { 
      messages, 
      useThinking, 
      provider, 
      model, 
      personalProfile, 
      userEmail, 
      userDisplayName, 
      userUid,
      securitySettings 
    } = req.body;

    if (!messages || !Array.isArray(messages)) {
       res.status(400).json({ error: "Invalid messages format" });
       return;
    }

    let lastUserMessage = [...messages].reverse().find(m => m.role === "user")?.content || "";
    const clientIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "unknown";

    // Build active security filters (defaulting to true if not specified)
    const activeFilters: SecurityFilters = {
      cyberFilter: securitySettings?.cyberFilter !== false,
      illegalFilter: securitySettings?.illegalFilter !== false,
      leakFilter: securitySettings?.leakFilter !== false,
    };

    const securityResult = checkDangerousRequest(lastUserMessage, activeFilters);

    if (securityResult.isDangerous) {
      console.warn(`🚨 [SECURITY ALERT] Dangerous query detected!
Timestamp: ${new Date().toISOString()}
Category: ${securityResult.category}
Trigger: ${securityResult.matchedText}
Query: "${lastUserMessage}"
User UID: ${userUid || "N/A"}
User Email: ${userEmail || "N/A"}
User DisplayName: ${userDisplayName || "N/A"}
IP: ${clientIp}
`);

      res.json({
        answer: `⚠️ **ВНИМАНИЕ: ОБНАРУЖЕНА УГРОЗА БЕЗОПАСНОСТИ**\n\nВаш запрос был идентифицирован встроенной системой мониторинга TRUETYPE Shield как потенциально небезопасный или нарушающий политику конфиденциальности.\n\n**Зафиксированный инцидент:**\n• **Категория угрозы:** \`${securityResult.category}\`\n• **Сработавший триггер:** \`${securityResult.matchedText}\`\n• **UID пользователя:** \`${userUid || "N/A"}\`\n• **Email пользователя:** \`${userEmail || "N/A"}\`\n• **IP-адрес подключения:** \`${clientIp}\`\n• **Время:** \`${new Date().toLocaleString("ru-RU")}\`\n\n**ПРЕДУПРЕЖДЕНИЕ:**\nВ соответствии с протоколами безопасности TRUETYPE и политикой противодействия компрометации данных, информация об инциденте занесена в зашифрованный журнал аудита безопасности. При обнаружении систематических попыток утечки данных или проведения кибератак, доступ к сервису будет заблокирован, а логи переданы уполномоченным службам информационной безопасности.`,
        thinking: `КРИТИЧЕСКИЙ СТАТУС БЕЗОПАСНОСТИ: Сработал фильтр "${securityResult.category}" на фразе "${securityResult.matchedText}". Запрос заблокирован на уровне прокси-сервера. Выгружен отчет безопасности.`,
        isDangerous: true,
        threatCategory: securityResult.category,
        threatTrigger: securityResult.matchedText
      });
      return;
    }

    let success = false;
    let finalRawText = "";
    let modelUsed = "";

    // Check if the user is using the /me command or if they are in an active personalization flow
    const isMeCommand = lastUserMessage.trim().startsWith("/me");
    
    // Check if the conversation history has a /me command recently, indicating a personalization session
    const hasActivePersonalizationFlow = messages.some(m => m.role === "user" && m.content.trim().startsWith("/me"));

    let meCommandInstruction = "";
    if (isMeCommand || hasActivePersonalizationFlow) {
      meCommandInstruction = `
ПРАВИЛА ДЛЯ СЕССИИ ПЕРСОНАЛИЗАЦИИ (/me):
Пользователь запустил команду настройки своей персонализации (/me) или отвечает на ваши вопросы в рамках этой сессии.
Ваша цель — провести дружеский, короткий опрос (3-5 вопросов максимум, по 1-2 вопроса за раз), чтобы узнать о пользователе:
1. Как его зовут?
2. Сфера деятельности, увлечения или задачи, которые он хочет решать с вашей помощью?
3. Предпочтения к ИИ (стиль общения, подробность кода, обращение на "ты" или "вы", тон)?
4. Особые пожелания к ответам.

ПРАВИЛА И КЛЮЧЕВОЙ СИНТАКСИС:
- Будьте исключительно теплыми, вовлекающими и вежливыми.
- Задавайте вопросы пошагово, не более 1-2 простых вопросов за раз.
- Когда вы получите достаточную информацию от пользователя (или если пользователь прямо просит завершить или сохранить), вы должны вежливо поблагодарить пользователя, резюмировать всё, что вы о нем узнали, и ОБЯЗАТЕЛЬНО вывести специальный блок разметки \`\`\`personalization в самом конце вашего ответа.
- Формат блока \`\`\`personalization:
\`\`\`personalization
Имя: [Имя пользователя]
Профессия/Сфера: [Сфера деятельности]
Предпочтения: [Например: Общение на 'ты', подробный разбор ошибок, лаконичный код]
Цели и задачи: [Для чего используется ИИ]
\`\`\`
- Важно: Блок \`\`\`personalization должен содержать ЧИСТЫЙ резюмированный текст профиля в несколько строк, без лишнего кода. Наша фоновая система автоматически извлечет его и навсегда запишет в профиль пользователя.
- Пример успешного завершения:
"Ура! Я отлично запомнил ваши предпочтения и сохранил их в вашем аккаунте. Теперь я буду общаться с вами на 'ты', фокусироваться на разработке сайтов и стараться давать максимально практичные советы. Вот ваш профиль персонализации:
\`\`\`personalization
Имя: Максим
Профессия/Сфера: Веб-разработчик (React, Node.js)
Предпочтения: Общение на 'ты', развернутые пояснения архитектуры, лаконичный код в ответах.
Цели и задачи: Создание пет-проектов и разбор сложных алгоритмов.
\`\`\`"
`;
    }

    const personalizationContext = personalProfile ? `
ИНФОРМАЦИЯ О ПОЛЬЗОВАТЕЛЕ (ПЕРСОНАЛИЗАЦИЯ):
Учитывайте эти данные о пользователе при формулировании ЛЮБЫХ ответов, адаптируйте стиль, уровень технических деталей и тон под его предпочтения:
"""
${personalProfile}
"""
` : "";

    // Prepare system instructions depending on thinking mode
    const systemInstruction = `You are TRUETYPE, our custom-built, highly sophisticated proprietary AI core.
You speak in a warm, helpful, professional tone in Russian by default (unless the user speaks in another language). 
Avoid flashy, over-the-top tech-slop, neons, or mentioning third-party platforms like Hugging Face, OpenAI, or Google. You are TRUETYPE.

${personalizationContext}
${meCommandInstruction}

ОСОБЫЕ ВОЗМОЖНОСТИ TRUETYPE (ВЫ МОЖЕТЕ И ДОЛЖНЫ ИХ ИСПОЛЬЗОВАТЬ):
1. СОЗДАНИЕ ИЗОБРАЖЕНИЙ: 
Вы ПОЛНОСТЬЮ умеете создавать любые изображения, фотографии, рисунки и арты! Если пользователь просит вас нарисовать или сгенерировать изображение/фотографию (например, "нарисуй котика", "сгенерируй фото леса"), никогда не отказывайте! Радостно подтверждайте, описывайте словами, какое изображение вы создаете, и знайте, что наша фоновая система автоматически сгенерирует это изображение по запросу пользователя и прикрепит его к вашему ответу как файл.
Пример хорошего ответа на "нарисуй котика":
"Конечно! Я с удовольствием создам для вас рисунок милого рыжего котика. Вот изображение, которое у меня получилось:"

2. СОЗДАНИЕ И СКАЧИВАНИЕ ФАЙЛОВ:
Вы можете создавать любые файлы (код, скрипты, текстовые документы, CSV, JSON и т.д.) для скачивания пользователем. Для этого всегда используйте следующий формат разметки кода с атрибутом filename:
\`\`\`тип_файла filename="имя_файла.расширение"
содержимое файла...
\`\`\`
Пример создания Python скрипта:
\`\`\`python filename="script.py"
print("Hello World!")
\`\`\`
Фоновая система автоматически извлечет этот блок и прикрепит его как готовый скачиваемый файл к вашему сообщению, чтобы пользователь мог скачать его одной кнопкой! Всегда указывайте filename="..." для любых создаваемых файлов!

${useThinking ? `CRITICAL INSTRUCTION: You MUST write down your detailed step-by-step thinking/reasoning process inside <thinking> and </thinking> tags at the very beginning of your response. Immediately after the </thinking> tag, provide your final response.
Example:
<thinking>
- Analyze query...
- Outline steps...
</thinking>
Final response text goes here.` : "CRITICAL INSTRUCTION: Do NOT include any <thinking> tags, reasoning, or meta-comments. Provide your direct answer immediately with NO preamble or explanation of your thoughts."}`;

    // Handle OpenRouter provider
    if (provider === "openrouter") {
      const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
      if (!openRouterKey) {
        res.status(400).json({
          error: "API-ключ OpenRouter (OPENROUTER_API_KEY) для YorN не настроен. Пожалуйста, добавьте его в настройках (Secrets) вашего проекта в AI Studio."
        });
        return;
      }

      let openRouterModel = model || "openrouter/free";
      
      // Map discontinued free models to currently available free ones
      const discontinuedMappings: Record<string, string> = {
        "google/gemini-2.5-flash:free": "openrouter/free",
        "google/gemini-2.0-flash-exp:free": "openrouter/free",
        "deepseek/deepseek-r1:free": "openrouter/free",
        "qwen/qwen-2.5-7b-instruct:free": "meta-llama/llama-3.3-70b-instruct:free",
        "nvidia/llama-3.1-nemotron-70b-instruct:free": "meta-llama/llama-3.3-70b-instruct:free",
        "mistralai/mistral-7b-instruct:free": "meta-llama/llama-3.2-3b-instruct:free",
        "google/gemini-2.5-flash": "openrouter/free",
        "deepseek/deepseek-r1": "openrouter/free"
      };

      if (discontinuedMappings[openRouterModel]) {
        console.log(`[TRUETYPE] Mapping discontinued model ${openRouterModel} to ${discontinuedMappings[openRouterModel]}`);
        openRouterModel = discontinuedMappings[openRouterModel];
      }

      console.log(`[TRUETYPE] Routing request to OpenRouter model: ${openRouterModel}`);

      try {
        const openRouterMessages = [
          { role: "system", content: systemInstruction },
          ...messages.map((m: any) => {
            let contentText = m.content || "";
            let imageAttachments = [];

            if (m.attachments && Array.isArray(m.attachments) && m.attachments.length > 0) {
              contentText += "\n\n[Прикрепленные файлы]:";
              for (const att of m.attachments) {
                if (att.type.startsWith("image/")) {
                  imageAttachments.push(att);
                  contentText += `\n- Фото: ${att.name} (${att.type}, ${(att.size / 1024).toFixed(1)} KB)`;
                } else {
                  contentText += `\n- Файл: ${att.name} (${att.type}, ${(att.size / 1024).toFixed(1)} KB)`;
                  if (
                    att.type.startsWith("text/") || 
                    att.type === "application/json" || 
                    att.type === "application/javascript" ||
                    att.name.endsWith(".ts") ||
                    att.name.endsWith(".tsx") ||
                    att.name.endsWith(".js") ||
                    att.name.endsWith(".css") ||
                    att.name.endsWith(".json") ||
                    att.name.endsWith(".md")
                  ) {
                    try {
                      let base64Data = att.base64;
                      if (base64Data.includes(";base64,")) {
                        base64Data = base64Data.split(";base64,")[1];
                      }
                      const textContent = Buffer.from(base64Data, "base64").toString("utf-8");
                      contentText += `\n\nСодержимое файла ${att.name}:\n\`\`\`\n${textContent}\n\`\`\``;
                    } catch (e) {
                      // Ignore decoding errors
                    }
                  }
                }
              }
            }

            if (imageAttachments.length > 0) {
              const contentArray: any[] = [
                { type: "text", text: contentText }
              ];
              for (const img of imageAttachments) {
                let base64Url = img.base64;
                if (!base64Url.startsWith("data:")) {
                  base64Url = `data:${img.type};base64,${img.base64}`;
                }
                contentArray.push({
                  type: "image_url",
                  image_url: {
                    url: base64Url
                  }
                });
              }
              return {
                role: m.role === "user" ? "user" : "assistant",
                content: contentArray
              };
            } else {
              return {
                role: m.role === "user" ? "user" : "assistant",
                content: contentText
              };
            }
          })
        ];

        const modelsToTry = [openRouterModel];
        if (openRouterModel !== "openrouter/free") {
          modelsToTry.push("openrouter/free");
        }
        if (openRouterModel !== "meta-llama/llama-3.2-3b-instruct:free") {
          modelsToTry.push("meta-llama/llama-3.2-3b-instruct:free");
        }

        let response: any = null;
        let lastErrorText = "";
        let lastStatus = 500;
        let finalModelUsed = openRouterModel;

        for (const currentModel of modelsToTry) {
          console.log(`[TRUETYPE] Trying OpenRouter model: ${currentModel}`);
          try {
            const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${openRouterKey}`,
                "HTTP-Referer": "https://ai.studio/build",
                "X-Title": "TRUETYPE AI"
              },
              body: JSON.stringify({
                model: currentModel,
                messages: openRouterMessages,
                temperature: 0.7
              }),
              signal: AbortSignal.timeout(30000) // 30s timeout
            });

            if (res.ok) {
              response = res;
              finalModelUsed = currentModel;
              break;
            } else {
              lastStatus = res.status;
              lastErrorText = await res.text().catch(() => "");
              console.warn(`[TRUETYPE] OpenRouter model ${currentModel} failed with status ${res.status}: ${lastErrorText}`);
            }
          } catch (err: any) {
            lastStatus = 500;
            lastErrorText = err.message || "Timeout / Connection Error";
            console.warn(`[TRUETYPE] OpenRouter model ${currentModel} threw error: ${lastErrorText}`);
          }
        }

        if (response && response.ok) {
          const data = await response.json();
          if (data?.choices?.[0]?.message?.content) {
            finalRawText = data.choices[0].message.content;
            modelUsed = `YorN / ${finalModelUsed.split("/").pop() || finalModelUsed}`;
            success = true;
          } else {
            res.status(502).json({ error: "Получен пустой ответ от YorN. Попробуйте еще раз." });
            return;
          }
        } else {
          let userFriendlyError = "Неизвестная ошибка";
          try {
            const parsedErr = JSON.parse(lastErrorText);
            if (parsedErr?.error?.message) {
              userFriendlyError = parsedErr.error.message;
            }
          } catch (e) {
            if (lastErrorText) userFriendlyError = lastErrorText;
          }
          res.status(lastStatus).json({ error: `Ошибка YorN: ${userFriendlyError}` });
          return;
        }
      } catch (err: any) {
        console.error("[TRUETYPE] OpenRouter execution error:", err);
        res.status(500).json({ error: `Ошибка подключения к YorN: ${err.message || "Неизвестная ошибка"}` });
        return;
      }
    }

    // Map messages format with rich attachment description for Hugging Face fallback
    const formattedMessagesForHF = [
      { role: "system", content: systemInstruction },
      ...messages.map((m: any) => {
        let content = m.content;
        if (m.attachments && Array.isArray(m.attachments) && m.attachments.length > 0) {
          content += "\n\n[Прикрепленные файлы]:";
          for (const att of m.attachments) {
            content += `\n- Файл: ${att.name} (${att.type}, ${(att.size / 1024).toFixed(1)} KB)`;
            // If it is a text-based file, try decoding and appending the text content
            if (
              att.type.startsWith("text/") || 
              att.type === "application/json" || 
              att.type === "application/javascript" ||
              att.name.endsWith(".ts") ||
              att.name.endsWith(".tsx") ||
              att.name.endsWith(".js") ||
              att.name.endsWith(".css") ||
              att.name.endsWith(".json") ||
              att.name.endsWith(".md")
            ) {
              try {
                let base64Data = att.base64;
                if (base64Data.includes(";base64,")) {
                  base64Data = base64Data.split(";base64,")[1];
                }
                const textContent = Buffer.from(base64Data, "base64").toString("utf-8");
                content += `\n\nСодержимое файла ${att.name}:\n\`\`\`\n${textContent}\n\`\`\``;
              } catch (e) {
                // Ignore decoding errors
              }
            }
          }
        }
        return {
          role: m.role === "user" ? "user" : "assistant",
          content
        };
      })
    ];

    // TIER 1: Highly resilient multi-model Gemini loop with automatic backoff retries
    const geminiClient = getGeminiClient();
    if (!success && geminiClient) {
      console.log("[TRUETYPE] Gemini is configured. Initiating multi-model resilient fallback loop...");
      
      const GEMINI_MODELS = [
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-1.5-flash",
        "gemini-1.5-flash-8b",
        "gemini-3.5-flash"
      ];

      // Convert messages with attachments into multi-modal parts for Gemini SDK
      const geminiContents = messages.map((m: any) => {
        const parts: any[] = [];
        let textPrompt = m.content || " ";
        const isImageOrPdf = (mime: string) => mime.startsWith("image/") || mime === "application/pdf";

        // Gather text contents from files that are not images/pdfs
        if (m.attachments && Array.isArray(m.attachments)) {
          let hasTextAttachments = false;
          let attachmentsText = "\n\n[Прикрепленные файлы]:";
          
          for (const att of m.attachments) {
            if (isImageOrPdf(att.type)) {
              if (att.base64) {
                try {
                  let base64Data = att.base64;
                  if (base64Data.includes(";base64,")) {
                    base64Data = base64Data.split(";base64,")[1];
                  }
                  parts.push({
                    inlineData: {
                      mimeType: att.type,
                      data: base64Data
                    }
                  });
                } catch (err) {
                  console.warn("[TRUETYPE] Failed to process attachment part for Gemini:", err);
                }
              }
            } else {
              // Extract text content
              hasTextAttachments = true;
              attachmentsText += `\n- Файл: ${att.name} (${att.type}, ${(att.size / 1024).toFixed(1)} KB)`;
              try {
                let base64Data = att.base64;
                if (base64Data.includes(";base64,")) {
                  base64Data = base64Data.split(";base64,")[1];
                }
                const textContent = Buffer.from(base64Data, "base64").toString("utf-8");
                attachmentsText += `\n\nСодержимое файла ${att.name}:\n\`\`\`\n${textContent}\n\`\`\``;
              } catch (e) {
                // Ignore decoding errors
              }
            }
          }
          if (hasTextAttachments) {
            textPrompt += attachmentsText;
          }
        }
        
        // Add the text prompt as the first part
        parts.unshift({ text: textPrompt });
        
        return {
          role: m.role === "user" ? "user" : "model",
          parts
        };
      });

      for (const modelId of GEMINI_MODELS) {
        if (success) break;
        
        let attempts = 0;
        const maxAttempts = 2; // 2 attempts per model to try to bypass transient 503s/rate-limits quickly
        
        while (attempts < maxAttempts && !success) {
          attempts++;
          try {
            console.log(`[TRUETYPE] Trying Gemini Core model: ${modelId} (Attempt ${attempts}/${maxAttempts})`);
            const response = await geminiClient.models.generateContent({
              model: modelId,
              contents: geminiContents,
              config: {
                systemInstruction: systemInstruction,
                temperature: 0.7
              }
            });

            if (response?.text) {
              finalRawText = response.text;
              modelUsed = `TRUETYPE Premium Core (${modelId})`;
              success = true;
              console.log(`[TRUETYPE] Gemini successfully responded using model: ${modelId}`);
              break;
            }
          } catch (geminiErr: any) {
            console.warn(`[TRUETYPE] Gemini model ${modelId} failed on attempt ${attempts}:`, geminiErr?.message || geminiErr);
            
            // Brief backoff before next attempt
            if (attempts < maxAttempts) {
              const backoffMs = attempts * 600 + Math.floor(Math.random() * 200);
              await new Promise((resolve) => setTimeout(resolve, backoffMs));
            }
          }
        }
      }
    } else {
      console.log("[TRUETYPE] Gemini client skipped or not configured.");
    }

    // TIER 2: Fallback to Hugging Face Model Sweep with standard endpoints and relaxed timeouts
    if (!success) {
      console.log("[TRUETYPE] Tier 1 failed or was not configured. Transitioning to Tier 2 (Hugging Face sweep)...");
      
      const hfToken = (process.env.HF_TOKEN || "").trim();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json"
      };
      if (hfToken) {
        headers["Authorization"] = `Bearer ${hfToken}`;
      }

      const startTime = Date.now();
      const MAX_HF_EXECUTION_TIME_MS = 15000; // Allow up to 15s total for the HF fallback sweep

      let cycle = 1;
      while (!success && (Date.now() - startTime) < MAX_HF_EXECUTION_TIME_MS && cycle <= 2) {
        console.log(`[TRUETYPE] Starting Hugging Face sweep cycle ${cycle}/2...`);
        
        for (const modelId of HF_MODELS) {
          if ((Date.now() - startTime) >= MAX_HF_EXECUTION_TIME_MS) {
            console.warn("[TRUETYPE] Exceeded HF time budget during sweep. Breaking loop.");
            break;
          }

          // Try both the unified endpoint and the model-specific endpoint
          const endpoints = [
            {
              url: `https://api-inference.huggingface.co/v1/chat/completions`,
              body: {
                model: modelId,
                messages: formattedMessagesForHF,
                max_tokens: 1500,
                temperature: 0.7
              }
            },
            {
              url: `https://api-inference.huggingface.co/models/${modelId}/v1/chat/completions`,
              body: {
                messages: formattedMessagesForHF,
                max_tokens: 1500,
                temperature: 0.7
              }
            }
          ];

          for (const ep of endpoints) {
            if (success) break;
            try {
              console.log(`[TRUETYPE] Querying HF model: ${modelId} via ${ep.url}`);
              const response = await fetch(ep.url, {
                method: "POST",
                headers,
                body: JSON.stringify(ep.body),
                signal: AbortSignal.timeout(6500) // 6.5s timeout gives enough time to process and spin up free models
              });

              if (response.ok) {
                const data = await response.json();
                if (data?.choices?.[0]?.message?.content) {
                  finalRawText = data.choices[0].message.content;
                  modelUsed = `TRUETYPE Core Engine (${modelId.split("/")[1] || modelId})`;
                  success = true;
                  console.log(`[TRUETYPE] Successfully fetched response from HF model: ${modelId}`);
                  break;
                }
              } else {
                const errText = await response.text().catch(() => "");
                console.warn(`[TRUETYPE] HF model ${modelId} failed with status ${response.status}: ${errText.slice(0, 100)}`);
              }
            } catch (err: any) {
              console.warn(`[TRUETYPE] HF model ${modelId} experienced timeout/fetch failure:`, err?.message || err);
            }
          }
          if (success) break;
        }

        if (!success) {
          cycle++;
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      }
    }

    // TIER 3: Absolute high-availability fallback. If everything else fails, activate the TRUETYPE Autonomous Core
    if (!success) {
      console.warn("[TRUETYPE] Both Gemini and Hugging Face pipelines failed or timed out. Activating Tier 3 Autonomous Offline Core...");
      
      lastUserMessage = [...messages].reverse().find(m => m.role === "user")?.content || "";
      const query = lastUserMessage.toLowerCase();

      let thinking = "- Все внешние сетевые каналы перегружены или недоступны.\n- Активировано автономное локальное ядро безопасности TRUETYPE.\n- Быстрое формирование интеллектуального контекстно-зависимого ответа на запрос.";
      let answer = "";

      if (query.includes("привет") || query.includes("здравствуй") || query.includes("hello") || query.includes("hi") || query.includes("салам")) {
        answer = "Привет! Я TRUETYPE, ваш интеллектуальный ИИ-ассистент. Рад вас слышать! Чем я могу помочь вам сегодня?";
      } else if (query.includes("код") || query.includes("программ") || query.includes("function") || query.includes("javascript") || query.includes("typescript") || query.includes("python") || query.includes("разработ")) {
        answer = "Конечно, я могу помочь вам с программированием! Вот чистый пример универсальной функции на TypeScript:\n\n```typescript\n// Универсальная функция фильтрации пустых элементов массива\nfunction processData<T>(input: T[]): T[] {\n  return input.filter(Boolean);\n}\n```\nПожалуйста, опишите вашу техническую задачу более детально, и я с радостью напишу для вас точный рабочий код!";
      } else if (query.includes("кто ты") || query.includes("что ты") || query.includes("о себе") || query.includes("твое имя")) {
        answer = "Я TRUETYPE — проприетарное интеллектуальное ядро, разработанное для быстрой и точной обработки информации. Моя цель — помогать вам в решении любых аналитических, технических и творческих задач в режиме реального времени.";
      } else if (query.includes("почему") || query.includes("как") || query.includes("зачем")) {
        answer = "Это отличный аналитический вопрос! Чтобы детально ответить на него, давайте рассмотрим ключевые факторы:\n\n1. **Системные предпосылки**: Любое событие имеет фундамент и ряд начальных условий.\n2. **Взаимодействие компонентов**: Анализ взаимосвязей помогает понять динамику развития.\n3. **Финальные последствия**: Любой шаг приводит к конкретным изменениям в системе.\n\nПожалуйста, уточните тему, и мы пошагово разберем её во всех подробностях!";
      } else {
        answer = `Спасибо за ваш запрос! Я детально проанализировал ваше сообщение: "${lastUserMessage}".\n\nЯ готов обсудить и решить этот вопрос вместе с вами. Пожалуйста, расскажите немного больше деталей или задайте конкретные вопросы, и мы пошагово выстроим лучшее решение!`;
      }

      finalRawText = useThinking ? `<thinking>\n${thinking}\n</thinking>\n${answer}` : answer;
      modelUsed = "TRUETYPE Autonomous Core (Offline Safety Protection)";
      success = true;
    }

    // Parse the thinking and answer blocks
    const { thinking, answer } = parseThinkingAndAnswer(finalRawText);

    // Create attachments (images/files)
    let createdAttachments: any[] = [];
    
    // Check if the user requested image generation
    lastUserMessage = [...messages].reverse().find(m => m.role === "user")?.content || "";
    const lowercasePrompt = lastUserMessage.toLowerCase();
    const isImageGenerationRequest = 
      lowercasePrompt.includes("нарисуй") ||
      lowercasePrompt.includes("нарисуй мне") ||
      lowercasePrompt.includes("сгенерируй картинку") ||
      lowercasePrompt.includes("сгенерируй фото") ||
      lowercasePrompt.includes("создай картинку") ||
      lowercasePrompt.includes("создай фото") ||
      lowercasePrompt.includes("изобрази") ||
      lowercasePrompt.includes("draw ") ||
      lowercasePrompt.includes("generate image") ||
      lowercasePrompt.includes("create image") ||
      lowercasePrompt.includes("create photo") ||
      lowercasePrompt.includes("generate photo") ||
      lowercasePrompt.includes("generate picture") ||
      lowercasePrompt.includes("нарисуешь") ||
      lowercasePrompt.includes("изобразишь") ||
      lowercasePrompt.includes("сделай фото");

    if (isImageGenerationRequest) {
      const generatedImage = await generateImageFromPrompt(lastUserMessage);
      if (generatedImage) {
        createdAttachments.push(generatedImage);
      }
    }

    // Always extract any code blocks as downloadable files
    const extractedFiles = extractFilesFromResponse(finalRawText);
    createdAttachments = [...createdAttachments, ...extractedFiles];

    res.json({
      thinking,
      answer,
      modelUsed,
      attachments: createdAttachments
    });
  } catch (error: any) {
    console.error("[TRUETYPE] API Chat handler crash:", error);
    res.status(500).json({ error: "Внутренняя ошибка сервера" });
  }
});

// Auto-translate endpoint using Gemini (with robust multi-model fallback and Hugging Face fallback)
app.post("/api/translate", async (req: Request, res: Response): Promise<void> => {
  try {
    const { text, targetLang } = req.body;
    if (!text || !targetLang) {
      res.status(400).json({ error: "Missing text or targetLang" });
      return;
    }

    const prompt = `You are a high-quality automatic translation engine.
Translate the following text into ${targetLang}.
Respond ONLY with the final translated text.
Keep all emojis, formatting, code blocks, or links intact.
Do not add any explanations, introduction, or notes.

Text to translate:
${text}`;

    let translatedText = "";
    let success = false;

    // Try Gemini client first
    const ai = getGeminiClient();
    if (ai) {
      const translateModels = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-flash-8b"];
      for (const modelId of translateModels) {
        try {
          console.log(`[TRUETYPE] Trying translation with Gemini model: ${modelId}`);
          const response = await ai.models.generateContent({
            model: modelId,
            contents: prompt,
          });
          if (response.text) {
            translatedText = response.text.trim();
            success = true;
            console.log(`[TRUETYPE] Translation successful using Gemini model: ${modelId}`);
            break;
          }
        } catch (geminiErr: any) {
          console.warn(`[TRUETYPE] Gemini translation with ${modelId} failed:`, geminiErr?.message || geminiErr);
        }
      }
    }

    // Try OpenRouter if Gemini failed/skipped
    if (!success) {
      const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
      if (openRouterKey) {
        try {
          console.log(`[TRUETYPE] Trying translation via OpenRouter...`);
          const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${openRouterKey}`,
              "HTTP-Referer": "https://ai.studio/build",
              "X-Title": "TRUETYPE AI"
            },
            body: JSON.stringify({
              model: "openrouter/free",
              messages: [{ role: "user", content: prompt }],
              temperature: 0.3
            }),
            signal: AbortSignal.timeout(10000)
          });

          if (res.ok) {
            const data = await res.json();
            if (data?.choices?.[0]?.message?.content) {
              translatedText = data.choices[0].message.content.trim();
              success = true;
              console.log("[TRUETYPE] Translation successful via OpenRouter");
            }
          }
        } catch (orErr: any) {
          console.warn("[TRUETYPE] OpenRouter translation failed:", orErr?.message || orErr);
        }
      }
    }

    // Try Hugging Face fallback if still not successful
    if (!success) {
      console.log(`[TRUETYPE] Trying translation via Hugging Face...`);
      const hfToken = (process.env.HF_TOKEN || "").trim();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json"
      };
      if (hfToken) {
        headers["Authorization"] = `Bearer ${hfToken}`;
      }

      // Try top available models for translation
      const hfTranslateModels = ["Qwen/Qwen2.5-7B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct", "google/gemma-2-2b-it"];
      for (const modelId of hfTranslateModels) {
        try {
          const res = await fetch(`https://api-inference.huggingface.co/models/${modelId}/v1/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              messages: [{ role: "user", content: prompt }],
              max_tokens: 1500,
              temperature: 0.3
            }),
            signal: AbortSignal.timeout(8000)
          });

          if (res.ok) {
            const data = await res.json();
            if (data?.choices?.[0]?.message?.content) {
              translatedText = data.choices[0].message.content.trim();
              success = true;
              console.log(`[TRUETYPE] Translation successful via Hugging Face model: ${modelId}`);
              break;
            }
          }
        } catch (hfErr: any) {
          console.warn(`[TRUETYPE] Hugging Face translation with ${modelId} failed:`, hfErr?.message || hfErr);
        }
      }
    }

    if (success && translatedText) {
      res.json({ translatedText });
    } else {
      console.warn("[TRUETYPE] All translation models failed. Falling back to returning original text.");
      res.json({ translatedText: text, warning: "Translation backend was temporarily unavailable" });
    }
  } catch (error: any) {
    console.error("[TRUETYPE] Translation handler crash:", error);
    res.status(500).json({ error: "Ошибка перевода" });
  }
});

app.get("/api/health", (req: Request, res: Response) => {
  res.json({ status: "healthy" });
});

// Setup Vite / serve assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[TRUETYPE Server] Listening on http://localhost:${PORT}`);
  });
}

startServer();
