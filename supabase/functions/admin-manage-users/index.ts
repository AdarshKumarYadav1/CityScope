import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface CreateAuthorityBody {
  action?: unknown;
  email?: unknown;
  password?: unknown;
  full_name?: unknown;
  phone?: unknown;
  language?: unknown;
  department_id?: unknown;
  city_id?: unknown;
  can_verify?: unknown;
  can_assign?: unknown;
  can_resolve?: unknown;
  can_reject?: unknown;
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
    return jsonResponse({ ok: false, error: 'Server configuration incomplete' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

  // Strict server-side admin verification (never trust client claims)
  const { data: callerProfile, error: profileErr } = await serviceClient
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (
    profileErr ||
    !callerProfile ||
    callerProfile.role !== 'admin' ||
    callerProfile.is_active !== true
  ) {
    return jsonResponse({ ok: false, error: 'ERR_FORBIDDEN' }, 403);
  }

  let body: CreateAuthorityBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  if (body.action !== 'create_authority') {
    return jsonResponse({ ok: false, error: 'Unsupported action' }, 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null;
  const language = body.language === 'hi' ? 'hi' : 'en';
  const departmentId = typeof body.department_id === 'string' ? body.department_id.trim() : '';
  const cityId = typeof body.city_id === 'string' && body.city_id.trim() ? body.city_id.trim() : null;
  const canVerify = body.can_verify !== false;
  const canAssign = body.can_assign !== false;
  const canResolve = body.can_resolve !== false;
  const canReject = body.can_reject === true;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, error: 'ERR_INVALID_EMAIL' }, 400);
  }
  if (!password || password.length < 8) {
    return jsonResponse({ ok: false, error: 'ERR_PASSWORD_TOO_SHORT' }, 400);
  }
  if (!fullName) {
    return jsonResponse({ ok: false, error: 'ERR_FULL_NAME_REQUIRED' }, 400);
  }
  if (!departmentId) {
    return jsonResponse({ ok: false, error: 'ERR_ASSIGNMENT_REQUIRED' }, 400);
  }

  // Verify active department & optional city exist before creating Auth user
  const { data: dept } = await serviceClient
    .from('departments')
    .select('id, is_active')
    .eq('id', departmentId)
    .maybeSingle();

  if (!dept || dept.is_active === false) {
    return jsonResponse({ ok: false, error: 'ERR_INVALID_DEPARTMENT' }, 400);
  }

  if (cityId) {
    const { data: city } = await serviceClient
      .from('cities')
      .select('id, is_active')
      .eq('id', cityId)
      .maybeSingle();

    if (!city || city.is_active === false) {
      return jsonResponse({ ok: false, error: 'ERR_INVALID_CITY' }, 400);
    }
  }

  try {
    const { data: createdAuth, error: createErr } = await serviceClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        language,
      },
    });

    if (createErr || !createdAuth?.user) {
      return jsonResponse(
        { ok: false, error: createErr?.message || 'Unable to create authority user' },
        400
      );
    }

    const newUserId = createdAuth.user.id;

    // Promote profile created by handle_new_user() to 'authority' and set phone
    const { error: updProfileErr } = await serviceClient
      .from('profiles')
      .update({
        role: 'authority',
        full_name: fullName,
        phone,
        language,
        is_active: true,
      })
      .eq('id', newUserId);

    if (updProfileErr) {
      await serviceClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ ok: false, error: 'Failed to assign authority profile' }, 500);
    }

    const { data: assignmentRow, error: assignErr } = await serviceClient
      .from('authority_assignments')
      .insert({
        user_id: newUserId,
        department_id: departmentId,
        city_id: cityId,
        can_verify: canVerify,
        can_assign: canAssign,
        can_resolve: canResolve,
        can_reject: canReject,
        is_active: true,
        created_by: callerProfile.id,
      })
      .select('id')
      .single();

    if (assignErr) {
      await serviceClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ ok: false, error: 'Failed to create authority assignment' }, 500);
    }

    await serviceClient.from('audit_logs').insert({
      actor_id: callerProfile.id,
      actor_role: 'admin',
      action: 'edge_create_authority_account',
      target_type: 'profile',
      target_id: newUserId,
      details: {
        department_id: departmentId,
        city_id: cityId,
        assignment_id: assignmentRow?.id ?? null,
      },
    });

    return jsonResponse({
      ok: true,
      user_id: newUserId,
      assignment_id: assignmentRow?.id ?? null,
    });
  } catch (err) {
    console.error(
      'admin-manage-users failed:',
      err instanceof Error ? err.name : 'UnknownError'
    );
    return jsonResponse({ ok: false, error: 'Internal server error' }, 500);
  }
});
