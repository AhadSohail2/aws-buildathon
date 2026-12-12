import { db } from "@/lib/db";
import { getChatClient, textModel } from "@/lib/ai/config";

// Global job store for MVP (in production use Redis/Trigger.dev/Inngest)
export const jobsStore = new Map<string, { status: "pending" | "processing" | "complete" | "failed"; result?: any; error?: string }>();

/**
 * Helper to fetch LinkedIn posts using a professional scraping API.
 * (e.g., Proxycurl or RapidAPI LinkedIn Data Extractor).
 */
async function fetchLinkedInPosts(linkedinUrl: string) {
  const scraperApiUrl = process.env.LINKEDIN_SCRAPER_API_URL;
  const scraperApiKey = process.env.LINKEDIN_SCRAPER_API_KEY;

  if (!scraperApiUrl || !scraperApiKey) {
    throw new Error("Missing LINKEDIN_SCRAPER_API_URL or LINKEDIN_SCRAPER_API_KEY in environment variables. Cannot fetch posts.");
  }

  // Example implementation for a generic LinkedIn API
  // You will need to adjust the endpoint and headers based on the exact provider you choose (e.g. Proxycurl vs RapidAPI)
  const response = await fetch(`${scraperApiUrl}?url=${encodeURIComponent(linkedinUrl)}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${scraperApiKey}`,
      "Content-Type": "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Scraper API returned status ${response.status}`);
  }

  const data = await response.json();
  
  // Normalize the data format depending on the API provider
  // Assuming the API returns { posts: [ { text: string, type: 'image' | 'video' | 'text', imageUrls: string[] } ] }
  const posts = data.posts || [];

  if (!posts || posts.length === 0) {
    throw new Error("NO_POSTS");
  }

  return posts;
}

export async function runAnalysisJob(jobId: string, userId: string, linkedinUrl: string) {
  jobsStore.set(jobId, { status: "processing" });

  try {
    // Fails early with a clear message if the active provider has no API key.
    getChatClient();

    // 1. Fetch posts from real API
    const posts = await fetchLinkedInPosts(linkedinUrl);

    // 2. Separate data: we need texts, and we only need images from non-video posts
    const texts: string[] = [];
    const images: string[] = [];

    for (const post of posts) {
      if (post.text) {
        texts.push(post.text);
      }
      
      // If it's a video post, don't fetch the video thumbnail for colors
      // Only fetch images if it's explicitly an image post or carousel
      if (post.type !== 'video' && post.imageUrls && Array.isArray(post.imageUrls)) {
        images.push(...post.imageUrls);
      }
    }

    const combinedText = texts.join("\n\n---\n\n");

    const openai = getChatClient();

    // 3. Call GPT-4o for TEXT analysis (Tone, Content Styles)
    const textAnalysisPromise = openai.chat.completions.create({
      model: textModel(),
      messages: [
        {
          role: "system",
          content: `You are an expert brand analyst. Analyze the user's recent LinkedIn posts.
Output valid JSON only with:
- toneSummary: A 2-3 sentence description of their brand tone and voice.
- contentStyles: An array of strings (choose from: "Educational", "Storytelling", "Opinion Based", "Tutorials", "Thought Leadership", "Behind The Scenes", "Case Studies", "How-To Guides").`
        },
        {
          role: "user",
          content: `Here are the recent posts:\n\n${combinedText}`
        }
      ],
      response_format: { type: "json_object" }
    });

    // 4. Call GPT-4o (Vision) for IMAGE analysis (Colors, Visual Style)
    // If no images exist, we will skip this and use fallback colors
    let visionAnalysisPromise = null;
    if (images.length > 0) {
      const imageContents = images.slice(0, 5).map(url => ({
        type: "image_url" as const,
        image_url: { url }
      }));

      visionAnalysisPromise = openai.chat.completions.create({
        model: textModel(),
        messages: [
          {
            role: "system",
            content: `You are an expert visual brand designer. Analyze the provided images from the user's recent social media posts.
CRITICAL INSTRUCTION: If the user uses personal pictures of themselves, a random place, or standard stock photos without branding, DO NOT consider those as brand colors. ONLY look for branded graphical elements, templates, borders, vector art, or consistent color overlays to determine the brand color.
If you cannot confidently find a true branded color or visual style, return empty strings for those fields.
Output valid JSON only with:
- visualStyle: A string (choose from: "Modern", "Minimal", "Corporate", "Luxury", "Startup", "Creative") or "" if none matches.
- primaryColorHex: A suggested hex color code based on their graphic branding (e.g. "#2563EB") or "" if none found.
- secondaryColorHex: A suggested complementary hex color code or "" if none found.`
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Analyze the branding colors and style from these images." },
              ...imageContents
            ]
          }
        ],
        response_format: { type: "json_object" }
      });
    }

    // Run both analyses in parallel
    const [textResponse, visionResponse] = await Promise.all([
      textAnalysisPromise,
      visionAnalysisPromise
    ]);

    const textResult = JSON.parse(textResponse.choices[0].message.content || "{}");
    const visionResult = visionResponse ? JSON.parse(visionResponse.choices[0].message.content || "{}") : {};

    let aiSummary = textResult.toneSummary || "Professional tone.";
    
    // Inject the post count info into the summary
    aiSummary = `Based on an analysis of your last ${posts.length} posts: ${aiSummary}`;

    const contentStyles = textResult.contentStyles || [];
    
    // Do not assume colors or styles if they weren't found or vision wasn't run
    const visualStyle = visionResult.visualStyle || "";
    const primaryColor = visionResult.primaryColorHex || "";
    const secondaryColor = visionResult.secondaryColorHex || "";

    // 5. Save to Database
    await db.brandProfile.update({
      where: { userId },
      data: {
        aiSummary,
        contentStyles,
        visualStyle,
        primaryColor,
        secondaryColor,
        onboardingStep: 4,
      }
    });

    jobsStore.set(jobId, { status: "complete", result: { aiSummary, visualStyle } });

  } catch (error: any) {
    console.error("Job failed:", error);
    if (error.message === "NO_POSTS") {
      jobsStore.set(jobId, { status: "failed", error: "We couldn't find any recent posts on this profile. Please ensure the URL is correct or set up your style manually." });
    } else {
      jobsStore.set(jobId, { status: "failed", error: "Internal error during analysis. Please try again or set up manually." });
    }
  }
}
