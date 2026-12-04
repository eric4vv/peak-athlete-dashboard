/* ───────────────────────────────────────────────────────────
   Peak Athlete · Performance Lab
   Fuse — Deck overview for coaches (v04.06, soft launch); athlete card v04.07; session pop-up v04.08

   One card on the coach's home page: the team's starts, one
   group at a time (gender + stroke buttons), a short answer per
   core question. The sentences are written ahead of time by the
   Fuse engine and fetched through PA_FUSE (src/lib/fuse.js); this
   file only lays them out. Nothing here computes or rewords.

   Shown only to accounts on the soft-launch list. For everyone
   else, and in the demo-team preview, it renders nothing and
   makes no read-out call.

   Athlete codes in the engine's lines are swapped for the names
   of the coach's own athletes (the names come from the coach's
   own roster, never from the engine).
   ─────────────────────────────────────────────────────────── */

const { useState: useFuseState, useEffect: useFuseEffect } = React;

const FUSE_GENDERS = ['male', 'female'];
const FUSE_STROKES = ['freestyle', 'backstroke', 'breaststroke', 'butterfly'];
// The engine's question that is set apart from the rest (never mixed in with what was measured).
const FUSE_TEST_QUESTION = 'What is worth testing?';
const FUSE_GAP_QUESTION = 'Where is the gap inside the team?';
const FUSE_CODE_LINE = /^([A-Z][A-Z0-9_]*\d[A-Z0-9_]*): ([\s\S]+)$/;

const fusePill = (active) => ({
  font: '600 11px var(--font-mono)',
  letterSpacing: '0.04em',
  padding: '6px 12px', borderRadius: 999, cursor: 'pointer',
  background: active ? 'var(--signal-eff)' : 'transparent',
  color: active ? 'var(--ink)' : 'var(--tx-md)',
  border: '1px solid ' + (active ? 'var(--signal-eff)' : 'var(--line-soft)'),
});

// One line of an answer. "A0023: 0.21 s behind ..." becomes a name and the rest.
const FuseLine = ({ text, names }) => {
  const m = FUSE_CODE_LINE.exec(text || '');
  if (!m) {
    return (
      <div style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.5 }}>
        {text}
      </div>
    );
  }
  const rest = m[2];
  return (
    <div style={{ font: '500 13px var(--font-ui)', lineHeight: 1.5, color: 'var(--tx-md)' }}>
      <span style={{ color: 'var(--tx-hi)', fontWeight: 700 }}>{names[m[1]] || m[1]}</span>
      <span style={{ color: 'var(--tx-lo)' }}>{' · '}</span>
      {rest.charAt(0).toUpperCase() + rest.slice(1)}
    </div>
  );
};

// The start strip: one bar from the block to 15 m. On the team card each segment shows the
// seconds between the team's fastest and slowest athletes there. Amber = the slower athletes
// lose time, lime = they are quicker, gray = level. The biggest gap is full strength and the
// rest are lighter, so the strip points at one place. Segments are NOT drawn to scale: each
// keeps a readable minimum width (the time in the air is a sliver of a start).
const FUSE_STRIP_FLEX = { 'Block': 1.1, 'Air': 0.8, 'To 5 m': 1.1, '5 to 10 m': 1.5, '10 to 15 m': 1.5, 'Water': 3.6 };

