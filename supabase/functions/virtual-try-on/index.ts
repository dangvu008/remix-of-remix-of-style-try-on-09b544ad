import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getAIConfig, AI_CORS_ALLOW_HEADERS } from '../_shared/aiProvider.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': AI_CORS_ALLOW_HEADERS,
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify authentication
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      console.error('No authorization header provided');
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
      console.error('Authentication failed:', authError?.message);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Authenticated user:', user.id);

    const { bodyImage, clothingItems } = await req.json();

    // Support both single item (legacy) and multiple items
    const items: Array<{ imageUrl: string; name: string; category?: string }> = clothingItems || [];

    if (!bodyImage || items.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Body image and at least one clothing item are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // AI provider is resolved per request (supports user-supplied API keys via headers).

    console.log('Starting virtual try-on process...');
    console.log('Clothing items:', items.map(i => i.name).join(', '));

    // Build clothing description and image content for the prompt
    const clothingNames = items.map(i => i.name).join(', ');
    const clothingList = items.map((item, idx) => `${idx + 1}. ${item.name}`).join('\n');
    const hasHairHat = items.some(i => (i.category || '').toLowerCase() === 'hair_hat');

    // Top-priority face safety block, only when hair/hat is involved (ported from outfit-transfer)
    const faceSafetyBlock = hasHairHat
      ? `\n\n!!! FACE SAFETY MASK — EYES/FACE ARE READ-ONLY PIXELS !!!
Because this request changes hair and/or headwear, create a protected FACE SAFETY MASK from the ORIGINAL PERSON before any generation. This mask includes both eyes, eyelids, iris/pupil color, eye corners, under-eye area, eyebrows, nose, mouth, cheeks, jawline, chin, ears, skin texture, moles/freckles, and exact facial geometry. These pixels are READ-ONLY and must be copied from the ORIGINAL PERSON with no redraw, no smoothing, no beautification, no symmetry correction, no gaze change, and no identity blending.

EYE LOCK (MOST IMPORTANT): The ORIGINAL person's eyes must remain pixel-identical: same size, spacing, eyelid folds, gaze direction, iris color, catchlights, eye corners, eyelashes, and under-eye shadows. Do NOT enlarge, sharpen, stylize, rotate, brighten, or replace the eyes. If the eyes differ from the original photo in any way, the output is invalid and must be regenerated.

HEAD EDIT BOUNDARY: Hair and headwear edits may touch only hair/headwear pixels outside the FACE SAFETY MASK. When removing original headwear or applying the new hairstyle/hat, blend around the original hairline and skull without crossing into eyes, eyebrows, forehead skin landmarks, ears, or facial features.\n`
      : '';

    // Detailed hair-replacement instructions with hairline landmark binding (ported from outfit-transfer)
    const hairHatBlock = hasHairHat
      ? `HAIR/HEADWEAR MODE — FACE LOCK + HAIRLINE LANDMARK BINDING (CRITICAL):

         STEP A — FACE LOCK (ABSOLUTE, NON-NEGOTIABLE):
         Before touching any hair pixel, lock these ORIGINAL facial landmarks as IMMUTABLE anchors. They MUST NOT move, scale, rotate, recolor, or deform by even 1 pixel:
           * Eyes: position, shape, iris color, eyelid crease, eye spacing (inter-pupillary distance)
           * Eyebrows: shape, thickness, arch, color, exact position
           * Nose: bridge, tip, nostrils, length, width
           * Mouth & lips: shape, fullness, corners, exact position
           * Jawline, chin, cheekbones, cheek volume
           * Ears: shape, size, position, piercing details
           * Skin: tone, texture, freckles, moles, blemishes, micro-details
           * Facial proportions (eye-to-nose, nose-to-mouth, mouth-to-chin distances)
           * Head pose: yaw, pitch, roll — IDENTICAL to the ORIGINAL photo
         If any of these change, the output is INVALID.

         STEP B — DETECT THE ORIGINAL PERSON'S NATURAL HAIRLINE LANDMARKS (NOT the reference's):
           * Forehead height and the exact frontal hairline curve
           * Temple hairline shape (left and right), sideburn position relative to ears
           * Nape/back hairline, crown position, skull shape, head circumference
         These hairline landmarks become the BOUNDARY that any new hair must follow.

         STEP C — MANDATORY OVERRIDE OF EXISTING HEADWEAR:
         The hair/hat reference REPLACES whatever is currently on the head in the original photo. If the original person is wearing a hat, cap, helmet, hard hat, beanie, hood, or any headwear, you MUST REMOVE it completely before applying the reference. Reconstruct the hair/scalp region underneath the removed headwear from the ORIGINAL person's hairline landmarks (Step B), NOT from the reference image. Never keep the original headwear together with the new reference.

         STEP D — APPLY THE REFERENCE:
           * If the reference is a HAIRSTYLE/WIG: take ONLY stylistic attributes (cut, length, layers, parting side, texture, volume, color, highlights) and RE-GROW that hairstyle from the ORIGINAL person's actual hairline. Show strand-level detail at the hairline. Cast soft, physically correct shadows using the ORIGINAL photo's light direction.
           * If the reference is a HAT/CAP/BEANIE/HELMET: place ONLY that headwear (same shape, color, material, logo, angle) on top of the ORIGINAL person's hair, fitted to the ORIGINAL head size and lighting.

         STEP E — FORBIDDEN OPERATIONS:
           * Do NOT swap, morph, or "beautify" the face
           * Do NOT shift the hairline up/down
           * Do NOT paste hair/hats as a flat 2D layer
           * Do NOT change head tilt/angle
           * Do NOT keep ANY trace of the original headwear (silhouette, compression marks, hair dents, shadow)

         VERIFICATION CHECK before output: face landmarks match ORIGINAL 1:1, hair starts at ORIGINAL hairline, no remnants of original headwear, lighting matches ORIGINAL photo. If any check fails, redo.`
      : `Keep the EXACT same hair from the original photo (no hairstyle changes).`;

    // Use Lovable AI Gateway with improved prompt for accuracy
    const hairChangeBanner = hasHairHat
      ? `\n\n🔴 MANDATORY HAIR TRANSFORMATION 🔴
This request INCLUDES a HAIR/HEADWEAR change. You MUST visibly modify the person's hair or add the headwear shown in the HAIR reference image. The output is INVALID if the hair in the final image looks identical to the ORIGINAL photo's hair. Replacing the hair is REQUIRED — not optional. Apply the hair/headwear reference exactly as described in the HAIR/HEADWEAR MODE block below.\n`
      : '';

    const basePrompt = `VIRTUAL CLOTHING TRY-ON - STRICT ACCURACY REQUIRED${faceSafetyBlock}${hairChangeBanner}

YOU MUST FOLLOW THESE RULES EXACTLY:

1. IDENTITY PRESERVATION (ABSOLUTELY CRITICAL — DO NOT VIOLATE):
   - Keep the EXACT same face from the original photo: same facial features, same eyes, same eyebrows, same nose, same mouth, same jawline, same cheekbones, same chin, same ears, same skin tone, same skin texture, same age, same gender, same ethnicity, same facial expression
   - DO NOT alter, beautify, smooth, slim, or "improve" the face in any way
   - DO NOT change the head shape, head size, or face proportions
   - Keep the EXACT same body shape, pose, and background
   - ${hairHatBlock}

2. CLOTHING PLACEMENT (CRITICAL):
   - SHOES must be WORN ON THE FEET of the person, NOT floating or placed beside them
   - TOPS/SHIRTS must FULLY replace the current top — remove ALL of the original top including sleeves, collar, cuffs, hem. No fragment of the previous shirt/blouse may remain visible anywhere on arms, shoulders, neck, or torso.
   - BOTTOMS/PANTS must FULLY replace the current bottom — remove ALL of the original skirt/pants/shorts including waistband and any visible fabric. No fragment may remain on hips, thighs, or legs.
   - DRESSES / JUMPSUITS / ONE-PIECE GARMENTS replace BOTH top AND bottom at once. You MUST remove the entire original top (including all sleeve fabric on both arms, even if the new dress has shorter sleeves — re-render the bare arm skin underneath using the person's actual skin tone) AND the entire original bottom. Do NOT leave puffy sleeves, cuffs, or any colored fabric from the original outfit poking out from under or beside the new dress.
   - When the new garment has shorter/different sleeves than the original, the exposed arm areas MUST be re-rendered as natural bare skin matching the person's skin tone — never keep the original sleeve fabric as a "second layer".
   - ACCESSORIES must be worn properly (bags on shoulder, glasses on face, etc.)
   - HAIR/HAT items MUST BE WORN ON THE HEAD without changing the face (follow the HAIR/HEADWEAR MODE steps above).

CRITICAL ANTI-GHOSTING CHECK: Before output, scan the arms, shoulders, neckline, waist, and hem of the new outfit. If ANY fabric, color, or texture from the ORIGINAL clothing is still visible (e.g. green sleeves remaining when applying a red dress), you MUST redo and erase those remnants by re-rendering bare skin or the new garment in that area.


3. COLOR & DESIGN ACCURACY (CRITICAL):
   - Each clothing item MUST have the EXACT SAME COLOR as shown in its reference image
   - Each clothing item MUST have the EXACT SAME PATTERN/DESIGN as its reference
   - Do NOT change or blend colors - use the EXACT colors from the clothing reference images

4. FABRIC & MATERIAL ACCURACY (CRITICAL):
   - Each clothing item MUST preserve the EXACT SAME FABRIC MATERIAL/TEXTURE from its reference image
   - Smooth polyester MUST remain smooth polyester, NOT become denim or canvas
   - Denim MUST remain denim, cotton MUST remain cotton, silk MUST remain silk
   - Pay attention to: shininess/matte finish, weave pattern, fabric thickness, stiffness
   - Do NOT substitute or approximate materials - a smooth navy jacket is NOT a denim jacket

5. REALISM:
   - Natural fabric draping and shadows matching the actual material type
   - Proper perspective matching the body pose
   - Seamless integration - should look like a real photo

CLOTHING TO APPLY: ${clothingNames}

OUTPUT: Generate ONE photorealistic image showing the person WEARING all specified items correctly with EXACT fabric materials preserved.`;

    // Build content array with body image first, then clothing images
    const contentArray: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
      { type: "text", text: basePrompt },
      { type: "text", text: "=== ORIGINAL PHOTO (keep this person's face and body) ===" },
      { type: "image_url", image_url: { url: bodyImage } },
      { type: "text", text: "=== CLOTHING ITEMS (apply these to the person) ===" },
    ];

    // Place hair/hat items FIRST so the model treats hair transformation as the primary edit
    const sortedItems = [...items].sort((a, b) => {
      const aHair = (a.category || '').toLowerCase() === 'hair_hat' ? 0 : 1;
      const bHair = (b.category || '').toLowerCase() === 'hair_hat' ? 0 : 1;
      return aHair - bHair;
    });

    // Add clothing items with more specific instructions
    sortedItems.forEach((item, idx) => {
      const itemType = item.name.toLowerCase();
      const isHairHat = (item.category || '').toLowerCase() === 'hair_hat';
      let placement = "wear on body";
      if (itemType.includes('giày') || itemType.includes('shoe') || itemType.includes('sneaker') || itemType.includes('boot')) {
        placement = "MUST BE WORN ON THE FEET - not beside or floating";
      } else if (itemType.includes('áo') || itemType.includes('shirt') || itemType.includes('top') || itemType.includes('jacket')) {
        placement = "replace current top clothing";
      } else if (itemType.includes('quần') || itemType.includes('pant') || itemType.includes('short') || itemType.includes('jean')) {
        placement = "replace current bottom clothing";
      }
      if (isHairHat) {
        placement = "MUST BE WORN ON THE HEAD WITHOUT ALTERING THE FACE — if it is a hat/cap/beanie, place naturally on head; if it is a hairstyle/wig reference, REPLACE ONLY the hair strands (length, shape, color, texture) and keep the face, facial features, skin tone, and facial proportions 100% IDENTICAL to the original photo. DO NOT redraw the face.";
      }
      const itemLabel = isHairHat ? `HAIR/HEADWEAR ITEM ${idx + 1} (MUST CHANGE HAIR)` : `ITEM ${idx + 1}`;
      contentArray.push({ type: "text", text: `${itemLabel}: "${item.name}" - ${placement}. Use EXACT color from this image:` });
      contentArray.push({ type: "image_url", image_url: { url: item.imageUrl } });
    });

    // Use more capable model first for better accuracy
    const attempts: Array<{ model: string }> = [
      { model: "google/gemini-3.1-flash-image-preview" },
      { model: "google/gemini-3-pro-image-preview" },
    ];

    let lastTextResponse: string | undefined;

    for (let i = 0; i < attempts.length; i++) {
      const { model } = attempts[i];
      const aiCfg = getAIConfig(req, { kind: 'image', imageModel: model });
      console.log(`AI attempt ${i + 1}/${attempts.length} via ${aiCfg.source}, model:`, aiCfg.model);

      const response = await fetch(aiCfg.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiCfg.apiKey}`,
          "Content-Type": "application/json",
          ...(aiCfg.extraHeaders || {}),
        },
        body: JSON.stringify({
          model: aiCfg.model,
          messages: [
            {
              role: "user",
              content: contentArray,
            },
          ],
          modalities: ["image", "text"],
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('AI Gateway error:', response.status, errorText);

        const srcLabel =
          aiCfg.source === 'lovable' ? 'Lovable AI (credits hệ thống)'
          : aiCfg.source === 'user-gemini' ? 'API key Gemini của bạn'
          : aiCfg.source === 'user-openai' ? 'API key OpenAI của bạn'
          : aiCfg.source === 'user-openrouter' ? 'API key OpenRouter của bạn'
          : aiCfg.source;

        // Trích nguyên nhân ngắn gọn từ errorText (nếu là JSON, lấy message)
        let detail = errorText.slice(0, 200);
        try {
          const j = JSON.parse(errorText);
          detail = j?.error?.message || j?.message || j?.error || detail;
          if (typeof detail !== 'string') detail = JSON.stringify(detail).slice(0, 200);
        } catch {}

        // Surface these to the client as JSON (avoid non-2xx so the client can read the message)
        if (response.status === 429) {
          return new Response(
            JSON.stringify({ success: false, code: 429, source: aiCfg.source, model: aiCfg.model,
              error: `Quá nhiều yêu cầu tới ${srcLabel}. Vui lòng thử lại sau hoặc đổi sang key khác trong Cài đặt AI.` }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (response.status === 402) {
          return new Response(
            JSON.stringify({ success: false, code: 402, source: aiCfg.source, model: aiCfg.model,
              error: `Hết hạn mức / credit trên ${srcLabel}. ${aiCfg.source === 'lovable' ? 'Vào Cài đặt AI để thêm API key Gemini/OpenRouter của bạn.' : 'Kiểm tra số dư / hạn mức của API key này.'}` }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (response.status === 401 || response.status === 403) {
          return new Response(
            JSON.stringify({ success: false, code: response.status, source: aiCfg.source, model: aiCfg.model,
              error: `${srcLabel} bị từ chối (HTTP ${response.status}): API key sai/hết hạn hoặc không có quyền dùng model ${aiCfg.model}. Chi tiết: ${detail}` }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (response.status === 404) {
          return new Response(
            JSON.stringify({ success: false, code: 404, source: aiCfg.source, model: aiCfg.model,
              error: `${srcLabel} không tìm thấy model ${aiCfg.model} (HTTP 404). Chi tiết: ${detail}` }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // If the first model fails (e.g., 400), try the fallback model once.
        if (i < attempts.length - 1) {
          console.log('Retrying with fallback model due to non-OK response...');
          continue;
        }

        return new Response(
          JSON.stringify({ success: false, source: aiCfg.source, model: aiCfg.model,
            error: `Lỗi từ ${srcLabel} (HTTP ${response.status}): ${detail}` }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }


      // Safely parse response body
      const responseText = await response.text();
      console.log('Raw response length:', responseText.length);
      
      if (!responseText || responseText.trim() === '') {
        console.error('Empty response from AI Gateway');
        if (i < attempts.length - 1) {
          console.log('Retrying with fallback model due to empty response...');
          continue;
        }
        return new Response(
          JSON.stringify({ success: false, error: 'AI trả về kết quả rỗng. Vui lòng thử lại.' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let data;
      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Failed to parse AI response:', parseError, 'Response:', responseText.substring(0, 500));
        if (i < attempts.length - 1) {
          console.log('Retrying with fallback model due to JSON parse error...');
          continue;
        }
        return new Response(
          JSON.stringify({ success: false, error: 'Không thể đọc kết quả từ AI. Vui lòng thử lại.' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const message = data.choices?.[0]?.message;

      console.log('AI response structure:', JSON.stringify({
        hasChoices: !!data.choices,
        messageKeys: message ? Object.keys(message) : [],
        hasImages: !!message?.images,
        imageCount: message?.images?.length || 0,
      }));

      const generatedImage = message?.images?.[0]?.image_url?.url;
      lastTextResponse = message?.content;

      if (generatedImage) {
        console.log('Virtual try-on completed successfully');
        return new Response(
          JSON.stringify({
            success: true,
            generatedImage,
            message: lastTextResponse || 'Đã tạo hình ảnh thử đồ thành công!',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.error('No image generated in response:', JSON.stringify(data));

      // If we have more attempts left, try again.
      if (i < attempts.length - 1) {
        console.log('No image returned; retrying with fallback model/prompt...');
        continue;
      }

      // Surface AI failure as a readable JSON response (non-2xx would hide body from the client SDK)
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Không thể tạo hình ảnh thử đồ. Vui lòng thử lại.',
          textResponse: lastTextResponse,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Should never reach here
    return new Response(
      JSON.stringify({ success: false, error: 'Không thể tạo hình ảnh thử đồ. Vui lòng thử lại.' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in virtual-try-on function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Đã xảy ra lỗi khi xử lý hình ảnh';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
