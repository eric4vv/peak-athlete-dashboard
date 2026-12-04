/* ───────────────────────────────────────────────────────────
   Peak Athlete · Performance Lab
   Fuse — the chat (v04.09, soft launch)

   A drawer that opens from the round button bottom right, in the place Pulse AI had. For accounts
   on the Fuse access list it replaces Pulse; everyone else keeps what they had (`fallback`).

   Two kinds of question:
     prepared   written by the engine with the read-out, so they answer at once and work when the
                engine's machine is off. Pro: not limited. Free: a few a week; the server hands
                out each answer and counts it, and an answer already opened costs nothing.
     typed      Pro only, answered live. A weekly allowance, shown as a share of the week, never as
                a count. When the engine's machine is off the drawer says so and guesses nothing.

   What the chat is about follows the page: an athlete's own starts; for a coach, the athlete whose
   page is open, otherwise the team. The server decides all of it again from the login.

   Memory: this page only. The last questions are sent along so a follow-up can be understood;
   answers are never sent back. Nothing is saved.
   Logging: none. English only.
   ─────────────────────────────────────────────────────────── */

const { useState: useFuseChatState, useEffect: useFuseChatEffect, useRef: useFuseChatRef } = React;

const FUSE_CHAT_STROKES = ['freestyle', 'backstroke', 'breaststroke', 'butterfly'];

const fuseChatDay = (iso) => {
  // The week turns over at Monday 00:00 UTC, so the day is read in UTC.
  try { return new Date(iso).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }); } catch (_) { return ''; }
};