// The bar itself, shared by the team card and the athlete card. `value(s)` is the signed seconds
// shown under a segment (null = show nothing but the label); `top` is the segment at full strength.
const FuseBar = ({ segs, top, value, t, hideLabels }) => {
  const color = (s) => s.direction === 'lost' ? 'var(--amber-eff)'
    : s.direction === 'gained' ? 'var(--lime-eff)' : 'var(--line)';
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {segs.map(s => {
        const v = value(s);
        const flat = !s.direction || s.direction === 'level';
        return (
          <div key={s.label} style={{ flex: (FUSE_STRIP_FLEX[s.label] || 1) + ' 1 0', minWidth: 0 }}>
            <div style={{
              height: 18, borderRadius: 4, background: color(s),
              opacity: flat || s === top ? 1 : 0.4,
            }}/>
            {!hideLabels && (
              <div style={{
                marginTop: 6, textAlign: 'center', font: '500 10px var(--font-ui)',
                color: 'var(--tx-lo)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>{t('fuse.strip.seg.' + s.label)}</div>
            )}
            <div className="mono" style={{
              marginTop: hideLabels ? 5 : 2, textAlign: 'center', font: (s === top ? '700' : '500') + ' 11px var(--font-mono)',
              color: flat ? 'var(--tx-md)' : s.direction === 'gained' ? 'var(--lime-eff)'
                : s === top ? 'var(--amber-eff)' : 'var(--tx-md)',
            }}>
              {v === null ? (typeof s.seconds === 'number' ? s.seconds.toFixed(2) : '\u00a0') : s.direction === 'level' ? t('fuse.strip.level')
                : (v > 0 ? '+' : '\u2212') + Math.abs(v).toFixed(2)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const FuseStrip = ({ strip, t }) => {
  const segs = strip.segments || [];
  const lost = segs.filter(s => s.direction === 'lost');
  const top = lost.length ? lost.reduce((a, b) => (b.gap_s > a.gap_s ? b : a)) : null;
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <span className="mono" style={{ font: '700 28px var(--font-mono)', color: 'var(--tx-hi)', letterSpacing: '-0.02em' }}>
          {strip.total_s.toFixed(2)}
          <span style={{ fontSize: 13, color: 'var(--tx-lo)', marginLeft: 4 }}>s</span>
        </span>
        <span style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.4 }}>
          {t('fuse.strip.between', { who: strip.compares })}
        </span>
      </div>
      <FuseBar segs={segs} top={top} value={(s) => s.gap_s} t={t}/>
      <div style={{ marginTop: 10, color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.5 }}>
        {top ? t('fuse.strip.biggest', { where: t('fuse.strip.where.' + top.label) }) : null}
        {segs.some(s => s.direction === 'gained') ? ' ' + t('fuse.strip.gainedNote') : ''}
      </div>
    </div>
  );
};

const FuseDeckOverview = () => {
  const t = (window.useT || (() => (k) => k))();
  const demo = (window.PA_DEMO && window.PA_DEMO.useDemo)
    ? window.PA_DEMO.useDemo() : { on: false };
  const [state, setState] = useFuseState({ status: 'checking', deck: null, names: {} });
  const [gender, setGender] = useFuseState(null);
  const [stroke, setStroke] = useFuseState(null);
  const [rated, setRated] = useFuseState(null); // null | 'sending' | 'done' | 'failed'
  // Admin preview: '' = the signed-in coach's own team, otherwise the team code being previewed.
  const [teams, setTeams] = useFuseState([]);
  const [preview, setPreview] = useFuseState('');

  useFuseEffect(() => {
    let alive = true;
    if (!window.PA_FUSE) { setState({ status: 'hidden', deck: null, names: {} }); return; }
    (async () => {
      const allowed = await window.PA_FUSE.checkAccess();
      if (!alive) return;
      if (!allowed) { setState({ status: 'hidden', deck: null, names: {} }); return; }
      setState({ status: 'loading', deck: null, names: {} });
      const [r, adminTeams] = await Promise.all([window.PA_FUSE.deck(preview || undefined), window.PA_FUSE.adminTeams()]);
      if (!alive) return;
      setTeams(adminTeams);
      const groups = r?.ok ? (r.readout?.groups || []) : [];
      if (!groups.length) {
        // 404 = nothing written for this team yet. Anything else: stay out of the way,
        // unless an admin needs the card to stay so another team can be picked.
        const keep = r?.status === 404 || r?.ok || adminTeams.length > 0;
        setState({ status: keep ? 'empty' : 'hidden', deck: null, names: {} });
        return;
      }
      setState({ status: 'ready', deck: r.readout, names: r.names || {}, demo: !!r.demo });
      const first = groups.slice().sort((a, b) => (b.athletes || 0) - (a.athletes || 0))[0];
      setGender(first.sex);
      setStroke(first.stroke);
    })();
    return () => { alive = false; };
  }, [demo.on, preview]);

  // Admins only (the list is empty for everyone else): pick a team to preview.
  const picker = teams.length > 0 ? (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, font: '500 11px var(--font-ui)', color: 'var(--tx-lo)' }}>
      {t('fuse.preview.label')}
      <select value={preview} onChange={(e) => { setRated(null); setPreview(e.target.value); }}
        style={{
          font: '600 11px var(--font-ui)', padding: '4px 6px', borderRadius: 6, maxWidth: 180,
          background: 'var(--bg-3)', color: 'var(--tx-hi)', border: '1px solid var(--line-soft)',
        }}>
        <option value="">{t('fuse.preview.own')}</option>
        {teams.map(x => <option key={x.code} value={x.code}>{x.name}</option>)}
      </select>
    </label>
  ) : null;

  if (state.status === 'checking' || state.status === 'hidden') return null;

  const header = (right) => (
    <div style={{
      display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
      gap: 8, flexWrap: 'wrap', marginBottom: 14,
    }}>
      <span className="eyebrow">{t('fuse.deck.eyebrow')}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {picker}
        {right}
      </div>
    </div>
  );

  if (state.status === 'loading' || state.status === 'empty') {
    return (
      <div className="card" style={{ padding: 20 }}>
        {header(null)}
        <div style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)', padding: '6px 0' }}>
          {state.status === 'loading' ? t('common.loading') : t('fuse.deck.empty')}
        </div>
      </div>
    );
  }

  const groups = state.deck.groups || [];
  const genders = FUSE_GENDERS.filter(g => groups.some(x => x.sex === g));
  const strokes = FUSE_STROKES.filter(s => groups.some(x => x.sex === gender && x.stroke === s));
  const group = groups.find(x => x.sex === gender && x.stroke === stroke)
    || groups.find(x => x.sex === gender) || groups[0];
  const answers = group.answers || [];
  const strip = group.strip && group.strip.segments && typeof group.strip.total_s === 'number' ? group.strip : null;
  // The strip is the picture of the gap inside the team, so that sentence is not repeated under it.
  const measured = answers.filter(a => a.question !== FUSE_TEST_QUESTION
    && !(strip && a.question === FUSE_GAP_QUESTION));
  const test = answers.find(a => a.question === FUSE_TEST_QUESTION);

  const pickGender = (g) => {
    setGender(g);
    // Keep the stroke if this gender has it; otherwise the group with most athletes.
    if (!groups.some(x => x.sex === g && x.stroke === stroke)) {
      const best = groups.filter(x => x.sex === g)
        .sort((a, b) => (b.athletes || 0) - (a.athletes || 0))[0];
      if (best) setStroke(best.stroke);
    }
  };

  const send = async (rating) => {
    setRated('sending');
    const ok = await window.PA_FUSE.rate('deck', rating);
    setRated(ok ? 'done' : 'failed');
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      {header(state.deck.last_session ? (
        <span className="mono" style={{ font: '500 10px var(--font-mono)', color: 'var(--tx-lo)', letterSpacing: '0.04em' }}>
          {t('fuse.deck.lastSession', { date: state.deck.last_session })}
        </span>
      ) : null)}

      {/* Gender, then stroke. One group at a time. */}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
        {genders.length > 1 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {genders.map(g => (
              <button key={g} type="button" onClick={() => pickGender(g)} style={fusePill(g === group.sex)}>
                {t('fuse.gender.' + g)}
              </button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {strokes.map(s => (
            <button key={s} type="button" onClick={() => setStroke(s)} style={fusePill(s === group.stroke)}>
              {t('fuse.stroke.' + s)}
            </button>
          ))}
        </div>
      </div>

      <div className="display" style={{
        fontSize: 18, color: 'var(--tx-hi)', letterSpacing: '-0.015em', lineHeight: 1.25, marginBottom: 16,
      }}>
        {t('fuse.deck.title', { group: group.title })}
        <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)', marginLeft: 10, letterSpacing: 0 }}>
          {group.athletes === 1 ? t('fuse.deck.athleteOne') : t('fuse.deck.athleteMany', { n: group.athletes })}
        </span>
      </div>

      {strip && <FuseStrip strip={strip} t={t}/>}

      {/* What was measured: one short answer per question. */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px 28px',
      }}>
        {measured.map(a => (
          <div key={a.question}>
            <div className="eyebrow" style={{ fontSize: 10, color: 'var(--tx-lo)', marginBottom: 6 }}>
              {a.question}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(a.lines || []).map((line, i) => <FuseLine key={i} text={line} names={state.names}/>)}
            </div>
          </div>
        ))}
      </div>

      {/* Worth testing: set apart, never mixed in with what was measured. */}
      {test && (test.lines || []).length > 0 && (
        <div style={{
          marginTop: 18, padding: '12px 14px', borderRadius: 10,
          background: 'var(--bg-3)', borderLeft: '3px solid var(--signal-eff)',
        }}>
          <div className="eyebrow" style={{ fontSize: 10, color: 'var(--signal-eff)', marginBottom: 6 }}>
            {t('fuse.deck.worthTesting')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {test.lines.map((line, i) => <FuseLine key={i} text={line} names={state.names}/>)}
          </div>
        </div>
      )}

      {/* Useful / not right. One tap, no form. Not in an admin preview: a rating belongs to the real reader. */}
      {(preview || state.demo) ? (
        <div style={{
          marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--line-soft)',
          color: 'var(--tx-lo)', font: '500 12px var(--font-ui)',
        }}>{t(state.demo && !preview ? 'fuse.demo.note' : 'fuse.preview.note')}</div>
      ) : (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
        marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--line-soft)',
      }}>
        {rated === 'done' ? (
          <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)' }}>{t('fuse.rate.thanks')}</span>
        ) : (
          <>
            <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)', marginRight: 4 }}>
              {rated === 'failed' ? t('fuse.rate.failed') : t('fuse.rate.ask')}
            </span>
            <button type="button" disabled={rated === 'sending'} onClick={() => send('useful')} style={fusePill(false)}>
              {t('fuse.rate.useful')}
            </button>
            <button type="button" disabled={rated === 'sending'} onClick={() => send('not_right')} style={fusePill(false)}>
              {t('fuse.rate.notRight')}
            </button>
          </>
        )}
      </div>
      )}
    </div>
  );
};

