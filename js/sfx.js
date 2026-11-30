/* =========================================================================
   경량 Web Audio API 프로시저럴 사운드
   ========================================================================= */
const SFX = (() => {
    let ctx = null, on = true;
    const ok = () => {
        if (!on) return null;
        if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
    };
    const tone = (type, f1, f2, dur, peak = .10) => {
        const c = ok(); if (!c) return;
        try {
            const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
            o.type = type; o.frequency.setValueAtTime(f1, t);
            o.frequency.exponentialRampToValueAtTime(Math.max(25, f2), t + dur);
            g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(peak, t + .01);
            g.gain.exponentialRampToValueAtTime(.001, t + dur);
            o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + .02);
        } catch (e) {}
    };
    const noise = (dur, peak = .10, lp = 1200) => {
        const c = ok(); if (!c) return;
        try {
            const t = c.currentTime, buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
            src.buffer = buf; flt.type = 'lowpass'; flt.frequency.setValueAtTime(lp, t);
            g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
            src.connect(flt); flt.connect(g); g.connect(c.destination); src.start(t);
        } catch (e) {}
    };
    return {
        unlock: ok, toggle: () => (on = !on),
        slash: () => { noise(.11,.11,1600); tone('triangle',320,110,.11,.09); },
        heavy: () => { noise(.18,.15,820); tone('sawtooth',148,48,.20,.13); },
        dagger: () => { noise(.07,.08,2800); tone('sine',640,250,.07,.08); },
        punch: () => { noise(.06,.08,950); tone('sine',180,72,.07,.10); },
        bow: () => { noise(.08,.09,3200); tone('triangle',540,230,.09,.08); },
        quickArm: () => { tone('triangle',460,820,.14,.10); tone('sine',780,1120,.12,.07); },
        crossbow: () => { noise(.09,.12,2400); tone('square',280,120,.10,.10); },
        reloadStart: () => tone('sine',240,340,.09,.06),
        reloadDone: () => tone('triangle',520,780,.12,.09),
        swap: () => tone('triangle',220,340,.08,.06),
        blockRaise: () => tone('triangle',190,280,.08,.06),
        blockClang: () => { tone('square',920,460,.16,.14); tone('triangle',1480,780,.20,.10); },
        magic: () => tone('sine',760,340,.12,.08),
        missile: () => tone('sine',920,400,.09,.07),
        cancel: () => tone('sine',340,180,.10,.07),
        fireball: () => { noise(.25,.18,620); tone('sawtooth',145,42,.26,.14); },
        hitHead: () => { tone('triangle',880,1360,.11,.14); tone('square',320,140,.08,.09); },
        hitBody: () => tone('square',210,75,.08,.10),
        hitLimb: () => tone('sine',165,90,.07,.08),
        buff: () => tone('triangle',280,560,.18,.08),
        heal: () => tone('sine',380,680,.22,.09),
        rage: () => tone('sawtooth',130,230,.24,.11),
        stealth: () => { noise(.16,.08,700); tone('sine',320,140,.18,.07); },
        kill: () => tone('triangle',440,880,.24,.12)
    };
})();
