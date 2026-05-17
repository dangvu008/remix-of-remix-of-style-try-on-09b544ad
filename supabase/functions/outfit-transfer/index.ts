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

    const { bodyImage, modelImage, includeHairstyle, includeHat } = await req.json();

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

    const prompt = `OUTFIT TRANSFER - TWO-PHASE PROCESS

=== PHASE 1: STUDY AND MEMORIZE THE TARGET PERSON (HIGHEST PRIORITY) ===
Look at the TARGET PERSON photo below FIRST. Memorize EVERYTHING about them:
- Their EXACT face: every facial feature, expression, skin texture, skin tone
- Their EXACT body shape: height, weight, muscle tone, body fat, proportions. Do NOT idealize or change ANY body dimension
- Their EXACT pose: standing angle, leg position, arm position, shoulder tilt, head tilt, spine curvature
- Their EXACT background, lighting, and environment
- Their EXACT hair: color, length, style, texture

You MUST reproduce this person EXACTLY as they are. They are NOT changing their pose, body, or face. They are ONLY changing clothes.

=== PHASE 2: EXTRACT CLOTHING ONLY FROM MODEL PHOTO ===
From the MODEL PHOTO, extract ONLY the clothing design:
- Garment shapes, colors, patterns, textures, fabric type, material finish
- Pay EXTREME attention to FABRIC MATERIAL: satin vs cotton vs denim vs leather vs polyester vs wool vs silk vs nylon etc.
- If the clothing is smooth/matte fabric, output MUST show smooth/matte fabric. If it's denim, output MUST show denim texture.
- Do NOT substitute or approximate materials. A smooth navy jacket is NOT the same as a denim jacket.
- Do NOT extract the model's body shape, height, muscularity, or pose
- The model photo is PURELY a clothing catalog reference. Ignore their body completely.

=== STRICT RULES ===
1. POSE PRESERVATION (NON-NEGOTIABLE):
   - The output pose MUST be PIXEL-IDENTICAL to the TARGET PERSON's pose
   - NEVER change the standing angle, leg position, arm position, or body orientation
   - If target is leaning left, output MUST lean left. If target has arms crossed, output MUST have arms crossed
   - The camera angle and distance MUST match the TARGET PERSON's photo exactly

2. BODY SHAPE PRESERVATION (NON-NEGOTIABLE):
   - Keep the TARGET PERSON's EXACT body proportions: same waist, same shoulders, same legs, same arms
   - Do NOT make them taller, thinner, more muscular, or change ANY body dimension
   - Do NOT blend the model's physique onto the target. The model's body is IRRELEVANT
   - Clothing must drape and fit according to the TARGET PERSON's real body, not the model's

3. FACE PRESERVATION (NON-NEGOTIABLE):
   - The face MUST be 100% identical to the TARGET PERSON
   - Same expression, same skin texture, same complexion, same facial structure

4. CLOTHING APPLICATION:
   - Map the extracted clothing onto the TARGET PERSON's unchanged body
   - Adapt fit naturally to the target's actual proportions
   - Preserve EXACT colors, patterns, and FABRIC MATERIAL/TEXTURE from the model's outfit
   - A smooth polyester jacket MUST remain smooth polyester, NOT become denim or canvas
   - A cotton t-shirt MUST remain cotton, NOT become silk or satin
   - Natural fabric draping matching target's body and pose

5. MATERIAL ACCURACY (NON-NEGOTIABLE):
   - The fabric texture in the output MUST match the source clothing EXACTLY
   - Pay attention to: shininess/matte, weave pattern, thickness, stiffness, drape behavior
   - Common mistakes to AVOID: turning smooth fabric into denim, turning matte into glossy, changing fabric weight

OUTPUT: ONE photorealistic image of the TARGET PERSON in their original pose wearing the model's outfit. The person must be 100% recognizable as themselves.`;

    const contentArray = [
      { type: "text", text: prompt },
      { type: "text", text: "=== TARGET PERSON (STUDY THIS PERSON FIRST - memorize their face, body, and pose) ===" },
      { type: "image_url", image_url: { url: bodyImage } },
      { type: "text", text: "=== MODEL PHOTO (extract ONLY the clothing from this photo, ignore their body) ===" },
      { type: "image_url", image_url: { url: modelImage } },
      { type: "text", text: "=== TARGET PERSON AGAIN (generate output matching THIS EXACT person, pose, and body shape) ===" },
      { type: "image_url", image_url: { url: bodyImage } },
    ];

    const models = [
      "google/gemini-3.1-flash-image-preview",
      "google/gemini-3-pro-image-preview",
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