window.FuseDeckOverview = FuseDeckOverview;

/* ───────────────────────────────────────────────────────────
   Fuse — the athlete's start (v04.07, soft launch)

   A summary card under the top card of the athlete Deck: one number (the change against the
   last session), the start strip, one sentence, and what is worth testing. The rest opens in
   place. It covers starts today; the card is built around one module so turns and races can
   be added beside it when the engine learns them.

   viewingUuid: set when someone else's page is open (coach "view as athlete", admin view).
     the athlete themselves   their own read-out, worded as "your"
     a coach                  the coach's version for that athlete ("his / her")
     an admin                 exactly what the athlete would see; no rating
   ─────────────────────────────────────────────────────────── */
const FUSE_TONE = { quicker: 'var(--lime-eff)', slower: 'var(--amber-eff)', level: 'var(--tx-md)' };

const FuseMore = ({ label, children }) => {
  const [open, setOpen] = useFuseState(false);
  return (
    <div style={{ borderTop: '1px solid var(--line-soft)' }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{
        width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 0', background: 'transparent', border: 'none', cursor: 'pointer',
        color: 'var(--tx-md)', font: '600 13px var(--font-ui)', textAlign: 'left',
      }}>
        <span>{label}</span>
        <span className="mono" style={{ color: 'var(--tx-lo)', fontSize: 14 }}>{open ? '\u2212' : '+'}</span>
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 14 }}>{children}</div>
      )}
    </div>
  );
};

const FuseText = ({ children }) => (
  <div style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.55 }}>{children}</div>
);

// One thing Fuse found, shown to a free plan as a fact that it exists, never as the finding.
const FuseLockedRow = ({ text, t }) => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: '11px 0', borderTop: '1px solid var(--line-soft)',
  }}>
    <span style={{ color: 'var(--tx-hi)', font: '600 13px var(--font-ui)', lineHeight: 1.4 }}>{text}</span>
    <span className="mono" style={{
      flex: '0 0 auto', padding: '3px 8px', borderRadius: 6, font: '700 10px var(--font-mono)', letterSpacing: '0.06em',
      color: 'var(--signal-eff)', border: '1px solid color-mix(in oklab, var(--signal-eff) 45%, transparent)',
    }}>{t('fuse.locked.tag')}</span>
  </div>
);

