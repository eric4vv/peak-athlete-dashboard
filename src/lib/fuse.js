/* ───────────────────────────────────────────────────────────
   Peak Athlete · Performance Lab
   Fuse — the interpretation read-outs (v04.06, soft launch)

   The browser never talks to the Fuse engine and holds no engine
   key. It calls the `fuse-readout` edge function with the user's
   own login; that function works out who is asking from the
   user's own records and returns only the read-out written for
   that asker.

   Soft launch: only accounts with a row in `fuse_access` see
   anything. RLS on that table lets a user read their own row and
   nothing else. For everyone else no call is made.

   Public surface (window.PA_FUSE):
     checkAccess()            → Promise<boolean>
     deck(asTeamCode?)        → Promise<{ ok, readout, names } | { ok: false, status }>
     adminTeams()             → Promise<[{ code, name }]>   empty unless super admin
     athlete(opts?)           → Promise<{ ok, readout } | { ok: false, status }>
     athleteCode(uuid)        → Promise<string | null>
     isAdmin()                → Promise<boolean>
     rate(kind, rating, code?)→ Promise<boolean>     rating: 'useful' | 'not_right'

   Logging: error types only. No codes, names, emails or tokens.
   ─────────────────────────────────────────────────────────── */

(function () {
  const SUPABASE_URL = 'https://wbqgshvbopfukwyqsndq.supabase.co';

  function sb() { return window.supabaseClient; }

  async function session() {
    try {
      const s = await sb().auth.getSession();
      return s?.data?.session || null;
    } catch (_) { return null; }
  }

  // One access check per login, remembered for the page's lifetime.
  let _access = { user: null, allowed: false };

  async function checkAccess() {
    const s = await session();
    const userId = s?.user?.id;
    if (!userId) return false;
    if (_access.user === userId) return _access.allowed;
    let allowed = false;
    try {
      const { data, error } = await sb()
        .from('fuse_access')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) {
        try { console.warn('[PA_FUSE] access check error'); } catch (_) {}
      }
      allowed = !error && !!data;
    } catch (_) { allowed = false; }
    _access = { user: userId, allowed };
    return allowed;
  }

  function demoOn() { return !!(window.PA_DEMO && window.PA_DEMO.isOn && window.PA_DEMO.isOn()); }

  async function call(body) {
    const s = await session();
    const token = s?.access_token;
    if (!token) return { ok: false, status: 401 };
    try {
      const res = await fetch(SUPABASE_URL + '/functions/v1/fuse-readout', {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': 'Bearer ' + token,
        },
        // "Preview with the demo team": the server answers as the demo team's coach (v04.10). An admin
        // preview ("as") says who it is for itself and is left alone.
        body: JSON.stringify(demoOn() && !body.as ? { ...body, demo: true } : body),
      });
      let data = null;
      try { data = await res.json(); } catch (_) {}
      // A refusal carries why (plan / used_up / off) and the week's use, so the page can say so.
      if (!res.ok || !data?.ok) return { ok: false, status: res.status, reason: data?.reason || null, usage: data?.usage || null };
      return data;
    } catch (_) {
      return { ok: false, status: 0 };
    }
  }

  // The home-page overview of the signed-in coach's own team.
  // `asTeamCode` (admins only): preview the overview a coach of that team would get. The server
  // checks the admin list itself and refuses anyone else; a preview never returns athlete names.
  function deck(asTeamCode) {
    return call(asTeamCode
      ? { kind: 'deck', as: { role: 'coach', team_code: String(asTeamCode) } }
      : { kind: 'deck' });
  }

  // Teams an admin may preview. Empty for everyone else: v_all_teams returns rows to super admins only.
  // Remembered per login, so a list loaded for an admin never carries over to the next person
  // who signs in on the same page.
  let _teams = { user: null, list: [] };
  async function adminTeams() {
    const s = await session();
    const userId = s?.user?.id;
    if (!userId) return [];
    if (_teams.user === userId) return _teams.list;
    let list = [];
    try {
      const adm = window.PA_ADMIN ? await window.PA_ADMIN.checkAdmin() : null;
      if (adm && adm.isSuperAdmin) {
        const { data } = await window.PA_ADMIN.loadAllTeams();
        list = (data || []).filter(x => x.team_code)
          .map(x => ({ code: x.team_code, name: x.team_name || x.team_code }));
      }
    } catch (_) { list = []; }
    _teams = { user: userId, list };
    return list;
  }

  // The read-out of one athlete. Who is asking decides the wording, and the server decides who is asking:
  //   athlete()                        the signed-in athlete's own read-out ("your")
  //   athlete({ code })                a coach looking at an athlete of their own team ("his / her")
  //   athlete({ code, preview: true }) admins only: exactly what that athlete would see
  // A successful answer is remembered for a few minutes per login, so the Deck card, the line on the
  // Starts page and the session pop-up share one call. Kept in memory only; gone on reload or sign-out.
  const ATHLETE_TTL_MS = 5 * 60 * 1000;
  let _athlete = { user: null, at: {} };
  async function athlete(opts) {
    const code = opts && opts.code ? String(opts.code) : null;
    const body = code && opts.preview ? { kind: 'athlete', as: { role: 'athlete', athlete_code: code } }
      : code ? { kind: 'athlete', athlete_code: code } : { kind: 'athlete' };
    const s = await session();
    const userId = s?.user?.id || null;
    if (_athlete.user !== userId) _athlete = { user: userId, at: {} };
    const key = (demoOn() ? 'demo:' : '') + (code || 'own') + (code && opts.preview ? ':preview' : '');
    const hit = _athlete.at[key];
    if (hit && Date.now() - hit.when < ATHLETE_TTL_MS) return hit.data;
    const data = await call(body);
    if (data?.ok && _athlete.user === userId) _athlete.at[key] = { when: Date.now(), data };
    return data;
  }

  // The code of an athlete the viewer is looking at (coach "view as athlete", admin view). Read through
  // RLS with the viewer's own login: a coach gets rows of their own team only.
  async function athleteCode(athleteUuid) {
    if (!athleteUuid) return null;
    try {
      const { data, error } = await sb().from('athletes').select('athlete_code')
        .eq('athlete_uuid', athleteUuid).maybeSingle();
      return error ? null : (data?.athlete_code || null);
    } catch (_) { return null; }
  }

  async function isAdmin() {
    try {
      const adm = window.PA_ADMIN ? await window.PA_ADMIN.checkAdmin() : null;
      return !!(adm && adm.isSuperAdmin);
    } catch (_) { return false; }
  }

  // `athleteCodeForCoach`: set when a coach rates an athlete's read-out; left out for one's own.
  async function rate(kind, rating, athleteCodeForCoach) {
    if (rating !== 'useful' && rating !== 'not_right') return false;
    const body = { action: 'rate', kind, rating };
    if (athleteCodeForCoach) body.athlete_code = String(athleteCodeForCoach);
    const r = await call(body);
    return !!r?.ok;
  }

  // ── The chat (v04.09) ───────────────────────────────────────
  // `who` says whose page is open, the same way athlete() does: nothing for one's own, { code } for a
  // coach on an athlete of their team, { code, preview: true } for an admin. The server checks all of it.
  function whoBody(who) {
    const code = who && who.code ? String(who.code) : null;
    if (!code) return {};
    return who.preview ? { as: { role: 'athlete', athlete_code: code } } : { athlete_code: code };
  }

  // This user's week: { plan, usage: { resets, typed: { available, used_pct, left }, prepared: { opened, allowance, left } } }
  function usage(who) { return call({ action: 'usage', ...(who && who.preview ? whoBody(who) : {}) }); }

  // One prepared answer (a free plan has a few a week; opening one again costs nothing).
  async function open(stroke, id, who) {
    const r = await call({ action: 'open', stroke: String(stroke), id: String(id), ...whoBody(who) });
    if (r?.ok) _athlete = { user: _athlete.user, at: {} };       // the read-out now holds this answer: fetch it fresh next time
    return r;
  }

  // A typed question. `earlier`: the last few questions of this conversation, never the answers.
  function ask(question, earlier, who) {
    return call({ action: 'ask', question: String(question || '').slice(0, 400),
                  earlier: (earlier || []).slice(-4), ...whoBody(who) });
  }

  window.PA_FUSE = { checkAccess, deck, rate, adminTeams, athlete, athleteCode, isAdmin, usage, open, ask };

  try { console.log('[PA_FUSE] loaded (v04.09)'); } catch (_) {}
})();