const FuseChatBubble = ({ mine, children }) => (
  <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
    <div style={{
      maxWidth: '92%', padding: mine ? '8px 12px' : '12px 14px', borderRadius: 12,
      background: mine ? 'color-mix(in oklab, var(--signal-eff) 16%, var(--bg-2))' : 'var(--bg-3)',
      border: '1px solid ' + (mine ? 'color-mix(in oklab, var(--signal-eff) 40%, transparent)' : 'var(--line-soft)'),
      color: mine ? 'var(--tx-hi)' : 'var(--tx-md)', font: (mine ? '600' : '500') + ' 13px var(--font-ui)', lineHeight: 1.55,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>{children}</div>
  </div>
);

const FuseChatDrawer = ({ role, viewingUuid, onClose, thread, setThread }) => {
  const t = (window.useT || (() => (k) => k))();
  const isMobile = (window.useIsMobile || (() => false))();
  const Rich = window.FuseRich || (({ text }) => text);
  const Line = window.FuseLine || (({ text }) => <div>{text}</div>);
  const [state, setState] = useFuseChatState({ status: 'loading' });
  const [pick, setPick] = useFuseChatState(0);
  const [usage, setUsage] = useFuseChatState(null);
  const [text, setText] = useFuseChatState('');
  const [busy, setBusy] = useFuseChatState(false);
  const endRef = useFuseChatRef(null);

  useFuseChatEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // What the chat is about, and what can be asked at a tap.
  useFuseChatEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    (async () => {
      const F = window.PA_FUSE;
      let who = null;
      if (viewingUuid) {
        const code = await F.athleteCode(viewingUuid);
        if (!alive) return;
        if (!code) { setState({ status: 'empty' }); return; }
        who = { code, preview: await F.isAdmin() };
        if (!alive) return;
      }
      const team = role === 'coach' && !viewingUuid;
      const r = team ? await F.deck() : await F.athlete(who || undefined);
      const u = await F.usage(who);
      if (!alive) return;
      if (u?.ok) setUsage(u.usage);
      const plan = r?.plan || u?.plan || 'pro';
      if (!r?.ok) { setState({ status: 'empty', who, team, plan }); return; }
      const groups = team
        ? (r.readout?.groups || []).map(g => ({
            key: g.sex + ' ' + g.stroke, label: t('fuse.gender.' + g.sex) + ' · ' + t('fuse.stroke.' + g.stroke),
            questions: (g.answers || []).map((a, i) => ({ id: 'deck' + i, question: a.question, lines: a.lines, opened: true })) }))
        : (r.readout?.starts || []).slice()
            .sort((a, b) => FUSE_CHAT_STROKES.indexOf(a.stroke) - FUSE_CHAT_STROKES.indexOf(b.stroke))
            .map(s => ({ key: s.stroke, stroke: s.stroke, label: t('fuse.stroke.' + s.stroke),
                         questions: (s.questions || []).map(q => ({ ...q, opened: plan !== 'free' || !!q.opened })) }));
      setState({ status: 'ready', who, team, plan, groups: groups.filter(g => g.questions.length), names: r.names || {} });
      setPick(0);
    })();
    return () => { alive = false; };
  }, [viewingUuid, role]);

  useFuseChatEffect(() => { try { endRef.current && endRef.current.scrollIntoView({ block: 'end' }); } catch (_) {} }, [thread.length, busy]);

  const free = state.plan === 'free';
  const group = state.status === 'ready' ? (state.groups[pick] || state.groups[0]) : null;
  const add = (item) => setThread(prev => prev.concat([item]));
  const upgrade = () => { try { window.dispatchEvent(new CustomEvent('pa:fuse-upgrade')); } catch (_) {} onClose(); };
  const refusal = (r) => {
    if (r?.usage) setUsage(r.usage);
    if (r?.reason === 'used_up') return t(free ? 'fuse.chat.preparedUsedUp' : 'fuse.chat.usedUp', { day: fuseChatDay(r.usage?.resets || usage?.resets) });
    if (r?.reason === 'plan') return t('fuse.chat.proOnly');
    if (r?.reason === 'off') return t('fuse.chat.off');
    return t('fuse.chat.failed');
  };

  const openPrepared = async (q) => {
    if (busy) return;
    if (q.opened && q.lines) { add({ q: q.question, lines: q.lines, team: state.team }); return; }
    setBusy(true);
    const r = await window.PA_FUSE.open(group.stroke, q.id, state.who);
    setBusy(false);
    if (!r?.ok) { add({ q: q.question, note: refusal(r), upgrade: free }); return; }
    if (r.usage) setUsage(r.usage);
    q.opened = true; q.lines = r.answer.lines;                  // opened now: tapping it again costs nothing
    add({ q: q.question, lines: r.answer.lines });
  };

  const send = async () => {
    const question = text.trim();
    if (!question || busy) return;
    setText('');
    setBusy(true);
    const earlier = thread.filter(m => m.typed).map(m => m.q).slice(-4);
    const r = await window.PA_FUSE.ask(question, earlier, state.who);
    setBusy(false);
    if (!r?.ok) { add({ q: question, note: refusal(r), typed: true }); return; }
    if (r.usage) setUsage(r.usage);
    add({ q: question, text: r.text, typed: true });
  };

  const typed = usage && usage.typed;
  const canType = !free && state.status !== 'loading' && typed && typed.available && typed.left;
  const leftPrepared = usage && usage.prepared && usage.prepared.allowance !== null
    ? Math.max(0, usage.prepared.allowance - usage.prepared.opened) : null;

  return ReactDOM.createPortal((
    <div onClick={onClose} role="dialog" aria-label="Fuse" style={{
      position: 'fixed', inset: 0, zIndex: 1200,
      background: 'color-mix(in oklch, var(--ink) 60%, transparent)',
      display: 'flex', justifyContent: isMobile ? 'stretch' : 'flex-end', alignItems: 'stretch',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: isMobile ? '100%' : 'min(440px, 100%)', height: '100%', background: 'var(--bg-2)',
        borderLeft: '1px solid var(--line-soft)', boxShadow: 'var(--shadow)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Header: the name, and for Pro the share of the week's typed questions already used. */}
        <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--line-soft)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
              <span style={{ font: '700 16px var(--font-ui)', color: 'var(--tx-hi)', letterSpacing: '-0.01em' }}>Fuse</span>
              <span className="eyebrow" style={{ fontSize: 10 }}>
                {t(state.team ? 'fuse.chat.aboutTeam' : viewingUuid ? 'fuse.chat.aboutAthlete' : 'fuse.chat.aboutYou')}
              </span>
            </div>
            <button type="button" onClick={onClose} aria-label={t('fuse.session.close')} style={{
              width: 30, height: 30, borderRadius: 8, background: 'var(--bg-3)', border: '1px solid var(--line)',
              color: 'var(--tx-md)', cursor: 'pointer', font: '600 16px var(--font-ui)', lineHeight: 1,
            }}>{'×'}</button>
          </div>
          {!free && typed && typed.available && (
            <div style={{ marginTop: 12 }}>
              <div style={{ height: 4, borderRadius: 2, background: 'var(--bg-3)', overflow: 'hidden' }}>
                <div style={{
                  width: typed.used_pct + '%', height: '100%',
                  background: typed.left ? 'var(--signal-eff)' : 'var(--amber-eff)',
                }}/>
              </div>
              <div style={{ marginTop: 6, color: 'var(--tx-lo)', font: '500 11px var(--font-ui)' }}>
                {t('fuse.chat.meter', { pct: typed.used_pct, day: fuseChatDay(usage.resets) })}
              </div>
            </div>
          )}
        </div>

        {/* The conversation. */}
        <div style={{ flex: '1 1 auto', overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {state.status === 'loading' && <div style={{ color: 'var(--tx-lo)', font: '500 13px var(--font-ui)' }}>{t('fuse.chat.loading')}</div>}
          {state.status === 'empty' && <div style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.5 }}>{t('fuse.chat.empty')}</div>}
          {state.status === 'ready' && thread.length === 0 && (
            <div style={{ color: 'var(--tx-md)', font: '500 13px var(--font-ui)', lineHeight: 1.55 }}>
              {t(free ? 'fuse.chat.introFree' : (typed && !typed.available) ? 'fuse.chat.introDemo'
                : state.team ? 'fuse.chat.introTeam' : 'fuse.chat.intro')}
            </div>
          )}
          {thread.map((m, i) => (
            <React.Fragment key={i}>
              <FuseChatBubble mine>{m.q}</FuseChatBubble>
              <FuseChatBubble>
                {m.lines && m.lines.map((line, j) => m.team
                  ? <Line key={j} text={line} names={state.names || {}}/>
                  : <div key={j}><Rich text={line}/></div>)}
                {/* A typed answer: a coach reads the names of the own team, never codes (the map is empty for everyone else). */}
                {m.text && String(m.text).replace(/\bA\d{4}\b/g, c => (state.names || {})[c] || c)
                  .split(/\n+/).filter(Boolean).map((para, j) => <div key={j}><Rich text={para}/></div>)}
                {m.note && <div style={{ color: 'var(--tx-md)' }}>{m.note}</div>}
                {m.upgrade && (
                  <button type="button" onClick={upgrade} style={{
                    alignSelf: 'flex-start', padding: '7px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 12px var(--font-ui)',
                  }}>{t('fuse.chat.upgrade')}</button>
                )}
              </FuseChatBubble>
            </React.Fragment>
          ))}
          {busy && <div style={{ color: 'var(--tx-lo)', font: '500 13px var(--font-ui)' }}>{t('fuse.chat.thinking')}</div>}
          <div ref={endRef}/>
        </div>

        {/* What can be asked at a tap, then the text box. */}
        {state.status === 'ready' && (
          <div style={{ flexShrink: 0, borderTop: '1px solid var(--line-soft)', padding: '14px 18px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {state.groups.length > 1 && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {state.groups.map((g, i) => (
                  <button key={g.key} type="button" onClick={() => setPick(i)} style={{
                    padding: '4px 10px', borderRadius: 999, cursor: 'pointer', font: '600 11px var(--font-ui)',
                    border: '1px solid ' + (i === pick ? 'var(--signal-eff)' : 'var(--line)'),
                    background: i === pick ? 'color-mix(in oklab, var(--signal-eff) 16%, transparent)' : 'transparent',
                    color: i === pick ? 'var(--tx-hi)' : 'var(--tx-md)',
                  }}>{g.label}</button>
                ))}
              </div>
            )}
            {group && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {group.questions.map(q => (
                  <button key={q.id} type="button" disabled={busy} onClick={() => openPrepared(q)} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, textAlign: 'left',
                    padding: '9px 12px', borderRadius: 10, cursor: busy ? 'default' : 'pointer',
                    background: 'var(--bg-3)', border: '1px solid var(--line-soft)',
                    color: 'var(--tx-hi)', font: '600 13px var(--font-ui)',
                  }}>
                    <span>{q.question}</span>
                    {free && (
                      <span className="mono" style={{ flex: '0 0 auto', font: '600 10px var(--font-mono)', letterSpacing: '0.04em',
                        color: q.opened ? 'var(--lime-eff)' : 'var(--tx-lo)' }}>
                        {q.opened ? t('fuse.chat.opened') : t('fuse.chat.locked')}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {free && leftPrepared !== null && (
              <div style={{ color: 'var(--tx-lo)', font: '500 11px var(--font-ui)' }}>
                {t(leftPrepared === 1 ? 'fuse.chat.leftOne' : 'fuse.chat.leftMany', { n: leftPrepared, day: fuseChatDay(usage.resets) })}
              </div>
            )}
            {free ? (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                padding: '12px 14px', borderRadius: 10,
                background: 'color-mix(in oklab, var(--signal-eff) 10%, var(--bg-2))',
                border: '1px solid color-mix(in oklab, var(--signal-eff) 40%, transparent)',
              }}>
                <span style={{ flex: '1 1 180px', color: 'var(--tx-hi)', font: '600 13px var(--font-ui)', lineHeight: 1.4 }}>{t('fuse.chat.proPitch')}</span>
                <button type="button" onClick={upgrade} style={{
                  padding: '9px 14px', borderRadius: 10, border: 'none', cursor: 'pointer',
                  background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 12px var(--font-ui)',
                }}>{t('fuse.chat.upgrade')}</button>
              </div>
            ) : canType ? (
              <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 8 }}>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={400} disabled={busy}
                  placeholder={t(state.team ? 'fuse.chat.placeholderTeam' : 'fuse.chat.placeholder')}
                  aria-label={t('fuse.chat.placeholder')} style={{
                    flex: '1 1 auto', minWidth: 0, padding: '10px 12px', borderRadius: 10,
                    background: 'var(--bg-1, var(--bg-3))', border: '1px solid var(--line)',
                    color: 'var(--tx-hi)', font: '500 14px var(--font-ui)',
                  }}/>
                <button type="submit" disabled={busy || !text.trim()} style={{
                  padding: '0 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
                  background: 'var(--signal-eff)', color: 'var(--ink)', font: '700 13px var(--font-ui)',
                  opacity: busy || !text.trim() ? 0.5 : 1,
                }}>{t('fuse.chat.send')}</button>
              </form>
            ) : (
              <div style={{ color: 'var(--tx-md)', font: '500 12px var(--font-ui)', lineHeight: 1.5 }}>
                {typed && !typed.available ? t('fuse.chat.demoTyped')
                  : typed && typed.available && !typed.left ? t('fuse.chat.usedUp', { day: fuseChatDay(usage.resets) }) : t('fuse.chat.off')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  ), document.body);
};

// The round button. Shown to accounts on the Fuse access list; everyone else gets `fallback`
// (the Pulse button, which has its own access list). It also opens on the event `pa:fuse-chat`.
const FuseFab = ({ role, viewingUuid, authUserId, fallback }) => {
  const isMobile = (window.useIsMobile || (() => false))();
  const t = (window.useT || (() => (k) => k))();
  const demo = (window.PA_DEMO && window.PA_DEMO.useDemo) ? window.PA_DEMO.useDemo() : { on: false };
  const [access, setAccess] = useFuseChatState(null);
  const [open, setOpen] = useFuseChatState(false);
  const [thread, setThread] = useFuseChatState([]);

  useFuseChatEffect(() => {
    let alive = true;
    setAccess(null);
    if (!authUserId || !window.PA_FUSE) { setAccess(false); return; }
    window.PA_FUSE.checkAccess().then(ok => { if (alive) setAccess(!!ok); });
    return () => { alive = false; };
  }, [authUserId]);

  // A different page subject is a different conversation.
  useFuseChatEffect(() => { setThread([]); }, [viewingUuid, authUserId, role, demo.on]);

  useFuseChatEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener('pa:fuse-chat', h);
    return () => window.removeEventListener('pa:fuse-chat', h);
  }, []);

  if (access === null) return null;
  if (!access) return fallback || null;

  return (
    <React.Fragment>
      <button type="button" onClick={() => setOpen(o => !o)} aria-label={t('fuse.chat.toggle')} style={{
        position: 'fixed', right: isMobile ? 16 : 24, bottom: isMobile ? 16 : 24, height: 52, padding: '0 20px',
        borderRadius: 26, background: 'var(--signal-eff)', color: 'var(--ink)', border: 'none',
        boxShadow: 'var(--shadow)', cursor: 'pointer', zIndex: 1100,
        font: '800 14px var(--font-ui)', letterSpacing: '0.02em',
      }}>{t('fuse.chat.button')}</button>
      {open && (
        <FuseChatDrawer role={role} viewingUuid={viewingUuid} onClose={() => setOpen(false)}
          thread={thread} setThread={setThread}/>
      )}
    </React.Fragment>
  );
};

window.FuseFab = FuseFab;