const FuseAthleteCard = ({ viewingUuid }) => {
  const t = (window.useT || (() => (k) => k))();
  const demo = (window.PA_DEMO && window.PA_DEMO.useDemo)
    ? window.PA_DEMO.useDemo() : { on: false };
  const [state, setState] = useFuseState({ status: 'checking', starts: [], mode: 'own', code: null });
  const [stroke, setStroke] = useFuseState(null);
  const [rated, setRated] = useFuseState(null);
  const [sessionOpen, setSessionOpen] = useFuseState(false);

  useFuseEffect(() => {
    let alive = true;
    const hide = () => setState({ status: 'hidden', starts: [], mode: 'own', code: null });
    if (!window.PA_FUSE) { hide(); return; }
    setRated(null);
    (async () => {
      const allowed = await window.PA_FUSE.checkAccess();
      if (!alive) return;
      if (!allowed) { hide(); return; }
      let mode = 'own', code = null;
      if (viewingUuid) {
        code = await window.PA_FUSE.athleteCode(viewingUuid);
        if (!alive) return;
        if (!code) { hide(); return; }
        mode = (await window.PA_FUSE.isAdmin()) ? 'preview' : 'coach';
        if (!alive) return;
      }
      const r = await window.PA_FUSE.athlete(mode === 'own' ? undefined : { code, preview: mode === 'preview' });
      if (!alive) return;
      const starts = (r?.ok ? (r.readout?.starts || []).filter(s => s && s.progress) : [])
        .sort((a, b) => FUSE_STROKES.indexOf(a.stroke) - FUSE_STROKES.indexOf(b.stroke));   // same order as the coach card
      if (!starts.length) { hide(); return; }      // no starts measured yet: the card stays out of the way
      setState({ status: 'ready', starts, mode, code, demo: !!r.demo });
      setStroke(starts[0].stroke);
    })();
    return () => { alive = false; };
  }, [demo.on, viewingUuid]);

  if (state.status !== 'ready') return null;

  const start = state.starts.find(s => s.stroke === stroke) || state.starts[0];
  const p = start.progress;
  const segs = p.strip || [];
  const first = p.direction === 'first';

  // A free plan (v04.09): what happened, and that Fuse found more. The findings themselves never
  // reach the browser; the server sends this reduced read-out.
  if (start.locked) {
    const found = start.found || {};
    const say = (name) => { try { window.dispatchEvent(new CustomEvent(name)); } catch (_) {} };
    return (
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <span className="eyebrow">{t('fuse.athlete.eyebrow')}</span>
          <span className="mono" style={{ font: '500 10px var(--font-mono)', color: 'var(--tx-lo)', letterSpacing: '0.04em' }}>
            {first ? t('fuse.athlete.firstSession', { date: p.date }) : t('fuse.athlete.vsLast', { date: p.date })}
          </span>
        </div>
        {state.starts.length > 1 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 16 }}>
            {state.starts.map(s => (
              <button key={s.stroke} type="button" onClick={() => setStroke(s.stroke)} style={fusePill(s.stroke === start.stroke)}>
                {t('fuse.stroke.' + s.stroke)}
              </button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <span className="mono" style={{
            font: '700 34px var(--font-mono)', letterSpacing: '-0.02em',
            color: first ? 'var(--tx-hi)' : FUSE_TONE[p.direction],
          }}>
            {first ? p.best_s.toFixed(2)
              : p.direction === 'level' ? t('fuse.athlete.level')
              : (p.change_s > 0 ? '+' : '\u2212') + Math.abs(p.change_s).toFixed(2)}
            {(first || p.direction !== 'level') && (
              <span style={{ fontSize: 14, color: 'var(--tx-lo)', marginLeft: 4 }}>s</span>
            )}
          </span>
          <span style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.4 }}>
            {first ? t('fuse.athlete.to15', { stroke: start.stroke })
              : t('fuse.athlete.timeNow', { time: p.best_s.toFixed(2), stroke: start.stroke })}
          </span>
        </div>
        {segs.length > 0 && <FuseBar segs={segs} top={null} t={t} value={() => null}/>}
        <div style={{ marginTop: 14, color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.5 }}>
          {t(first ? 'fuse.locked.introFirst' : 'fuse.locked.intro')}
        </div>
        <div style={{ marginTop: 10 }}>
          {found.faster && <FuseLockedRow t={t} text={t('fuse.locked.faster')}/>}
          {found.worth_testing > 0 && <FuseLockedRow t={t}
            text={t(found.worth_testing === 1 ? 'fuse.locked.testOne' : 'fuse.locked.testMany', { n: found.worth_testing })}/>}
          {found.session_starts > 1 && <FuseLockedRow t={t} text={t('fuse.locked.session', { n: found.session_starts })}/>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 14, borderTop: '1px solid var(--line-soft)' }}>
          <button type="button" onClick={() => say('pa:fuse-upgrade')} style={{
            padding: '10px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
            background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 13px var(--font-ui)',
          }}>{t('fuse.locked.unlock')}</button>
          {(start.questions || []).length > 0 && (
            <button type="button" onClick={() => say('pa:fuse-chat')} style={{
              padding: '10px 16px', borderRadius: 10, cursor: 'pointer', background: 'transparent',
              border: '1px solid var(--line)', color: 'var(--tx-hi)', font: '600 13px var(--font-ui)',
            }}>{t('fuse.locked.ask')}</button>
          )}
        </div>
      </div>
    );
  }
  const want = p.direction === 'quicker' ? 'gained' : p.direction === 'slower' ? 'lost' : null;
  const same = segs.filter(s => want && s.direction === want);
  const top = same.length ? same.reduce((a, b) => (Math.abs(b.change_s) > Math.abs(a.change_s) ? b : a)) : null;
  const more = (p.lines || []).filter(x => x !== p.summary).concat(p.inside_session || []);
  const tests = start.worth_testing || [];
  const about = [start.opening].concat(start.against_faster || [])
    .concat([tests.length ? null : start.nothing_to_test]).concat(start.notes || []).filter(Boolean);

  const send = async (rating) => {
    setRated('sending');
    const ok = await window.PA_FUSE.rate('athlete', rating, state.mode === 'coach' ? state.code : undefined);
    setRated(ok ? 'done' : 'failed');
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{
        display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
        gap: 8, flexWrap: 'wrap', marginBottom: 14,
      }}>
        <span className="eyebrow">{t(state.mode === 'coach' ? 'fuse.athlete.eyebrowCoach' : 'fuse.athlete.eyebrow')}</span>
        <span className="mono" style={{ font: '500 10px var(--font-mono)', color: 'var(--tx-lo)', letterSpacing: '0.04em' }}>
          {first ? t('fuse.athlete.firstSession', { date: p.date }) : t('fuse.athlete.vsLast', { date: p.date })}
        </span>
      </div>

      {state.starts.length > 1 && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 16 }}>
          {state.starts.map(s => (
            <button key={s.stroke} type="button" onClick={() => setStroke(s.stroke)} style={fusePill(s.stroke === start.stroke)}>
              {t('fuse.stroke.' + s.stroke)}
            </button>
          ))}
        </div>
      )}

      {/* The number: the change against the last session, or the time on a first session. */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <span className="mono" style={{
          font: '700 34px var(--font-mono)', letterSpacing: '-0.02em',
          color: first ? 'var(--tx-hi)' : FUSE_TONE[p.direction],
        }}>
          {first ? p.best_s.toFixed(2)
            : p.direction === 'level' ? t('fuse.athlete.level')
            : (p.change_s > 0 ? '+' : '\u2212') + Math.abs(p.change_s).toFixed(2)}
          {(first || p.direction !== 'level') && (
            <span style={{ fontSize: 14, color: 'var(--tx-lo)', marginLeft: 4 }}>s</span>
          )}
        </span>
        <span style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.4 }}>
          {first ? t('fuse.athlete.to15', { stroke: start.stroke })
            : t('fuse.athlete.timeNow', { time: p.best_s.toFixed(2), stroke: start.stroke })}
        </span>
      </div>

      {segs.length > 0 && (
        <FuseBar segs={segs} top={top} t={t}
          value={(s) => (first || s.change_s === undefined) ? null : s.change_s}/>
      )}

      {p.summary && (
        <div style={{ marginTop: 12, color: 'var(--tx-hi)', font: '500 14px var(--font-ui)', lineHeight: 1.5 }}>
          {p.summary}
        </div>
      )}

      {/* Worth testing: always in view, set apart from what was measured (Eric, 2026-12-03). */}
      {tests.length > 0 && (
        <div style={{
          marginTop: 16, padding: '12px 14px', borderRadius: 10,
          background: 'var(--bg-3)', borderLeft: '3px solid var(--signal-eff)',
        }}>
          <div className="eyebrow" style={{ fontSize: 10, color: 'var(--signal-eff)', marginBottom: 6 }}>
            {t('fuse.deck.worthTesting')}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tests.map((line, i) => <FuseText key={i}><FuseRich text={line}/></FuseText>)}
          </div>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        {/* The session start by start opens on top of the page (same pop-up as on the Starts page). */}
        {p.session && (p.session.count > 1 || p.session.last_time) && (
          <div style={{ borderTop: '1px solid var(--line-soft)' }}>
            <button type="button" onClick={() => setSessionOpen(true)} style={{
              width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '12px 0', background: 'transparent', border: 'none', cursor: 'pointer',
              color: 'var(--tx-hi)', font: '600 13px var(--font-ui)', textAlign: 'left',
            }}>
              <span>{t('fuse.athlete.openSession')}</span>
              <span className="mono" style={{ color: 'var(--signal-eff)', fontSize: 14 }}>{'\u203a'}</span>
            </button>
          </div>
        )}
        {sessionOpen && p.session && (
          <FuseSessionModal session={p.session} stroke={start.stroke} onClose={() => setSessionOpen(false)}
            canPick={() => true}
            onPick={(r) => {
              // Opens that start on the Starts page: the page picks it up once its starts are loaded.
              setSessionOpen(false);
              window.__paFusePick = { id: r.trial_id, date: p.session.date, stroke: start.stroke, time: r.time_s, at: Date.now() };
              try { window.dispatchEvent(new CustomEvent('pa:fuse-open-start')); } catch (_) {}
            }}/>
        )}
        {more.length > 0 && (
          <FuseMore label={t('fuse.athlete.moreDifferent')}>
            {more.map((line, i) => <FuseText key={i}><FuseRich text={line}/></FuseText>)}
          </FuseMore>
        )}
        {about.length > 0 && (
          <FuseMore label={start.compared_with
            ? t('fuse.athlete.moreCompare', { who: start.compared_with }) : t('fuse.athlete.moreAbout')}>
            {about.map((line, i) => <FuseText key={i}><FuseRich text={line}/></FuseText>)}
          </FuseMore>
        )}
      </div>

      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
        paddingTop: 12, borderTop: '1px solid var(--line-soft)',
      }}>
        {state.demo ? (
          <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)' }}>{t('fuse.demo.note')}</span>
        ) : state.mode === 'preview' ? (
          <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)' }}>{t('fuse.athlete.previewNote')}</span>
        ) : rated === 'done' ? (
          <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)' }}>{t('fuse.rate.thanks')}</span>
        ) : (
          <>
            <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)', marginRight: 4 }}>
              {rated === 'failed' ? t('fuse.rate.failed') : t('fuse.rate.ask')}
            </span>
            <button type="button" disabled={rated === 'sending'} onClick={() => send('useful')} style={fusePill(false)}>
              {t('fuse.rate.useful')}
            </button>
            <button type="button" disabled={rated === 'sending'} onClick={() => send('not_right')} style={fusePill(false)}>
              {t('fuse.rate.notRight')}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

