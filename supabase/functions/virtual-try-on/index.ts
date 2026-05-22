import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    const { bodyImage, clothingItems, eyeLockStrict, autoRetryOnEyeFail } = await req.json();
    // Defaults: strict eye lock ON, auto-retry ON. Eye check only runs when hair/hat is in play (where face drift is common).
    const strictEyeLock = eyeLockStrict !== false;
    const autoRetry = autoRetryOnEyeFail !== false;

    // Support both single item (legacy) and multiple items
    const items: Array<{ imageUrl: string; name: string; category?: string }> = clothingItems || [];

    if (!bodyImage || items.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Body image and at least one clothing item are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

    console.log('Starting virtual try-on process...');
    console.log('Clothing items:', items.map(i => i.name).join(', '));

    // Build clothing description and image content for the prompt
    const clothingNames = items.map(i => i.name).join(', ');
    const clothingList = items.map((item, idx) => `${idx + 1}. ${item.name}`).join('\n');
    const hasHairHat = items.some(i => (i.category || '').toLowerCase() === 'hair_hat');

    // Detect eyewear (sunglasses/glasses) — these cover the eyes so pixel-level eye comparison is impossible.
    const isEyewear = (s: string) => {
      const t = s.toLowerCase();
      return t.includes('sunglass') || t.includes('eyeglass') || /\bglasses?\b/.test(t) || t.includes('kính') || t.includes('kinh ');
    };
    const hasEyewear = items.some(i => isEyewear(i.name) || isEyewear(i.category || ''));

    // FACE SAFETY MASK — apply ALWAYS, regardless of category. Face must never be redrawn.
    const faceSafetyBlock = `\n\n!!! FACE SAFETY MASK — FACE PIXELS ARE READ-ONLY !!!
Create a protected FACE SAFETY MASK from the ORIGINAL PERSON before any generation. This mask includes both eyes, eyelids, iris/pupil color, eye corners, under-eye area, eyebrows, nose, mouth, cheeks, jawline, chin, ears, skin tone, skin texture, moles/freckles, and exact facial geometry. These pixels are READ-ONLY and must be copied PIXEL-IDENTICALLY from the ORIGINAL PERSON with no redraw, no smoothing, no beautification, no slimming, no symmetry correction, no gaze change, and NO identity blending with any reference image. The reference images contribute CLOTHING ONLY — never face, never skin, never identity.

FACE LOCK (MOST IMPORTANT): The ORIGINAL person's facial identity must remain 100% intact. Same age, same gender, same ethnicity, same expression, same head pose (yaw/pitch/roll). If the face differs from the original photo in any way, the output is INVALID and must be regenerated.

EDIT BOUNDARY: Clothing/hair/headwear edits may touch only pixels OUTSIDE the FACE SAFETY MASK. When placing eyewear (sunglasses/glasses), place the frame OVER the existing face without redrawing nose, cheeks, eyebrows, or surrounding skin.\n`;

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
    const basePrompt = `VIRTUAL CLOTHING TRY-ON - STRICT ACCURACY REQUIRED${faceSafetyBlock}

YOU MUST FOLLOW THESE RULES EXACTLY:

1. IDENTITY PRESERVATION (ABSOLUTELY CRITICAL — DO NOT VIOLATE):
   - Keep the EXACT same face from the original photo: same facial features, same eyes, same eyebrows, same nose, same mouth, same jawline, same cheekbones, same chin, same ears, same skin tone, same skin texture, same age, same gender, same ethnicity, same facial expression
   - DO NOT alter, beautify, smooth, slim, or "improve" the face in any way
   - DO NOT change the head shape, head size, or face proportions
   - Keep the EXACT same body shape, pose, and background
   - ${hairHatBlock}

2. CLOTHING PLACEMENT (CRITICAL):
   - SHOES must be WORN ON THE FEET of the person, NOT floating or placed beside them
   - TOPS/SHIRTS must replace the current top the person is wearing
   - BOTTOMS/PANTS must replace the current bottom the person is wearing
   - ACCESSORIES must be worn properly (bags on shoulder, glasses on face, etc.)
   - HAIR/HAT items MUST BE WORN ON THE HEAD without changing the face (follow the HAIR/HEADWEAR MODE steps above).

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

    // Add clothing items with more specific instructions
    items.forEach((item, idx) => {
      const itemType = item.name.toLowerCase();
      let placement = "wear on body";
      if (itemType.includes('giày') || itemType.includes('shoe') || itemType.includes('sneaker') || itemType.includes('boot')) {
        placement = "MUST BE WORN ON THE FEET - not beside or floating";
      } else if (itemType.includes('áo') || itemType.includes('shirt') || itemType.includes('top') || itemType.includes('jacket')) {
        placement = "replace current top clothing";
      } else if (itemType.includes('quần') || itemType.includes('pant') || itemType.includes('short') || itemType.includes('jean')) {
        placement = "replace current bottom clothing";
      }
      if ((item.category || '').toLowerCase() === 'hair_hat') {
        placement = "MUST BE WORN ON THE HEAD WITHOUT ALTERING THE FACE — if it is a hat/cap/beanie, place naturally on head; if it is a hairstyle/wig reference, REPLACE ONLY the hair strands (length, shape, color, texture) and keep the face, facial features, skin tone, and facial proportions 100% IDENTICAL to the original photo. DO NOT redraw the face.";
      }
      contentArray.push({ type: "text", text: `ITEM ${idx + 1}: "${item.name}" - ${placement}. Use EXACT color from this image:` });
      contentArray.push({ type: "image_url", image_url: { url: item.imageUrl } });
    });

    // Use more capable model first for better accuracy
    const attempts: Array<{ model: string }> = [
      { model: "google/gemini-3.1-flash-image-preview" },
      { model: "google/gemini-3-pro-image-preview" },
    ];

    type RenderResult =
      | { ok: true; image: string; message: string }
      | { ok: false; status?: number; error: string };

    async function renderOnce(extraInstruction: string | null): Promise<RenderResult> {
      // Build per-call content array, optionally prepending an extra correction instruction
      const callContent = extraInstruction
        ? [{ type: "text", text: extraInstruction }, ...contentArray]
        : contentArray;

      for (let i = 0; i < attempts.length; i++) {
        const { model } = attempts[i];
        console.log(`AI attempt ${i + 1}/${attempts.length} with model:`, model);

        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: callContent }],
            modalities: ["image", "text"],
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('AI Gateway error:', response.status, errorText);
          if (response.status === 429) return { ok: false, status: 429, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' };
          if (response.status === 402) return { ok: false, status: 402, error: 'Hết hạn mức sử dụng AI, vui lòng nạp thêm credits.' };
          if (i < attempts.length - 1) continue;
          return { ok: false, status: response.status, error: `AI Gateway error: ${response.status}` };
        }

        const responseText = await response.text();
        if (!responseText || responseText.trim() === '') {
          if (i < attempts.length - 1) continue;
          return { ok: false, error: 'AI trả về kết quả rỗng. Vui lòng thử lại.' };
        }
        let data;
        try { data = JSON.parse(responseText); } catch {
          if (i < attempts.length - 1) continue;
          return { ok: false, error: 'Không thể đọc kết quả từ AI. Vui lòng thử lại.' };
        }
        const message = data.choices?.[0]?.message;
        const generatedImage = message?.images?.[0]?.image_url?.url;
        if (generatedImage) {
          return { ok: true, image: generatedImage, message: message?.content || 'Đã tạo hình ảnh thử đồ thành công!' };
        }
        if (i < attempts.length - 1) continue;
        return { ok: false, error: 'Không thể tạo hình ảnh thử đồ. Vui lòng thử lại.' };
      }
      return { ok: false, error: 'Không thể tạo hình ảnh thử đồ. Vui lòng thử lại.' };
    }

    async function evaluateEyeFidelity(targetUrl: string, outputUrl: string): Promise<{ score: number; passed: boolean; issues: string[] } | null> {
      try {
        const evalPrompt = `You are a strict face-identity auditor. Compare the EYE REGION ONLY (both eyes: eyelids, iris color, eye shape, gaze direction, eye spacing, eye corners, under-eye area) between the TARGET image and the OUTPUT image. Ignore hair, clothing, background, lighting.

Respond ONLY with compact JSON, no markdown:
{"eye_identity_score": 0-100, "iris_color_match": true|false, "eye_shape_match": true|false, "gaze_match": true|false, "size_position_match": true|false, "issues": ["short issue strings"]}

Pass: eye_identity_score >= 85 AND all four flags true.`;

        const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{
              role: "user",
              content: [
                { type: "text", text: evalPrompt },
                { type: "text", text: "TARGET (ground truth):" },
                { type: "image_url", image_url: { url: targetUrl } },
                { type: "text", text: "OUTPUT (to verify):" },
                { type: "image_url", image_url: { url: outputUrl } },
              ],
            }],
          }),
        });
        if (!resp.ok) { console.warn('Eye check skipped, status', resp.status); return null; }
        const data = await resp.json();
        const text: string = data?.choices?.[0]?.message?.content ?? '';
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) { console.warn('Eye check skipped, no JSON'); return null; }
        const parsed = JSON.parse(jsonMatch[0]);
        const score = Number(parsed.eye_identity_score ?? 0);
        const flagsOk = parsed.iris_color_match && parsed.eye_shape_match && parsed.gaze_match && parsed.size_position_match;
        const issues: string[] = Array.isArray(parsed.issues) ? parsed.issues.map(String) : [];
        return { score, passed: score >= 85 && !!flagsOk, issues };
      } catch (e) {
        console.warn('Eye check error:', e);
        return null;
      }
    }

    // Only run eye fidelity check + auto re-render when the head region is being modified (hair/hat)
    // AND the eyes are actually visible in the original (skip when eyewear covers them).
    const shouldRunEyeCheck = strictEyeLock && hasHairHat && !hasEyewear;
    const MAX_RENDERS = shouldRunEyeCheck && autoRetry ? 3 : 1;

    let best: { image: string; message: string; score: number } | null = null;
    let lastEyeCheck: { score: number; passed: boolean; issues: string[]; attempts: number } | null = null;
    let lastError: { status?: number; error: string } | null = null;

    for (let attempt = 1; attempt <= MAX_RENDERS; attempt++) {
      const extra = attempt > 1 && lastEyeCheck
        ? `!!! EYE REGRESSION CORRECTION (attempt ${attempt}) !!!\nThe previous render altered the ORIGINAL person's eyes. Detected issues: ${lastEyeCheck.issues.join('; ') || 'eye identity drift'}. You MUST copy the eye region (eyelids, iris color/pattern, pupil, eye shape, eye corners, gaze direction, eye spacing, eyelashes, under-eye shadows) PIXEL-IDENTICALLY from the ORIGINAL photo. Do not redraw, smooth, beautify, recolor, or change gaze. Treat eye pixels as read-only.\n\n`
        : null;

      console.log(`Render attempt ${attempt}/${MAX_RENDERS}${extra ? ' (with eye-correction)' : ''}`);
      const r = await renderOnce(extra);
      if (!r.ok) {
        lastError = { status: r.status, error: r.error };
        if (r.status === 429 || r.status === 402) break;
        continue;
      }

      if (!shouldRunEyeCheck) {
        best = { image: r.image, message: r.message, score: 100 };
        break;
      }

      const check = await evaluateEyeFidelity(bodyImage, r.image);
      if (!check) {
        // Eye check unavailable — accept this render
        best = { image: r.image, message: r.message, score: 0 };
        lastEyeCheck = { score: 0, passed: true, issues: ['eye-check unavailable'], attempts: attempt };
        break;
      }
      lastEyeCheck = { ...check, attempts: attempt };
      if (!best || check.score > best.score) best = { image: r.image, message: r.message, score: check.score };
      console.log(`Eye check attempt ${attempt}: score=${check.score} passed=${check.passed}`);
      if (check.passed) break;
    }

    if (best) {
      console.log('Virtual try-on completed successfully');
      return new Response(
        JSON.stringify({
          success: true,
          generatedImage: best.image,
          message: best.message,
          eyeCheck: lastEyeCheck,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        success: false,
        code: lastError?.status,
        error: lastError?.error || 'Không thể tạo hình ảnh thử đồ. Vui lòng thử lại.',
      }),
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
