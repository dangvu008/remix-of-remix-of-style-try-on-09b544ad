import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface AnalysisResult {
  suitable: boolean;
  reason?: string;
  peopleCount: number;
  hasTextOverlay: boolean;
  hasComplexBackground: boolean;
  isBannerOrAd: boolean;
  suggestions: string[];
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { imageData } = await req.json();

    if (!imageData) {
      return new Response(
        JSON.stringify({ error: 'Image data is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      // No key - skip analysis, allow through
      return new Response(
        JSON.stringify({ suitable: true, peopleCount: 1, hasTextOverlay: false, hasComplexBackground: false, isBannerOrAd: false, suggestions: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const prompt = `Analyze this image for virtual try-on suitability. Return ONLY a JSON object with these fields:
{
  "suitable": boolean (true if image shows exactly 1 person clearly visible, suitable for outfit extraction),
  "peopleCount": number (how many people are visible),
  "hasTextOverlay": boolean (true if image has promotional text, watermarks, price tags, or text overlays),
  "hasComplexBackground": boolean (true if background is very cluttered or distracting),
  "isBannerOrAd": boolean (true if this looks like an advertising banner, promotional poster, or marketing material),
  "reason": string (brief explanation in Vietnamese why it may not be suitable, or empty if suitable),
  "suggestions": string[] (Vietnamese suggestions to help user get better results, max 3 items)
}

Rules:
- Image with 1 clear person wearing visible outfit = suitable
- Image with multiple people = not suitable (suggest cropping)
- Advertising banners/posters with text overlays = not suitable
- Blurry or very small person = not suitable
- Person partially visible (cut off) = may be suitable if outfit is visible

Return ONLY the JSON, no markdown or extra text.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageData } },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error('AI analysis error:', response.status);
      // On error, allow through rather than blocking
      return new Response(
        JSON.stringify({ suitable: true, peopleCount: 1, hasTextOverlay: false, hasComplexBackground: false, isBannerOrAd: false, suggestions: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    let analysis: AnalysisResult;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0]);
      } else {
        analysis = JSON.parse(content);
      }
    } catch {
      console.error('Failed to parse analysis:', content);
      // Default: allow through
      analysis = { suitable: true, peopleCount: 1, hasTextOverlay: false, hasComplexBackground: false, isBannerOrAd: false, suggestions: [] };
    }

    return new Response(
      JSON.stringify(analysis),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error analyzing model image:', error);
    return new Response(
      JSON.stringify({ suitable: true, peopleCount: 1, hasTextOverlay: false, hasComplexBackground: false, isBannerOrAd: false, suggestions: [] }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