window.FuseAthleteCard = FuseAthleteCard;

/* ───────────────────────────────────────────────────────────
   Fuse — one session, start by start (v04.08, soft launch)

   A pop-up on top of the page, so the Starts tab itself stays as it is. It shows one session:
   how far apart the starts were, what is worth testing, and every start against the fastest of
   that session on the start strip (fastest first; three, then "Show all").

   It is self-contained on purpose: everything it shows comes from the `session` it is handed
   (written ahead of time by the engine). It reads nothing from the page around it. The only way
   out is `onPick(start)`, which the page may use to open that start.

   FuseSessionLine is the one line under the hero sentence of a start that opens it.
   ─────────────────────────────────────────────────────────── */
const FUSE_SESSION_SHOWN = 3;

// Key words stand out (Eric, 2026-12-03: the pop-up read as all gray). The sentence itself is the
// engine's, untouched; only the look of some words changes:
//   a measured value ("0.34 s", "45.3 degrees")      full-strength, bold
//   where in the start ("from 5 to 10 m")            full-strength
//   behind / slower                                  amber      ahead / quicker / the fastest      lime
// the same colors the strip uses for time lost and time gained. Whole numbers ("15 m") are left alone.
// v04.10 (Eric, 2026-12-04: key words must stand out in the chat too): the measured thing ("breakout",
// "first kick") and its direction ("earlier", "flatter") are full-strength; "loses" / "gains" take the colors.
const FUSE_KEY = new RegExp([
  /(\d+\.\d+ (?:s after entry|kicks per second|degrees|m\/s|s|m)\b|(?<=against )\d+\.\d+|\d+\.\d+(?= last session))/,
  /(\b(?:on the block|in the air|in the water|in the pullout|from (?:the )?entry to 5 m|from 5 to 10 m|from 10 to 15 m|breakout|first kick|take-?off angle|entry angle|kick rate|level|earlier|later|flatter|steeper|deeper|shallower)\b)/,
  /(\b(?:behind|slower|slowest|loses|losing|lost)\b)/,
  /(\b(?:ahead|quicker|quickest|fastest|faster(?= than)|gains|gaining|gained)\b)/,
].map(r => r.source).join('|'), 'g');
const FUSE_KEY_STYLE = [
  { color: 'var(--tx-hi)', fontWeight: 700, whiteSpace: 'nowrap' },
  { color: 'var(--tx-hi)', fontWeight: 600 },
  { color: 'var(--amber-eff)', fontWeight: 600 },
  { color: 'var(--lime-eff)', fontWeight: 600 },
];

