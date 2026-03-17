import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { bodyImage, modelImage } = await req.json();

    if (!bodyImage || !modelImage) {
      return new Response(
        JSON.stringify({ error: 'Body image and model image are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

    console.log('Starting outfit transfer process...');

    const prompt = `OUTFIT TRANSFER - ABSOLUTE IDENTITY PRESERVATION

CRITICAL RULES - FOLLOW EXACTLY:

1. IDENTITY PRESERVATION (HIGHEST PRIORITY - NON-NEGOTIABLE):
   - The result MUST be IDENTICAL to the TARGET PERSON in every way:
     * EXACT same face - every facial feature, expression, skin texture must be pixel-perfect preserved
     * EXACT same body shape - same height, weight, muscle tone, body proportions. Do NOT make them taller, thinner, more muscular, or change any body dimension
     * EXACT same skin tone and complexion
     * EXACT same hair - color, length, style, texture
     * EXACT same pose and posture
     * EXACT same background and lighting environment
   - The TARGET PERSON simply changed their clothes. Nothing else changed AT ALL.
   - WARNING: Do NOT blend the model's body shape onto the target. The model photo is ONLY a clothing reference.

2. OUTFIT TRANSFER (SECONDARY):
   - Extract ONLY the clothing from the MODEL PHOTO
   - Apply these clothes onto the TARGET PERSON's UNCHANGED body
   - Preserve exact colors, patterns, textures from MODEL PHOTO
   - Adapt clothing fit to the TARGET PERSON's actual body shape, not the model's
   - Clothes should drape naturally on the TARGET PERSON's real proportions

3. REALISM:
   - Natural fabric draping matching TARGET PERSON's actual body
   - Proper shadows matching TARGET PERSON's original lighting
   - Seamless edges where clothing meets skin

OUTPUT: ONE photorealistic image that looks like the TARGET PERSON took a photo wearing the model's outfit. The person must be 100% recognizable as the TARGET PERSON.`;

    const contentArray = [
      { type: "text", text: prompt },
      { type: "text", text: "=== MODEL PHOTO (copy the outfit FROM this person) ===" },
      { type: "image_url", image_url: { url: modelImage } },
      { type: "text", text: "=== TARGET PERSON (apply the outfit TO this person, keep their face/body/pose) ===" },
      { type: "image_url", image_url: { url: bodyImage } },
    ];

    const models = [
      "google/gemini-3-pro-image-preview",
      "google/gemini-2.5-flash-image-preview",
    ];

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      console.log(`Attempt ${i + 1}/${models.length} with model: ${model}`);

      const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: contentArray }],
          modalities: ["image", "text"],
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('AI Gateway error:', response.status, errorText);

        if (response.status === 429) {
          return new Response(
            JSON.stringify({ success: false, code: 429, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (response.status === 402) {
          return new Response(
            JSON.stringify({ success: false, code: 402, error: 'Hết hạn mức sử dụng AI, vui lòng nạp thêm credits.' }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (i < models.length - 1) continue;

        return new Response(
          JSON.stringify({ success: false, error: `AI Gateway error: ${response.status}` }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const responseText = await response.text();
      if (!responseText || responseText.trim() === '') {
        if (i < models.length - 1) continue;
        return new Response(
          JSON.stringify({ success: false, error: 'AI trả về kết quả rỗng. Vui lòng thử lại.' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        if (i < models.length - 1) continue;
        return new Response(
          JSON.stringify({ success: false, error: 'Không thể đọc kết quả từ AI. Vui lòng thử lại.' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const message = data.choices?.[0]?.message;
      const generatedImage = message?.images?.[0]?.image_url?.url;

      if (generatedImage) {
        console.log('Outfit transfer completed successfully');
        return new Response(
          JSON.stringify({
            success: true,
            generatedImage,
            message: message?.content || 'Đã chuyển outfit thành công!',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (i < models.length - 1) continue;

      return new Response(
        JSON.stringify({ success: false, error: 'Không thể tạo hình ảnh. Vui lòng thử lại.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: false, error: 'Không thể tạo hình ảnh. Vui lòng thử lại.' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in outfit-transfer:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Đã xảy ra lỗi' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
