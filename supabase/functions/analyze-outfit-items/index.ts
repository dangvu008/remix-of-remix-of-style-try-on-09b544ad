import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getAIConfig, AI_CORS_ALLOW_HEADERS } from '../_shared/aiProvider.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': AI_CORS_ALLOW_HEADERS,
};

interface DetectedItem {
  name: string;
  category: string;
  color?: string;
  style?: string;
  confidence: number;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { imageUrl } = await req.json();

    if (!imageUrl) {
      return new Response(
        JSON.stringify({ error: 'Image URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let aiCfg;
    try {
      aiCfg = getAIConfig(req, { kind: 'text' });
    } catch {
      return new Response(
        JSON.stringify({ items: getMockAnalysis(), source: 'mock' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const response = await fetch(aiCfg.endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${aiCfg.apiKey}`,
        'Content-Type': 'application/json',
        ...(aiCfg.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: aiCfg.model,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `You are a fashion expert AI that analyzes outfit images.
Identify each clothing item and accessory visible in the image.
For each item, provide:
- name: Vietnamese name of the item (e.g., "Áo sơ mi trắng", "Quần jean xanh")
- category: one of [top, bottom, dress, shoes, accessory, outerwear, hat, bag, jewelry, other]
- color: main color in Vietnamese (e.g., "trắng", "đen", "xanh navy")
- style: style description in Vietnamese (e.g., "công sở", "casual", "thể thao")
- confidence: your confidence level from 0 to 1

Return ONLY a JSON array of items, no other text.`
              },
              {
                type: 'image_url',
                image_url: { url: imageUrl }
              }
            ]
          }
        ],
      }),
    });

    if (!response.ok) {
      console.error('AI Gateway error:', response.status);
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limited', items: getMockAnalysis(), source: 'fallback' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: 'Payment required', items: getMockAnalysis(), source: 'fallback' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ items: getMockAnalysis(), source: 'fallback' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    let items: DetectedItem[];
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        items = JSON.parse(jsonMatch[0]);
      } else {
        items = JSON.parse(content);
      }
    } catch {
      console.error('Failed to parse AI response:', content);
      items = getMockAnalysis();
    }

    return new Response(
      JSON.stringify({ items, source: 'ai' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error analyzing outfit:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to analyze outfit', items: getMockAnalysis(), source: 'error-fallback' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function getMockAnalysis(): DetectedItem[] {
  return [
    { name: 'Áo', category: 'top', color: 'không xác định', style: 'casual', confidence: 0.7 },
    { name: 'Quần', category: 'bottom', color: 'không xác định', style: 'casual', confidence: 0.7 },
    { name: 'Giày', category: 'shoes', color: 'không xác định', style: 'casual', confidence: 0.6 }
  ];
}