const FuseRich = ({ text }) => {
  const out = [];
  let last = 0, m;
  FUSE_KEY.lastIndex = 0;
  while ((m = FUSE_KEY.exec(text || '')) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const kind = m[1] ? 0 : m[2] ? 1 : m[3] ? 2 : 3;
    out.push(<span key={m.index} style={FUSE_KEY_STYLE[kind]}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < (text || '').length) out.push(text.slice(last));
  return <>{out}</>;
};

// The session of a stroke's read-out held on `date`; without a date, the latest one.
const fuseSessionOf = (start, date) => {
  const p = start && start.progress;
  if (!p) return null;
  const all = [p.session].concat(p.earlier_sessions || []).filter(Boolean);
  return date ? (all.find(x => x.date === date) || null) : (all[0] || null);
};

const FuseSessionModal = ({ session, stroke, onClose, onPick, canPick, isViewing }) => {
  const t = (window.useT || (() => (k) => k))();
  const isMobile = (window.useIsMobile || (() => false))();
  const [all, setAll] = useFuseState(false);

  useFuseEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const rows = session.starts || [];
  const shown = all ? rows : rows.slice(0, FUSE_SESSION_SHOWN);
  const labelled = rows.find(r => r.strip && r.strip.length);       // segment names are printed once, on this row
  // The engine's headline opens with the spread ("0.34 s between ..."): that number is set large.
  const lead = typeof session.spread_s === 'number' ? session.spread_s.toFixed(2) + ' s ' : null;
  const split = lead && (session.headline || '').indexOf(lead) === 0;
  const test = session.worth_testing;
  const pickable = (r) => !!(onPick && canPick && canPick(r));

  const body = (
    <div role="dialog" aria-modal="true" aria-label={t('fuse.session.eyebrow')}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(0,0,0,0.62)',
        display: 'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent: 'center',
        padding: isMobile ? 0 : 24,
      }}>
      <div style={{
        width: '100%', maxWidth: 640, maxHeight: isMobile ? '92vh' : '88vh', overflowY: 'auto',
        background: 'var(--bg-2)', border: '1px solid var(--line-soft)',
        borderRadius: isMobile ? '16px 16px 0 0' : 16, padding: isMobile ? '18px 16px 22px' : 24,
        boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
            <span className="eyebrow">{t('fuse.session.eyebrow')}{stroke ? ' \u00b7 ' + String(stroke).toUpperCase() : ''}</span>
            <span className="mono" style={{ font: '500 10px var(--font-mono)', color: 'var(--tx-lo)', letterSpacing: '0.04em' }}>
              {rows.length === 1 ? t('fuse.session.metaOne', { date: session.date })
                : t('fuse.session.metaMany', { date: session.date, n: rows.length })}
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label={t('fuse.session.close')} style={{
            flex: '0 0 auto', width: 32, height: 32, borderRadius: 8, cursor: 'pointer',
            background: 'transparent', border: '1px solid var(--line-soft)',
            color: 'var(--tx-md)', font: '500 16px var(--font-ui)', lineHeight: 1,
          }}>{'\u00d7'}</button>
        </div>

        {session.last_time && (
          <div style={{
            marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--line-soft)',
            color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.55,
          }}><FuseRich text={session.last_time.text}/></div>
        )}

        {split ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
            <span className="mono" style={{ font: '700 30px var(--font-mono)', color: 'var(--signal-eff)', letterSpacing: '-0.02em' }}>
              {session.spread_s.toFixed(2)}
              <span style={{ fontSize: 14, color: 'var(--tx-lo)', marginLeft: 4 }}>s</span>
            </span>
            <span style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.4 }}>
              <FuseRich text={session.headline.slice(lead.length).replace(/\.$/, '')}/>
            </span>
          </div>
        ) : (
          <div style={{ color: 'var(--tx-hi)', font: '600 16px var(--font-ui)', lineHeight: 1.4, marginBottom: 6 }}>
            {session.headline}
          </div>
        )}
        {session.varies && (
          <div style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.5 }}><FuseRich text={session.varies.text}/></div>
        )}

        {/* Worth testing: right under the headline. Normal text; only the label and the line carry the accent. */}
        {test ? (
          <div style={{
            marginTop: 16, padding: '12px 14px', borderRadius: 10,
            background: 'var(--bg-3)', borderLeft: '3px solid var(--signal-eff)',
          }}>
            <div className="eyebrow" style={{ fontSize: 10, color: 'var(--signal-eff)', marginBottom: 6 }}>
              {t('fuse.deck.worthTesting')}
            </div>
            {test.title && (
              <div style={{ color: 'var(--tx-hi)', font: '600 15px var(--font-ui)', lineHeight: 1.4, marginBottom: 4 }}>
                {test.title}
              </div>
            )}
            <FuseText><FuseRich text={test.reason}/></FuseText>
          </div>
        ) : session.nothing_to_test ? (
          <div style={{ marginTop: 14 }}><FuseText><FuseRich text={session.nothing_to_test}/></FuseText></div>
        ) : null}

        {/* Against swimmers faster than this athlete: the comparison every athlete gets (Eric, 2026-12-03). */}
        {(session.against_faster || []).length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="eyebrow" style={{ fontSize: 10, color: 'var(--tx-lo)' }}>{t('fuse.session.faster')}</div>
            {session.against_faster.map((line, i) => <FuseText key={i}><FuseRich text={line}/></FuseText>)}
          </div>
        )}

        {/* Every start against the fastest of the session. */}
        <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {shown.map(r => {
            const segs = r.strip || [];
            const lost = segs.filter(x => x.direction === 'lost');
            const top = lost.length ? lost.reduce((a, b) => (b.change_s > a.change_s ? b : a)) : null;
            const can = pickable(r);
            const viewing = !!(isViewing && isViewing(r));
            const Tag = can ? 'button' : 'div';
            return (
              <Tag key={r.number} type={can ? 'button' : undefined}
                onClick={can ? () => onPick(r) : undefined}
                style={{
                  display: 'grid', gridTemplateColumns: isMobile ? '78px minmax(0, 1fr)' : '104px minmax(0, 1fr)',
                  gap: 12, alignItems: 'start', width: '100%', textAlign: 'left',
                  padding: '10px 10px', borderRadius: 10, cursor: can ? 'pointer' : 'default',
                  background: viewing ? 'var(--bg-3)' : 'transparent',
                  border: '1px solid ' + (viewing ? 'var(--line)' : 'var(--line-soft)'),
                  color: 'inherit', font: 'inherit',
                }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: 'var(--tx-hi)', font: '600 13px var(--font-ui)' }}>
                    {t('fuse.session.start', { n: r.number })}
                  </div>
                  <div className="mono" style={{ color: 'var(--tx-hi)', font: '600 14px var(--font-mono)', marginTop: 2 }}>
                    {r.time_s.toFixed(2)}<span style={{ fontSize: 11, color: 'var(--tx-lo)', marginLeft: 3 }}>s</span>
                  </div>
                  <div className="mono" style={{
                    marginTop: 2, font: '500 11px var(--font-mono)',
                    color: r.fastest ? 'var(--lime-eff)' : 'var(--tx-lo)',
                  }}>
                    {r.fastest ? t('fuse.session.fastest') : '+' + r.behind_s.toFixed(2)}
                    {viewing ? ' \u00b7 ' + t('fuse.session.viewing') : ''}
                  </div>
                </div>
                <div style={{ minWidth: 0 }}>
                  {segs.length > 0 && (
                    <FuseBar segs={segs} top={top} t={t} hideLabels={r !== labelled}
                      value={(x) => (x.change_s === undefined ? null : x.change_s)}/>
                  )}
                </div>
              </Tag>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
          {rows.length > FUSE_SESSION_SHOWN && !all ? (
            <button type="button" onClick={() => setAll(true)} style={fusePill(false)}>
              {t('fuse.session.showAll', { n: rows.length })}
            </button>
          ) : <span/>}
          {onPick && rows.some(pickable) && (
            <span style={{ color: 'var(--tx-lo)', font: '500 12px var(--font-ui)' }}>{t('fuse.session.tapHint')}</span>
          )}
        </div>
      </div>
    </div>
  );
  return (window.ReactDOM && window.ReactDOM.createPortal) ? window.ReactDOM.createPortal(body, document.body) : body;
};

// The one line under a start's hero sentence. `trial` is the start on screen; `trials` the athlete's
// starts already loaded by the page; `onPick(trial)` opens another start of the session on the page.
const FuseSessionLine = ({ trial, trials, viewingUuid, onPick }) => {
  const t = (window.useT || (() => (k) => k))();
  const demo = (window.PA_DEMO && window.PA_DEMO.useDemo)
    ? window.PA_DEMO.useDemo() : { on: false };
  const [starts, setStarts] = useFuseState([]);
  const [open, setOpen] = useFuseState(false);

  useFuseEffect(() => {
    let alive = true;
    setStarts([]);
    if (!window.PA_FUSE) return;
    (async () => {
      const allowed = await window.PA_FUSE.checkAccess();
      if (!alive || !allowed) return;
      let opts;
      if (viewingUuid) {
        const code = await window.PA_FUSE.athleteCode(viewingUuid);
        if (!alive || !code) return;
        opts = { code, preview: await window.PA_FUSE.isAdmin() };
        if (!alive) return;
      }
      const r = await window.PA_FUSE.athlete(opts);
      if (alive && r?.ok) setStarts((r.readout?.starts || []).filter(s => s && s.progress));
    })();
    return () => { alive = false; };
  }, [demo.on, viewingUuid]);

  const styleOf = (x) => String((x && (x.style || (x.metrics_json || {}).Style)) || '').toLowerCase();
  const dateOf = (x) => String((x && x.source_date) || '').slice(0, 10);
  const key = (x) => (window.PA_STARTS ? window.PA_STARTS.trialKey(x) : null);
  useFuseEffect(() => { setOpen(false); }, [key(trial)]);

  const stroke = styleOf(trial);

  // A free plan (v04.09): the band is there, so Fuse reads as a feature and not as something missing
  // (Eric, 2026-12-04). It says what Fuse did, never what it found, and opens the upgrade screen.
  const mine = starts.find(s => s.stroke === stroke);
  if (mine && mine.locked) {
    const found = mine.found || {};
    const latest = mine.progress && mine.progress.date === dateOf(trial);
    const line = latest && found.session_starts > 1 ? t('fuse.locked.bandSession', { n: found.session_starts })
      : found.worth_testing > 0 ? t(found.worth_testing === 1 ? 'fuse.locked.bandTestOne' : 'fuse.locked.bandTestMany',
          { n: found.worth_testing, stroke })
      : found.faster ? t('fuse.locked.bandFaster', { stroke }) : null;
    if (!line) return null;
    return (
      <button type="button" onClick={() => { try { window.dispatchEvent(new CustomEvent('pa:fuse-upgrade')); } catch (_) {} }} style={{
        display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', width: '100%', textAlign: 'left',
        padding: '14px 16px', borderRadius: 12, cursor: 'pointer',
        background: 'color-mix(in oklab, var(--signal-eff) 8%, var(--bg-2))',
        border: '1px dashed color-mix(in oklab, var(--signal-eff) 45%, transparent)',
      }}>
        <span style={{ flex: '1 1 260px', minWidth: 0 }}>
          <span className="eyebrow" style={{ display: 'block', fontSize: 10, color: 'var(--signal-eff)', marginBottom: 4 }}>
            {t('fuse.locked.bandEyebrow')}
          </span>
          <span style={{ display: 'block', color: 'var(--tx-hi)', font: '600 15px var(--font-ui)', lineHeight: 1.4 }}>{line}</span>
        </span>
        <span style={{
          flex: '0 0 auto', padding: '9px 16px', borderRadius: 10, whiteSpace: 'nowrap',
          background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 12px var(--font-ui)', letterSpacing: '0.02em',
        }}>{t('fuse.locked.unlock')}</span>
      </button>
    );
  }

  const session = fuseSessionOf(mine, dateOf(trial) || 'none');
  if (!session) return null;

  // A start of the read-out and a start on the page are the same start when the ids match, or
  // when the day, the stroke and the 15 m time do.
  const trialFor = (r) => (trials || []).find(x => x.record_uuid && x.record_uuid === r.trial_id)
    || (trials || []).find(x => dateOf(x) === session.date && styleOf(x) === stroke
      && Math.abs(parseFloat(x.split_15m_s) - r.time_s) < 0.006) || null;

  return (
    <div>
      {/* Made to be seen (Eric, 2026-12-03: the first, quieter version was scanned past): a tinted
          band in the accent color, the session headline in full-strength text, and a filled button. */}
      <button type="button" onClick={() => setOpen(true)} style={{
        display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', width: '100%', textAlign: 'left',
        padding: '14px 16px', borderRadius: 12, cursor: 'pointer',
        background: 'color-mix(in oklab, var(--signal-eff) 12%, var(--bg-2))',
        border: '1px solid color-mix(in oklab, var(--signal-eff) 45%, transparent)',
      }}>
        <span style={{ flex: '1 1 260px', minWidth: 0 }}>
          <span className="eyebrow" style={{ display: 'block', fontSize: 10, color: 'var(--signal-eff)', marginBottom: 4 }}>
            {t('fuse.session.band')}
          </span>
          <span style={{ display: 'block', color: 'var(--tx-hi)', font: '600 15px var(--font-ui)', lineHeight: 1.4 }}>
            {session.headline}
          </span>
          {session.worth_testing && session.worth_testing.title && (
            <span style={{ display: 'block', color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.4, marginTop: 2 }}>
              {t('fuse.session.bandTest', { what: session.worth_testing.title })}
            </span>
          )}
        </span>
        <span style={{
          flex: '0 0 auto', padding: '9px 16px', borderRadius: 10, whiteSpace: 'nowrap',
          background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 12px var(--font-ui)', letterSpacing: '0.02em',
        }}>
          {t('fuse.session.open')}
        </span>
      </button>
      {open && (
        <FuseSessionModal session={session} stroke={stroke} onClose={() => setOpen(false)}
          canPick={(r) => !!trialFor(r)}
          isViewing={(r) => { const x = trialFor(r); return !!x && key(x) === key(trial); }}
          onPick={onPick ? (r) => { const x = trialFor(r); setOpen(false); if (x && key(x) !== key(trial)) onPick(x); } : undefined}/>
      )}
    </div>
  );
};

window.FuseRich = FuseRich;
window.FuseLine = FuseLine;
window.FuseSessionModal = FuseSessionModal;
window.FuseSessionLine = FuseSessionLine;
