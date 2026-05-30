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

    const { bodyImage, modelImage, includeHairstyle, includeHat, hatOnly, eyeLockStrict, autoRetryOnEyeFail } = await req.json();
    const strictEyeLock = eyeLockStrict !== false; // default true
    const autoRetry = autoRetryOnEyeFail !== false; // default true
    const isHatOnly = !!hatOnly;

    if (!bodyImage || !modelImage) {
      return new Response(
        JSON.stringify({ error: 'Body image and model image are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // AI provider is resolved per request (supports user-supplied API keys via headers).

    console.log('Starting outfit transfer process...');

    // Build conditional instructions for hairstyle / hat
    const hairInstruction = includeHairstyle
      ? `- HAIRSTYLE TRANSFER ENABLED — WITH FACE LOCK + HAIRLINE LANDMARK BINDING (CRITICAL):

  STEP A — FACE LOCK (ABSOLUTE, NON-NEGOTIABLE):
  Before touching any hair pixel, lock these TARGET facial landmarks as IMMUTABLE anchors. They MUST NOT move, scale, rotate, recolor, or deform by even 1 pixel:
    * Eyes: position, shape, iris color, eyelid crease, eye spacing (inter-pupillary distance)
    * Eyebrows: shape, thickness, arch, color, exact position
    * Nose: bridge, tip, nostrils, length, width
    * Mouth & lips: shape, fullness, corners, exact position
    * Jawline, chin, cheekbones, cheek volume
    * Ears: shape, size, position, piercing details
    * Skin: tone, texture, freckles, moles, blemishes, micro-details
    * Facial proportions (eye-to-nose, nose-to-mouth, mouth-to-chin distances)
    * Head pose: yaw, pitch, roll — IDENTICAL to the TARGET photo
  If any of these change, the output is INVALID. The face must be 100% the TARGET's face — a stranger looking at the output and the original side-by-side must say "same person".

  STEP B — DETECT TARGET'S NATURAL HAIRLINE LANDMARKS:
  Identify on the TARGET (not the model):
    * Forehead height and the exact frontal hairline curve
    * Temple hairline shape (left and right)
    * Sideburn position relative to the ears
    * Nape/back hairline
    * Crown position and scalp curvature
    * Head circumference and skull shape
  These hairline landmarks become the BOUNDARY that the new hair must follow.

  STEP C — RE-RENDER MODEL'S HAIRSTYLE ONTO TARGET'S HEAD:
  Take ONLY the stylistic attributes from the MODEL's hair: cut, length, layers, parting side, texture (straight/wavy/curly), volume, color, highlights.
  Then RE-GROW that hairstyle from the TARGET's actual hairline detected in Step B. The hair must:
    * Start exactly at the TARGET's natural hairline — never cover or shift the TARGET's forehead, eyebrows, or temples beyond what their own hairline allows
    * Wrap the TARGET's actual skull shape and head size (not the model's)
    * Cast soft, physically correct shadows on the TARGET's forehead and neck using the TARGET photo's light direction and color temperature
    * Show strand-level detail at the hairline (baby hairs, individual strands) so the transition from skin to hair is photoreal, not a pasted mask
    * Leave the ears exactly as the TARGET's ears — do not reshape them to match the model

  STEP D — FORBIDDEN OPERATIONS:
  * Do NOT swap, morph, or "beautify" the face
  * Do NOT borrow the model's forehead, eyebrows, eyes, nose, mouth, jawline, ears, or skin tone
  * Do NOT shift the hairline up/down to match the model's forehead height
  * Do NOT paste the model's hair as a flat 2D layer
  * Do NOT change the head's tilt or angle to match the model

  VERIFICATION CHECK before output: face landmarks match TARGET 1:1, hair starts at TARGET's hairline, lighting on hair matches TARGET photo. If any check fails, redo.`
      : `- HAIRSTYLE PRESERVATION (STRICT) + FACE LOCK: Keep the TARGET PERSON's hair AND face PIXEL-IDENTICAL to their original photo (same hairline, color, length, style, texture, parting, volume; same eyes, brows, nose, mouth, jaw, ears, skin). Do NOT copy, blend, or take inspiration from the model's hair or face under any circumstance.`;

    const hatInstruction = includeHat
      ? `- HAT/HEADWEAR TRANSFER ENABLED: If the MODEL is wearing a hat, cap, helmet, beanie, or any headwear, place that EXACT headwear on the TARGET PERSON's head (same shape, color, material, logo, angle). Fit it naturally to the target's head size and the target's lighting. If the model has no headwear, do not add any.`
      : `- FORCED HEADWEAR REMOVAL (ABSOLUTE, NON-NEGOTIABLE): The MODEL's hat/cap/helmet/beanie/hood/headband/visor/crown/turban/scarf or ANY object touching, covering, wrapping, shadowing, or sitting on the MODEL's head is a FORBIDDEN OBJECT and must be fully erased from the transfer.
  * This rule applies even when the MODEL is very clearly wearing headwear, even if it is large, bright, branded, or visually dominant.
  * DO NOT copy its shape, silhouette, color, logo, rim, brim, straps, buckles, shadow, compression marks, hair dents, or any implied outline.
  * Treat the model's headwear as transparent/air during extraction. It is NOT part of the clothing outfit.
  * If the model headwear hides hair/forehead/ears in the source, DO NOT hallucinate it onto the target. Reconstruct the TARGET head region only from the TARGET image and hairstyle option.
  * If the TARGET originally has no hat, the output must show no hat at all. If the TARGET originally has their own headwear, keep ONLY the TARGET's original headwear unchanged.
  * FINAL NEGATIVE CHECK: before output, scan the whole image for any model-derived headwear artifact. If any cap/helmet/hat/hood/headband/visor/brim/strap remains, the output is INVALID and must be regenerated without it.`;

    const headRule = !includeHat
      ? `\n\n!!! TOP-PRIORITY FORCED HEADWEAR SUPPRESSION !!!\nThe hat option is OFF. Therefore ALL headwear from the MODEL is a banned object, not an accessory to transfer. Completely ignore and remove every model-derived hat, cap, helmet, hard hat, beanie, hood, visor, headband, turban, scarf, crown, brim, strap, logo, edge, shadow, indentation, or headwear silhouette. Only transfer clothing below the head/neck plus hairstyle only if explicitly enabled. The output MUST NOT contain any model headwear, even when the model is obviously wearing it.\n`
      : '';

    const faceSafetyRule = (includeHairstyle || !includeHat)
      ? (strictEyeLock
        ? `\n\n!!! FACE SAFETY MASK — EYES/FACE ARE READ-ONLY PIXELS !!!\nBecause this request may remove model headwear and/or change hairstyle, create a protected FACE SAFETY MASK from the TARGET PERSON before any generation. This mask includes both eyes, eyelids, iris/pupil color, eye corners, under-eye area, eyebrows, nose, mouth, cheeks, jawline, chin, ears, skin texture, moles/freckles, and exact facial geometry. These pixels are READ-ONLY and must be copied from the TARGET PERSON with no redraw, no smoothing, no beautification, no symmetry correction, no gaze change, and no identity blending.\n\nEYE LOCK (MOST IMPORTANT): The TARGET's eyes must remain pixel-identical: same size, spacing, eyelid folds, gaze direction, iris color, catchlights, eye corners, eyelashes, and under-eye shadows. Do NOT enlarge, sharpen, stylize, rotate, brighten, or replace the eyes. If the eyes differ from the target photo in any way, the output is invalid and must be regenerated.\n\nHEAD EDIT BOUNDARY: Hair and headwear edits may touch only hair/headwear pixels outside the FACE SAFETY MASK. When removing a model hat or applying model hairstyle, blend around the target hairline and skull without crossing into eyes, eyebrows, forehead skin landmarks, ears, or facial features.\n`
        : `\n\n!!! FACE PRESERVATION (RELAXED EYE LOCK) !!!\nKeep the TARGET PERSON's facial identity intact (same eyes shape/color, brows, nose, mouth, jaw, ears, skin tone, freckles). Minor re-rendering of eye pixels for lighting/anti-aliasing is acceptable, but do NOT change identity, eye size/spacing, gaze direction, or iris color. Hair and headwear edits should still avoid crossing into facial features beyond what natural lighting requires.\n`)
      : '';

    const hatOnlyPrompt = `!!! PRIMARY TASK: HAT-ONLY TRANSFER — NOTHING ELSE CHANGES !!!

Your ONLY job is to take the HAT/CAP/HEADWEAR worn by the MODEL and place it on the TARGET PERSON's head. EVERYTHING ELSE in the TARGET photo must remain 100% PIXEL-IDENTICAL to the original TARGET image.

ABSOLUTE PRESERVATION (DO NOT MODIFY ANY OF THESE):
- TARGET's clothing: keep every garment EXACTLY as in the TARGET photo — same top, same bottom, same dress/skirt, same footwear, same accessories, same colors, same patterns, same fabric, same wrinkles. DO NOT replace, recolor, or restyle any clothing.
- TARGET's hair: keep the same hairline, color, length, parting, texture, volume. Only the area covered by the new hat may be hidden by the hat — the rest of the hair stays untouched.
- TARGET's face: eyes, eyebrows, nose, mouth, jaw, cheeks, ears, skin tone, skin texture, freckles, moles, expression — PIXEL-IDENTICAL.
- TARGET's body shape, pose, hands, arms, legs, posture — PIXEL-IDENTICAL.
- TARGET's background, lighting, color temperature, camera angle — PIXEL-IDENTICAL.

WHAT TO DO:
1. From the MODEL photo, extract ONLY the headwear (hat/cap/helmet/beanie/visor): its exact shape, color, material, logo, brim, angle, tilt.
2. If the TARGET is already wearing headwear, REMOVE the TARGET's original headwear first, then place the MODEL's headwear in its place, fitted to the TARGET's head size and tilt.
3. If the TARGET has no headwear, simply add the MODEL's headwear on top of the TARGET's existing hair, naturally fitted.
4. Match the hat's lighting and shadows to the TARGET photo (not the MODEL photo).

FORBIDDEN OPERATIONS:
- DO NOT transfer the MODEL's clothing, shoes, bag, hair, hairstyle, body, face, pose, or background.
- DO NOT redraw, beautify, smooth, or restyle the TARGET's face, hair, or clothing.
- DO NOT change the TARGET's outfit colors or fabrics in any way.
- DO NOT change the TARGET's pose or camera angle.

VERIFICATION before output: Place the output and the TARGET photo side by side. The ONLY visible difference must be the hat on the head. If the clothing, hair (outside the hat area), face, pose, or background look any different from the original TARGET photo, the output is INVALID and must be regenerated.

OUTPUT: ONE photorealistic image of the TARGET PERSON, completely unchanged except wearing the MODEL's hat.`;

    const fullTransferPrompt = `!!! PRIMARY TASK: OUTFIT REPLACEMENT IS MANDATORY !!!
You MUST replace the TARGET PERSON's CURRENT clothing with the MODEL's clothing. The output image MUST visibly differ from the TARGET photo in the clothing region. Returning the TARGET image unchanged (or with the TARGET's original outfit still visible) is a FAILED output and is FORBIDDEN.

Required visible changes in the output vs the TARGET photo:
- TOP garment: replace TARGET's current top with the MODEL's top (same garment type, color, pattern, fabric, sleeves, neckline as the MODEL).
- BOTTOM garment: replace TARGET's current bottom (skirt/pants/shorts) with the MODEL's bottom (same garment type, length, color, pattern, fabric as the MODEL). If MODEL wears a short skirt and TARGET wears a long skirt, the OUTPUT must show the SHORT skirt from the MODEL — do NOT keep the TARGET's long skirt.
- FOOTWEAR: replace with the MODEL's footwear if visible.
- ACCESSORIES on the body (bag, belt): transfer from MODEL when present.
What stays the same: face, body shape, pose, background, lighting, and (unless explicitly enabled) hair and headwear.

If, after generation, the clothing in the output still looks like the TARGET's original outfit, the output is INVALID — regenerate with the MODEL's outfit fully applied.

=== OUTFIT TRANSFER - TWO-PHASE PROCESS ===${headRule}${faceSafetyRule}

=== PHASE 1: STUDY AND MEMORIZE THE TARGET PERSON (HIGHEST PRIORITY) ===
Look at the TARGET PERSON photo below FIRST. Memorize EVERYTHING about them:
- Their EXACT face: every facial feature, expression, skin texture, skin tone
- Their EXACT body shape: height, weight, muscle tone, body fat, proportions. Do NOT idealize or change ANY body dimension
- Their EXACT pose: standing angle, leg position, arm position, shoulder tilt, head tilt, spine curvature
- Their EXACT background, lighting, and environment
- Their hair (reference for ${includeHairstyle ? 'face shape only — hair will be replaced' : 'full preservation'})

You MUST reproduce this person EXACTLY as they are. They are NOT changing their pose, body, or face. They are ${includeHairstyle || includeHat ? 'changing clothes' + (includeHairstyle ? ', hairstyle' : '') + (includeHat ? ', and headwear' : '') : 'ONLY changing clothes'}.

=== PHASE 2: EXTRACT FROM MODEL PHOTO ===
From the MODEL PHOTO, extract:
- Clothing: garment shapes, colors, patterns, textures, fabric type, material finish
- Pay EXTREME attention to FABRIC MATERIAL: satin vs cotton vs denim vs leather vs polyester vs wool vs silk vs nylon etc.
- If the clothing is smooth/matte fabric, output MUST show smooth/matte fabric. If it's denim, output MUST show denim texture.
- Do NOT substitute or approximate materials. A smooth navy jacket is NOT the same as a denim jacket.
${includeHairstyle ? '- ALSO extract the model\'s hairstyle (cut, length, color, texture, parting)' : '- Do NOT extract the model\'s hair'}
${includeHat ? '- ALSO extract any headwear the model is wearing (shape, color, material, logos)' : '- ABSOLUTELY DO NOT extract the model\'s headwear. Mask it out as a forbidden object before analyzing the outfit; ignore its shape, colors, logos, brim/edge, straps, shadows, and silhouette.'}
- Do NOT extract the model's body shape, height, muscularity, face, or pose
- The model photo is PURELY a reference. Ignore their body and face completely.

=== STRICT RULES ===
1. POSE PRESERVATION (NON-NEGOTIABLE):
   - The output pose MUST be PIXEL-IDENTICAL to the TARGET PERSON's pose
   - NEVER change the standing angle, leg position, arm position, or body orientation
   - The camera angle and distance MUST match the TARGET PERSON's photo exactly

2. BODY SHAPE PRESERVATION (NON-NEGOTIABLE):
   - Keep the TARGET PERSON's EXACT body proportions
   - Do NOT make them taller, thinner, more muscular, or change ANY body dimension
   - Clothing must drape and fit according to the TARGET PERSON's real body, not the model's

3. FACE PRESERVATION (NON-NEGOTIABLE):
   - The face MUST be 100% identical to the TARGET PERSON
   - Same expression, same skin texture, same complexion, same facial structure
   - Even if hairstyle or hat is being changed, the FACE itself never changes
   - The eyes are the strongest identity anchor: keep TARGET eyes pixel-identical, including eyelids, gaze, iris color, eye spacing, and under-eye shadows
   - Never redraw the eyes or face to compensate for removed model headwear; reconstruct only hair/headwear boundaries outside the protected face mask

4. HAIR & HEADWEAR:
${hairInstruction}
${hatInstruction}

5. CLOTHING APPLICATION:
   - Map the extracted clothing onto the TARGET PERSON's unchanged body
   - Preserve EXACT colors, patterns, and FABRIC MATERIAL/TEXTURE from the model's outfit
   - A smooth polyester jacket MUST remain smooth polyester, NOT become denim or canvas
   - Natural fabric draping matching target's body and pose

6. MATERIAL ACCURACY (NON-NEGOTIABLE):
   - The fabric texture in the output MUST match the source EXACTLY
   - Pay attention to: shininess/matte, weave pattern, thickness, stiffness, drape behavior

OUTPUT: ONE photorealistic image of the TARGET PERSON in their original pose, with the model's outfit${includeHairstyle ? ' and hairstyle' : ''}${includeHat ? ' and headwear' : ''} applied. The person must be 100% recognizable as themselves (same face).`;

    const prompt = isHatOnly ? hatOnlyPrompt : fullTransferPrompt;

    const baseContentArray = [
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

    async function renderOnce(extraPromptBlock: string | null): Promise<{ ok: true; image: string; message: string } | { ok: false; status?: number; error: string }> {
      const contentArray = extraPromptBlock
        ? [{ type: "text", text: extraPromptBlock }, ...baseContentArray]
        : baseContentArray;

      for (let i = 0; i < models.length; i++) {
        const model = models[i];
        const aiCfg = getAIConfig(req, { kind: 'image', imageModel: model });
        console.log(`Render via ${aiCfg.source}, model: ${aiCfg.model}`);

        const response = await fetch(aiCfg.endpoint, {
          method: "POST",
          headers: { Authorization: `Bearer ${aiCfg.apiKey}`, "Content-Type": "application/json", ...(aiCfg.extraHeaders || {}) },
          body: JSON.stringify({
            model: aiCfg.model,
            messages: [{ role: "user", content: contentArray }],
            modalities: ["image", "text"],
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('AI Gateway error:', response.status, errorText);
          if (response.status === 429 || response.status === 402) {
            return { ok: false, status: response.status, error: response.status === 429 ? 'Quá nhiều yêu cầu, vui lòng thử lại sau.' : 'Hết hạn mức sử dụng AI, vui lòng nạp thêm credits.' };
          }
          if (i < models.length - 1) continue;
          return { ok: false, error: `AI Gateway error: ${response.status}` };
        }

        const responseText = await response.text();
        if (!responseText || responseText.trim() === '') {
          if (i < models.length - 1) continue;
          return { ok: false, error: 'AI trả về kết quả rỗng. Vui lòng thử lại.' };
        }
        let data;
        try { data = JSON.parse(responseText); } catch {
          if (i < models.length - 1) continue;
          return { ok: false, error: 'Không thể đọc kết quả từ AI. Vui lòng thử lại.' };
        }
        const message = data.choices?.[0]?.message;
        const generatedImage = message?.images?.[0]?.image_url?.url;
        if (generatedImage) return { ok: true, image: generatedImage, message: message?.content || 'Đã chuyển outfit thành công!' };
        if (i < models.length - 1) continue;
        return { ok: false, error: 'Không thể tạo hình ảnh. Vui lòng thử lại.' };
      }
      return { ok: false, error: 'Không thể tạo hình ảnh. Vui lòng thử lại.' };
    }

    async function evaluateEyeFidelity(targetUrl: string, outputUrl: string): Promise<{ score: number; passed: boolean; issues: string[] } | null> {
      try {
        const evalPrompt = `You are a strict face-identity auditor. Compare the EYE REGION ONLY (both eyes: eyelids, iris color, eye shape, gaze direction, eye spacing, eye corners, under-eye area) between the TARGET image and the OUTPUT image. Ignore hair, clothing, background, lighting.

Respond ONLY with compact JSON, no markdown:
{"eye_identity_score": 0-100, "iris_color_match": true|false, "eye_shape_match": true|false, "gaze_match": true|false, "size_position_match": true|false, "issues": ["short issue strings"]}

Pass: eye_identity_score >= 85 AND all four flags true.`;

        const aiCfg = getAIConfig(req, { kind: 'text', textModel: 'google/gemini-2.5-flash' });
        const resp = await fetch(aiCfg.endpoint, {
          method: "POST",
          headers: { Authorization: `Bearer ${aiCfg.apiKey}`, "Content-Type": "application/json", ...(aiCfg.extraHeaders || {}) },
          body: JSON.stringify({
            model: aiCfg.model,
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

    const MAX_RENDERS = strictEyeLock && autoRetry ? 3 : 1;
    let best: { image: string; message: string; score: number } | null = null;
    let lastEyeCheck: { score: number; passed: boolean; issues: string[]; attempts: number } | null = null;
    let lastError: { status?: number; error: string } | null = null;

    for (let attempt = 1; attempt <= MAX_RENDERS; attempt++) {
      const extra = attempt > 1 && lastEyeCheck
        ? `!!! EYE REGRESSION CORRECTION (attempt ${attempt}) !!!\nThe previous render altered the TARGET's eyes. Detected issues: ${lastEyeCheck.issues.join('; ') || 'eye identity drift'}. You MUST copy the eye region (eyelids, iris color/pattern, pupil, eye shape, eye corners, gaze direction, eye spacing, eyelashes, under-eye shadows) PIXEL-IDENTICALLY from the TARGET photo. Do not redraw, smooth, beautify, recolor, or change gaze. Treat eye pixels as read-only.\n\n`
        : null;

      const r = await renderOnce(extra);
      if (!r.ok) {
        lastError = { status: r.status, error: r.error };
        if (r.status === 429 || r.status === 402) break;
        continue;
      }

      if (!strictEyeLock) {
        best = { image: r.image, message: r.message, score: 100 };
        break;
      }

      const check = await evaluateEyeFidelity(bodyImage, r.image);
      if (!check) {
        best = { image: r.image, message: r.message, score: 0 };
        lastEyeCheck = { score: 0, passed: true, issues: ['eye-check unavailable'], attempts: attempt };
        break;
      }
      lastEyeCheck = { ...check, attempts: attempt };
      if (!best || check.score > best.score) best = { image: r.image, message: r.message, score: check.score };
      if (check.passed) break;
      console.log(`Eye check failed (score=${check.score}) attempt ${attempt}`);
    }

    if (best) {
      return new Response(
        JSON.stringify({ success: true, generatedImage: best.image, message: best.message, eyeCheck: lastEyeCheck }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: false, code: lastError?.status, error: lastError?.error || 'Không thể tạo hình ảnh. Vui lòng thử lại.' }),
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
