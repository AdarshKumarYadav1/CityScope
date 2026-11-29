import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GeocodeSettings {
  min_interval_ms?: number;
  cache_decimals?: number;
  max_wait_ms?: number;
  cache_ttl_hours?: number;
  locality_fields?: string[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function extractLocality(
  address: Record<string, unknown>,
  fields: string[]
): string | null {
  for (const field of fields) {
    const val = address[field];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function buildLocationName(
  name: unknown,
  address: Record<string, unknown>,
  locality: string | null
): string | null {
  const primaryCandidates = [
    name,
    address.road,
    address.amenity,
    address.building,
    address.residential,
  ];
  const primary = primaryCandidates.find(
    (v) => typeof v === 'string' && v.trim().length > 0
  ) as string | undefined;

  const cityCandidates = [address.city, address.town, address.village];
  const city = cityCandidates.find(
    (v) => typeof v === 'string' && v.trim().length > 0
  ) as string | undefined;

  const parts: string[] = [];
  for (const raw of [primary, locality, city]) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (!parts.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      parts.push(trimmed);
    }
    if (parts.length >= 3) break;
  }

  return parts.length > 0 ? parts.join(', ') : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse({ ok: false, cached: false, location_name: null, locality: null }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData?.user || userData.user.is_anonymous === true) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let body: { latitude?: unknown; longitude?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const latitude = typeof body.latitude === 'number' ? body.latitude : Number.NaN;
  const longitude = typeof body.longitude === 'number' ? body.longitude : Number.NaN;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return jsonResponse({ error: 'Invalid coordinates' }, 400);
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

  const { data: callerProfile } = await serviceClient
    .from('profiles')
    .select('is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (!callerProfile || callerProfile.is_active === false) {
    return jsonResponse({ error: 'ERR_ACCOUNT_DISABLED' }, 403);
  }

  try {
    // 1. Load geocode settings (fail loudly if missing; no silent defaults)
    const { data: settingsRow, error: settingsErr } = await serviceClient
      .from('settings')
      .select('value')
      .eq('key', 'geocode')
      .maybeSingle();

    const geocodeCfg = (settingsRow?.value ?? null) as GeocodeSettings | null;
    if (
      settingsErr ||
      !geocodeCfg ||
      !Array.isArray(geocodeCfg.locality_fields) ||
      geocodeCfg.locality_fields.length === 0 ||
      typeof geocodeCfg.cache_ttl_hours !== 'number' ||
      typeof geocodeCfg.max_wait_ms !== 'number'
    ) {
      console.error('reverse-geocode configuration missing');
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    const localityFields = geocodeCfg.locality_fields;
    const ttlMs = geocodeCfg.cache_ttl_hours * 3600 * 1000;
    const cutoffIso = new Date(Date.now() - ttlMs).toISOString();

    // 2. Compute shared cache key in Postgres so Edge Function and submit_new_issue agree
    const { data: cacheKey, error: keyError } = await serviceClient.rpc('geocode_cache_key', {
      p_latitude: latitude,
      p_longitude: longitude,
    });

    if (keyError || typeof cacheKey !== 'string') {
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    // 3. Cache-first lookup (enforce 48h free-tier TTL)
    const { data: cachedRow } = await serviceClient
      .from('geocode_cache')
      .select('response, created_at')
      .eq('key', cacheKey)
      .maybeSingle();

    if (cachedRow?.response && cachedRow.created_at) {
      const ageMs = Date.now() - Date.parse(cachedRow.created_at);
      if (Number.isFinite(ageMs) && ageMs <= ttlMs) {
        const resp = cachedRow.response as Record<string, unknown>;
        return jsonResponse({
          ok: true,
          cached: true,
          location_name: typeof resp.location_name === 'string' ? resp.location_name : null,
          locality: typeof resp.locality === 'string' ? resp.locality : null,
        });
      }
    }

    // Opportunistically purge expired cache rows
    await serviceClient.from('geocode_cache').delete().lt('created_at', cutoffIso);

    // 4. Require configured LocationIQ API key before reserving a rate-limit slot
    const apiKey = Deno.env.get('LOCATIONIQ_API_KEY')?.trim();
    if (!apiKey) {
      console.error('reverse-geocode missing api key');
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    // 5. Reserve atomic slot across concurrent instances (respects max_wait_ms)
    const { data: slotRows, error: slotError } = await serviceClient.rpc('reserve_geocode_slot');
    const slot = Array.isArray(slotRows) ? slotRows[0] : slotRows;

    if (slotError || !slot || !slot.slot_at) {
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    const waitMs = typeof slot.wait_ms === 'number' ? slot.wait_ms : 0;
    if (waitMs > geocodeCfg.max_wait_ms) {
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs + 5));
    }

    // 6. Call LocationIQ reverse API in English (never log URL or error.message containing key)
    const upstreamCalledAt = new Date().toISOString();
    const url = `https://us1.locationiq.com/v1/reverse?key=${encodeURIComponent(
      apiKey
    )}&lat=${encodeURIComponent(String(latitude))}&lon=${encodeURIComponent(
      String(longitude)
    )}&format=json&addressdetails=1&accept-language=en`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'Accept-Language': 'en',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!upstreamRes.ok) {
      console.warn('reverse-geocode upstream HTTP error:', upstreamRes.status);
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    const payload = (await upstreamRes.json()) as Record<string, unknown>;
    if (payload.error || !payload.address || typeof payload.address !== 'object') {
      console.warn('reverse-geocode invalid payload:', Boolean(payload.error));
      return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
    }

    const address = payload.address as Record<string, unknown>;
    const locality = extractLocality(address, localityFields);
    const locationName = buildLocationName(payload.name, address, locality);

    // 7. Cache successful geocode result and refresh created_at for 48h TTL
    await serviceClient.from('geocode_cache').upsert({
      key: cacheKey,
      created_at: new Date().toISOString(),
      response: {
        address,
        location_name: locationName,
        locality,
        upstream_called_at: upstreamCalledAt,
      },
    });

    return jsonResponse({
      ok: true,
      cached: false,
      location_name: locationName,
      locality,
    });
  } catch (err) {
    // Log only error name — never err.message which may contain the request URL & API key
    console.error('reverse-geocode failed:', err instanceof Error ? err.name : 'UnknownError');
    return jsonResponse({ ok: false, cached: false, location_name: null, locality: null });
  }
});
