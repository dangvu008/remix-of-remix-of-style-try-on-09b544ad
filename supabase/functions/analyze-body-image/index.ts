import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getAIConfig, AI_CORS_ALLOW_HEADERS } from '../_shared/aiProvider.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': AI_CORS_ALLOW_HEADERS,
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Analyzing body image...');

    const { imageBase64 } = await req.json();
    
    if (!imageBase64) {
      return new Response(
        JSON.stringify({ error: 'Image is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const aiCfg = getAIConfig(req, { kind: 'text' });

    const prompt = `Analyze this image and provide a JSON response with the following structure:
{
  "isPerson": boolean (true if there's a clearly visible person in the image),
  "isFullBody": boolean (true if the person's full body is visible from head to at least knees),
  "gender": "male" | "female" | "unknown",
  "quality": "good" | "acceptable" | "poor",
  "issues": string[] (list any issues like "too blurry", "too dark", "face not visible", "not a person", "cropped body", "multiple people", etc.)
}

Be strict about quality:
- "good": Clear, well-lit, single person with full body visible
- "acceptable": Minor issues but still usable for virtual try-on
- "poor": Too blurry, too dark, or major issues that would affect virtual try-on

Only respond with the JSON object, nothing else.`;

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
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageBase64 } }
            ]
          }
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limited, please try again later' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({
            error: aiCfg.source === 'lovable'
              ? 'Hết credits Lovable AI. Vào Profile → Cài đặt AI / API Key để dùng key Gemini/OpenRouter của bạn.'
              : 'Provider báo 402 (hết hạn mức). Kiểm tra số dư API key của bạn.',
            code: 'PAYMENT_REQUIRED',
          }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const errorText = await response.text();
      console.error('AI gateway error:', response.status, errorText);
      throw new Error('AI analysis failed');
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    
    // Parse the JSON response from AI
    let analysis;
    try {
      // Extract JSON from response (handle potential markdown code blocks)
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse AI response:', content);
      // Default fallback
      analysis = {
        isPerson: false,
        isFullBody: false,
        gender: 'unknown',
        quality: 'poor',
        issues: ['Could not analyze image']
      };
    }

    return new Response(
      JSON.stringify(analysis),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in analyze-body-image:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
