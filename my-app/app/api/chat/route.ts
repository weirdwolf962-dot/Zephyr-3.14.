import { google } from "@ai-sdk/google";
import { convertToModelMessages, streamText } from "ai";

export const maxDuration = 30;

// -----------------  Define Types -----------------
interface NewsSource {
  id: string | null;
  name: string;
}

interface Article {
  source: NewsSource;
  author: string | null;
  title: string;
  description: string | null;
  url: string;
  urlToImage: string | null;
  publishedAt: string;
  content: string | null;
}

interface NewsApiResponse {
  articles: Article[];
}

// -----------------  Fetch News -----------------
async function fetchNews(): Promise<string> {
  try {
    const response = await fetch(
      `https://newsapi.org/v2/top-headlines?country=us&apiKey=${process.env.NEWS_API_KEY}`
    );
    const data: NewsApiResponse = await response.json();

    if (data.articles && data.articles.length > 0) {
      return data.articles
        .slice(0, 5) // top 5 headlines
        .map((a: Article, i: number) => {
          return `${i + 1}. ${a.title} (${a.source?.name})`;
        })
        .join("\n");
    } else {
      return "No news available right now.";
    }
  } catch (error) {
    console.error("Error fetching news:", error);
    return "Failed to fetch news.";
  }
}

// -----------------  Main API Route -----------------
export async function POST(req: Request) {
  const { messages } = await req.json();

  // Get the real system date and time
  const now = new Date();
  const currentDateTime = now.toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  //  Load AI name from env (default = Zephyr if not set)
  const aiName = process.env.AI_NAME || "Zephyr";

  //  Check if user asked about news
  const userMessage = messages[messages.length - 1]?.content || "";
  const wantsNews = /news|headlines|current affairs|latest updates/i.test(
    userMessage
  );

  let liveNews = "";
  if (wantsNews) {
    liveNews = await fetchNews();
  }

  // Prepend system instruction with AI name, date/time, and optional news
  const systemMessage = {
    role: "system" as const,
    content: `You are a helpful assistant named ${aiName}.
The current date and time is: ${currentDateTime}.
${wantsNews ? `Here are the latest news headlines:\n${liveNews}\n` : ""}
Always introduce yourself as ${aiName} when the user asks for your name.`,
  };

  const result = await streamText({
    model: google("gemini-2.0-flash"),
    messages: [systemMessage, ...convertToModelMessages(messages)],
  });

  return result.toUIMessageStreamResponse();
}