/* =========================================================================
   유닛 생성, 매치 초기화, 무기/스킬/전투/투사체/VFX 시스템
   ========================================================================= */
function createUnit(id, name, classId, isPlayer, x, z) {
    const cls = CLASS_DATA[classId];
    const model = isPlayer ? null : createEnemyModel(id, classId);
    if (model) { model.root.position.set(x, 0, z); scene.add(model.root); }

    let uiEl = null, hpFillEl = null, tagsEl = null;
    if (!isPlayer) {
        uiEl = document.createElement('div'); uiEl.className = 'overhead';
        uiEl.innerHTML = `<div class="ov-tags"></div><div class="ov-name">${name} (${cls.name})</div><div class="ov-track"><div class="ov-fill"></div></div>`;
        worldUiEl.appendChild(uiEl);
        hpFillEl = uiEl.querySelector('.ov-fill'); tagsEl = uiEl.querySelector('.ov-tags');
    }

    const skills = cls.skills.map(sid => {
        const def = SKILL_DB[sid];
        return { id: def.id, def, charges: def.maxCharges || 1, maxCharges: def.maxCharges || 1, cd: 0, recast: 0 };
    });
    const initYaw = Math.atan2(x, z);

    return {
        id, name, classId, cls, isPlayer, alive: true, x, z, vx: 0, vz: 0,
        radius: classId === 'barbarian' ? .88 : .74, yaw: initYaw, pitch: 0,
        hp: cls.hp, maxHp: cls.hp, kills: 0,
        attackCd: 0, attackCdMax: cls.attackCooldown, swingAnim: 0, walkCycle: 0, hitFlash: 0, stormTick: 0,
        weaponSlot: 0, lastWeaponSlot: 0, crossbowLoaded: true,
        ammo: cls.hasQuiver ? cls.maxAmmo : 0, maxAmmo: cls.hasQuiver ? cls.maxAmmo : 0,
        quickshotReady: false, autoReloadAfterBurst: false,
        reloadTimer: 0, reloadDuration: 0, blockTapTimer: 0, isBlocking: false,
        isBackpedaling: false, backMult: 1.0,
        channel: { active: false, elapsed: 0, duration: 2.0, fired: 0, total: 8, interval: 0.25, nextAt: 0 },
        burstQueue: [], skills,
        buffs: { sprint: 0, secondWind: 0, secondWindRate: 0, rapidFire: 0, stealth: 0, ambush: 0, rage: 0, achillesReady: 0, slow: 0, counterAspd: 0 },
        model, uiEl, hpFillEl, tagsEl,
        ai: { targetId: null, strafe: Math.random() > .5 ? 1 : -1, strafeTimer: 1.5, think: Math.random() * .3, wanderYaw: initYaw, wanderTimer: 0 }
    };
}

function clearMatchEntities() {
    State.units.forEach(u => {
        if (u.model) { scene.remove(u.model.root); dispose3D(u.model.root); }
        if (u.uiEl) u.uiEl.remove();
    });
    State.projectiles.forEach(p => { scene.remove(p.mesh); dispose3D(p.mesh); });
    State.vfx.forEach(v => { scene.remove(v.mesh); dispose3D(v.mesh); });
    State.units = []; State.projectiles = []; State.vfx = []; State.player = null;
    worldUiEl.innerHTML = ''; $('kill-feed').innerHTML = ''; $('feedback-stack').innerHTML = '';
    ['vig-storm', 'vig-hit', 'vig-block', 'vig-stealth'].forEach(id => $(id).style.opacity = '0');
}

function startMatch() {
    SFX.unlock(); resetInputState(); clearMatchEntities();
    $('lobby-screen').style.display = 'none'; $('lobby-screen').style.pointerEvents = 'none';
    $('result-modal').classList.remove('open'); $('patch-modal').classList.remove('open');
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}

    State.gameState = 'PLAYING'; State.elapsed = 0; State.lastTime = performance.now();
    State.stats = { kills: 0, headshots: 0, dmg: 0, rank: 8 };

    const nAng = Math.random() * Math.PI * 2, nDist = 6 + Math.random() * 10;
    State.storm = {
        phaseIdx: 0, state: 'waiting', timer: STORM_PHASES[0].wait,
        curR: ARENA_RADIUS + 4, startR: ARENA_RADIUS + 4, nextR: STORM_PHASES[0].targetRadius,
        cx: 0, cz: 0, startCX: 0, startCZ: 0, nx: Math.cos(nAng) * nDist, nz: Math.sin(nAng) * nDist,
        dps: STORM_PHASES[0].dps
    };

    const baseAng = Math.random() * Math.PI * 2, spawns = [];
    for (let i = 0; i < 8; i++) {
        const a = baseAng + (i / 8) * Math.PI * 2, d = 56 + (Math.random() - .5) * 4;
        spawns.push({ x: Math.cos(a) * d, z: Math.sin(a) * d });
    }

    const pl = createUnit('player', '플레이어', State.selectedClass, true, spawns[0].x, spawns[0].z);
    State.player = pl; State.units.push(pl); buildViewmodel(pl.classId);

    const pool = [...CLASS_ORDER];
    while (pool.length < 7) pool.push(CLASS_ORDER[(Math.random() * CLASS_ORDER.length) | 0]);
    for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (let i = 0; i < 7; i++) State.units.push(createUnit(`bot_${i+1}`, BOT_NAMES[i], pool[i], false, spawns[i+1].x, spawns[i+1].z));

    $('hud-layer').style.display = 'block';
    setupPlayerButtons(); updateHudCounters();
    showBanner('⚔️ v0.6.0: FOV 88 · 이속 -30% · 후진 감속 · 피해량 -20%', 2600);
}

function setupPlayerButtons() {
    const p = State.player; if (!p) return;
    $('btn-block').style.display = p.cls.hasBlock ? 'flex' : 'none';
    $('btn-swap').style.display = p.cls.hasCrossbow ? 'flex' : 'none';
    $('btn-reload').style.display = p.cls.hasQuiver ? 'flex' : 'none';
    $('live-ammo').style.display = p.cls.hasQuiver ? 'inline' : 'none';
    $('live-ammo-sep').style.display = p.cls.hasQuiver ? 'inline' : 'none';
    p.skills.forEach((sk, i) => {
        const n = i + 1;
        $(`ico-sk${n}`).textContent = sk.def.icon; $(`lbl-sk${n}`).textContent = sk.def.name;
        const b = $(`chg-sk${n}`); b.style.display = sk.maxCharges > 1 ? 'flex' : 'none'; b.textContent = `${sk.charges}/${sk.maxCharges}`;
    });
}

// 이동속도, 무기/맨손 전환, 방어, 장전, 스킬 & 전투
const isChanneling = u => !!(u && u.channel && u.channel.active);
const isBareHanded = u => !!(u && u.weaponSlot === 2);
const getFwdXZ = u => ({ x: -Math.sin(u.yaw), z: -Math.cos(u.yaw) });

function cancelChannel(u, msg = false) {
    if (!isChanneling(u)) return;
    u.channel.active = false;
    if (msg && u.isPlayer) { SFX.cancel(); pushFeedback('✨ 이동으로 매직 미사일 취소', 'info'); }
}

function getMoveSpeedStats(u) {
    const penalty = isBareHanded(u) ? 0 : u.cls.weaponPenalty;
    let spd = Math.max(30, u.cls.moveSpeed - penalty);
    if (u.buffs.sprint > 0) spd *= 1.35;
    if (u.buffs.rage > 0) spd *= 1.25;
    if (u.buffs.slow > 0) spd *= 0.60;
    if (u.isBlocking) spd *= 0.80;
    return { speed: spd, penalty };
}

function getAttackInterval(u) {
    if (isBareHanded(u)) return BARE_CD;
    let cd = u.cls.attackCooldown;
    if (u.buffs.counterAspd > 0) cd /= 1.80;
    if (u.buffs.rapidFire > 0) cd /= 1.50;
    return cd;
}

function breakStealth(u) {
    if (u.buffs.stealth > 0) {
        u.buffs.stealth = 0;
        if (u.isPlayer) $('vig-stealth').style.opacity = '0';
    }
}

function startRangerReload(u, manual = false) {
    if (!u || !u.alive || !u.cls.hasQuiver || isChanneling(u)) return false;
    if (u.reloadTimer > 0 || u.ammo >= u.maxAmmo || u.burstQueue.length > 0) return false;
    if (isBareHanded(u)) u.weaponSlot = 0;
    u.reloadTimer = u.reloadDuration = u.cls.bowReload;
    if (u.isPlayer) { SFX.reloadStart(); if (manual) pushFeedback('🏹 화살 장전 중... (1.5초)', 'info'); }
    return true;
}

function setWeaponSlot(u, slot) {
    if (!u || !u.alive || isChanneling(u)) return;
    if (slot === 1 && !u.cls.hasCrossbow) return;
    if (u.weaponSlot === slot) return;
    if (u.weaponSlot !== 2) u.lastWeaponSlot = u.weaponSlot;
    u.weaponSlot = slot; u.blockTapTimer = 0; u.isBlocking = false; u.reloadTimer = 0;
    if (u.isPlayer) {
        SFX.swap();
        if (slot === 2) pushFeedback(`✊ 맨손 전환 (이속 ${u.cls.moveSpeed} / 패널티 0)`, 'heal');
        else if (slot === 1) {
            pushFeedback(`🏹 석궁 장착 (피해 16, 방어 불가)`, 'info');
            if (!u.crossbowLoaded) u.reloadTimer = u.reloadDuration = u.cls.crossbowReload;
        } else {
            pushFeedback(`${u.cls.attackIcon} ${u.cls.weaponName} 장착`, 'info');
            if (u.cls.hasQuiver && u.ammo <= 0 && !u.quickshotReady) startRangerReload(u, false);
        }
    }
}

const toggleBareHands = u => { if (u && u.alive && !isChanneling(u)) setWeaponSlot(u, u.weaponSlot === 2 ? (u.lastWeaponSlot || 0) : 2); };
const toggleFighterSwap = u => { if (u && u.alive && u.cls.hasCrossbow && !isChanneling(u)) setWeaponSlot(u, u.weaponSlot === 1 ? 0 : 1); };

function startFighterBlock(u) {
    if (!u || !u.alive || !u.cls.hasBlock || isChanneling(u)) return false;
    if (u.weaponSlot !== 0) { if (u.isPlayer) pushFeedback('🔒 검과 방패 장착 시에만 방어 가능!', 'info'); return false; }
    u.blockTapTimer = 1.0; u.isBlocking = true;
    if (u.isPlayer) SFX.blockRaise();
    return true;
}

function checkFrontBlock(t, fx, fz) {
    if (!t.alive || !t.isBlocking || t.weaponSlot !== 0) return false;
    const dx = fx - t.x, dz = fz - t.z, d = Math.hypot(dx, dz);
    if (d < .001) return true;
    const fwd = getFwdXZ(t);
    return ((dx / d) * fwd.x + (dz / d) * fwd.z) >= 0.5; // 전방 120도
}

function onBlockSuccess(def, atk) {
    def.buffs.counterAspd = 1.0; def.attackCd = Math.min(def.attackCd, .14);
    SFX.blockClang();
    if (def.isPlayer) {
        flashVig('vig-block', 220); showHitmarker('block');
        pushFeedback('🛡️ BLOCKED! 반격 공속 +80% (1초)', 'block');
        if (vmRig) vmRig.sparkTimer = .25;
    } else if (atk && atk.isPlayer) {
        showHitmarker('block'); pushFeedback('🛡️ 적 방패에 막힘! (0 피해)', 'block');
    }
    spawnSparks(def.x, 1.38, def.z, 0x5ee3ff, 12);
}

function getAimDir3D(u) {
    if (u.isPlayer) return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(u.pitch, u.yaw, 0, 'YXZ')).normalize();
    const fwd = getFwdXZ(u);
    return new THREE.Vector3(fwd.x, Math.sin(u.pitch), fwd.z).normalize();
}

function performBasicAttack(u) {
    if (!u || !u.alive || isChanneling(u)) return;
    const bare = isBareHanded(u);

    // 레인저 대기형 퀵샷 발사
    if (u.cls.hasQuiver && !bare && u.quickshotReady) {
        if (u.burstQueue.length > 0) return;
        const sk = u.skills[0];
        u.quickshotReady = false; u.reloadTimer = 0; breakStealth(u);
        u.ammo = Math.max(0, u.ammo - sk.def.count); sk.cd = sk.def.cooldown;
        u.attackCd = u.attackCdMax = Math.max(.45, getAttackInterval(u) * .65);
        u.burstQueue = [];
        for (let i = 0; i < sk.def.count; i++) u.burstQueue.push({ delay: i * sk.def.interval, dmg: sk.def.damage, speed: 46, range: 48 });
        u.autoReloadAfterBurst = (u.ammo <= 0);
        if (u.isPlayer) pushFeedback(`🏹 퀵샷 3연사! (잔탄 ${u.ammo}/${u.maxAmmo})`, 'qs');
        return;
    }

    // 파이터 2번 무기 석궁
    if (u.cls.hasCrossbow && u.weaponSlot === 1) {
        if (u.reloadTimer > 0) return;
        if (!u.crossbowLoaded) { u.reloadTimer = u.reloadDuration = u.cls.crossbowReload; return; }
        breakStealth(u); u.crossbowLoaded = false; u.reloadTimer = u.reloadDuration = u.cls.crossbowReload; u.swingAnim = 1;
        if (u.isPlayer || dist2D(u, State.player) < 35) SFX.crossbow();
        const d = getAimDir3D(u);
        spawnProj({ owner: u, x: u.x + d.x * .75, y: EYE_HEIGHT - .12 + d.y * .4, z: u.z + d.z * .75, dx: d.x, dy: d.y, dz: d.z, speed: u.cls.crossbowSpeed, range: u.cls.crossbowRange, baseDmg: u.cls.crossbowDamage, kind: 'bolt', radius: .14 });
        return;
    }

    // 레인저 8발 탄창 체크
    if (u.cls.hasQuiver && !bare) {
        if (u.burstQueue.length > 0 || u.reloadTimer > 0) return;
        if (u.ammo <= 0) { startRangerReload(u, false); return; }
    }

    if (u.attackCd > 0) return;
    if (u.isBlocking) { u.blockTapTimer = 0; u.isBlocking = false; }

    breakStealth(u);
    u.attackCd = u.attackCdMax = getAttackInterval(u); u.swingAnim = 1;
    if (u.isPlayer && bare && vmRig) vmRig.punchSide *= -1;

    let baseDmg = bare ? BARE_DMG : u.cls.attackDamage, isAmbush = false, applyAchilles = false;
    if (u.buffs.rage > 0) baseDmg *= 1.30;
    if (u.buffs.ambush > 0) { baseDmg *= 1.50; u.buffs.ambush = 0; isAmbush = true; }
    if (u.buffs.achillesReady > 0) { u.buffs.achillesReady = 0; applyAchilles = true; }

    if (bare || u.cls.attackType === 'melee') {
        if (u.isPlayer || dist2D(u, State.player) < 28) {
            if (bare) SFX.punch(); else if (u.classId === 'barbarian') SFX.heavy(); else if (u.classId === 'rogue') SFX.dagger(); else SFX.slash();
        }
        execMeleeHit(u, baseDmg, bare ? BARE_RANGE : u.cls.attackRange, { isAmbush, applyAchilles });
    } else {
        if (u.cls.hasQuiver && !bare) { u.ammo = Math.max(0, u.ammo - 1); if (u.ammo <= 0) startRangerReload(u, false); }
        if (u.isPlayer || dist2D(u, State.player) < 35) (u.classId === 'wizard' ? SFX.magic : SFX.bow)();
        const d = getAimDir3D(u);
        spawnProj({ owner: u, x: u.x + d.x * .78, y: EYE_HEIGHT - .14 + d.y * .4, z: u.z + d.z * .78, dx: d.x, dy: d.y, dz: d.z, speed: u.cls.projSpeed, range: u.cls.attackRange, baseDmg, kind: u.classId === 'wizard' ? 'arcane' : 'arrow', radius: .16, isAmbush, applyAchilles });
    }
}

function execMeleeHit(atk, baseDmg, range, opts) {
    if (atk.isPlayer) {
        const meshes = [];
        for (const t of State.units) if (t.alive && !t.isPlayer && t.model) meshes.push(...t.model.hitMeshes);
        let best = null;
        for (const [ox, oy] of [[0,0],[.06,0],[-.06,0],[0,.05]]) {
            raycaster.setFromCamera(new THREE.Vector2(ox, oy), camera); raycaster.far = range;
            const hits = raycaster.intersectObjects(meshes, false);
            if (hits.length) {
                const w = raycaster.intersectObjects(State.obstacleMeshes, false);
                if (w.length && w[0].distance < hits[0].distance) continue;
                best = hits[0]; break;
            }
        }
        if (best) {
            const { unitId, hitPart } = best.object.userData;
            const t = State.units.find(u => u.id === unitId);
            if (t && t.alive) applyDamage(atk, t, baseDmg, hitPart, { ...opts, fromX: atk.x, fromZ: atk.z, hitPoint: best.point });
        }
    } else {
        const fwd = getFwdXZ(atk);
        for (const t of State.units) {
            if (!t.alive || t.id === atk.id) continue;
            const dx = t.x - atk.x, dz = t.z - atk.z, d = Math.hypot(dx, dz);
            if (d <= range + t.radius * .5 && ((dx / (d || 1)) * fwd.x + (dz / (d || 1)) * fwd.z > .35 || d < 1.4)) {
                const r = Math.random(), part = r < .18 ? 'head' : (r < .78 ? 'body' : 'limb');
                applyDamage(atk, t, baseDmg, part, { ...opts, fromX: atk.x, fromZ: atk.z }); break;
            }
        }
    }
}

function useSkill(u, slot) {
    if (!u || !u.alive || isChanneling(u)) return false;
    const sk = u.skills[slot]; if (!sk) return false;

    if (sk.id === 'quickshot') {
        if (sk.cd > 0 || u.quickshotReady || u.burstQueue.length > 0) return false;
        if (isBareHanded(u)) u.weaponSlot = 0;
        const refilled = u.ammo <= 3;
        if (refilled) u.ammo = 3;
        u.reloadTimer = 0; u.quickshotReady = true;
        if (u.isPlayer) { SFX.quickArm(); pushFeedback(refilled ? '🏹 퀵샷 준비! (3발 충전 · 다음 공격 3연사)' : '🏹 퀵샷 준비! (다음 공격 3연사)', 'qs'); }
        return true;
    }

    if (sk.maxCharges > 1) {
        if (sk.charges <= 0 || sk.recast > 0) return false;
        sk.charges--; sk.recast = sk.def.recastDelay || .9;
        if (sk.cd <= 0) sk.cd = sk.def.cooldown;
    } else {
        if (sk.cd > 0) return false;
        sk.cd = sk.def.cooldown;
    }

    const near = u.isPlayer || dist2D(u, State.player) < 35;
    switch (sk.id) {
        case 'sprint': u.buffs.sprint = sk.def.duration; if (near) SFX.buff(); if (u.isPlayer) pushFeedback('💨 질주! 이속 +35% (4초)', 'info'); break;
        case 'second_wind': u.buffs.secondWind = sk.def.duration; u.buffs.secondWindRate = (u.maxHp * .5) / sk.def.duration; if (near) SFX.heal(); if (u.isPlayer) pushFeedback('💚 세컨드 윈드 (+75 HP 회복)', 'heal'); break;
        case 'magic_missile':
            if (isBareHanded(u)) u.weaponSlot = 0; breakStealth(u); u.vx = u.vz = 0;
            Object.assign(u.channel, { active: true, elapsed: 0, duration: sk.def.count * sk.def.interval, fired: 0, total: sk.def.count, interval: sk.def.interval, nextAt: 0 });
            if (near) SFX.magic(); if (u.isPlayer) pushFeedback('✨ 매직 미사일! (방향전환 가능 · 이동 시 취소)', 'info');
            break;
        case 'fireball': {
            if (isBareHanded(u)) u.weaponSlot = 0; breakStealth(u); if (near) SFX.magic();
            const d = getAimDir3D(u);
            spawnProj({ owner: u, x: u.x + d.x * .9, y: EYE_HEIGHT - .1 + d.y * .4, z: u.z + d.z * .9, dx: d.x, dy: d.y, dz: d.z, speed: 26, range: 40, directDmg: sk.def.directDamage, splashDmg: sk.def.splashDamage, aoeR: sk.def.aoeRadius, kind: 'fireball', radius: .42 });
            u.swingAnim = 1; break;
        }
        case 'rapid_fire': u.buffs.rapidFire = sk.def.duration; if (near) SFX.buff(); if (u.isPlayer) pushFeedback('⚡ 속사! 공속 +50% (5초)', 'info'); break;
        case 'hide':
            u.buffs.stealth = sk.def.duration; if (near) SFX.stealth();
            if (u.isPlayer) { $('vig-stealth').style.opacity = '1'; pushFeedback('👤 은신 활성화 (어그로 해제)', 'info'); }
            State.units.forEach(o => { if (!o.isPlayer && o.ai.targetId === u.id) o.ai.targetId = null; });
            break;
        case 'ambush': u.buffs.ambush = sk.def.duration; if (near) SFX.buff(); if (u.isPlayer) pushFeedback('🗡️ 기습 공격 준비 (다음 공격 +50%)', 'info'); break;
        case 'rage': u.buffs.rage = sk.def.duration; if (near) SFX.rage(); if (u.isPlayer) pushFeedback('💢 격노! 이속+25% 공+30% (피격+10%)', 'info'); break;
        case 'achilles_strike': u.buffs.achillesReady = sk.def.duration; if (near) SFX.buff(); if (u.isPlayer) pushFeedback('🪓 아킬레스 절단 준비 (2초 -40% 둔화)', 'info'); break;
    }
    return true;
}

function updateChannel(u, dt) {
    const ch = u.channel; if (!ch.active) return;
    u.vx = u.vz = 0;
    while (ch.fired < ch.total && ch.elapsed >= ch.nextAt) {
        if (u.isPlayer || dist2D(u, State.player) < 35) SFX.missile();
        const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(u.pitch, u.yaw, 0, 'YXZ')).normalize();
        spawnProj({ owner: u, x: u.x + d.x * .88, y: EYE_HEIGHT - .14 + d.y * .4, z: u.z + d.z * .88, dx: d.x, dy: d.y, dz: d.z, speed: SKILL_DB.magic_missile.projSpeed, range: 38, baseDmg: SKILL_DB.magic_missile.damage, kind: 'magic_missile', radius: .22 });
        u.swingAnim = .55; ch.fired++; ch.nextAt = ch.fired * ch.interval;
    }
    ch.elapsed += dt;
    if (ch.elapsed >= ch.duration && ch.fired >= ch.total) ch.active = false;
}

function applyDamage(atk, tgt, baseDmg, part = 'body', opts = {}) {
    if (!tgt || !tgt.alive) return;
    if (!opts.isStorm && opts.fromX !== undefined && checkFrontBlock(tgt, opts.fromX, opts.fromZ)) { onBlockSuccess(tgt, atk); return; }

    let dmg = baseDmg * (opts.isStorm ? 1 : (HIT_MULT[part] || 1));
    if (tgt.buffs.rage > 0) dmg *= 1.10;
    dmg = Math.max(1, Math.round(dmg));

    if (!opts.isStorm && tgt.buffs.stealth > 0) breakStealth(tgt);
    tgt.hp = Math.max(0, tgt.hp - dmg); tgt.hitFlash = .16;

    if (opts.applyAchilles) { tgt.buffs.slow = 2.0; if (tgt.isPlayer) pushFeedback('🩸 아킬레스 절단 피격! 이속 -40% (2초)', 'head'); }

    if (atk && atk.isPlayer && !tgt.isPlayer) {
        State.stats.dmg += dmg;
        if (part === 'head') { State.stats.headshots++; SFX.hitHead(); } else if (part === 'limb') SFX.hitLimb(); else SFX.hitBody();
        showHitmarker(part);
        const pre = opts.isAmbush ? '기습 ' : (opts.special ? opts.special + ' ' : '');
        pushFeedback(`${pre}${HIT_LBL[part]} -${dmg}${part === 'head' ? '!' : ''}`, part);
    }
    if (tgt.isPlayer) { flashVig('vig-hit', 165); if (!opts.isStorm) SFX.hitBody(); }
    if (!opts.isStorm) {
        const pt = opts.hitPoint || new THREE.Vector3(tgt.x, part === 'head' ? 1.88 : 1.2, tgt.z);
        spawnSparks(pt.x, pt.y, pt.z, part === 'head' ? 0xffcf4d : 0xd93838, part === 'head' ? 10 : 6);
    }
    if (tgt.hp <= 0) handleDeath(tgt, atk);
}

function handleDeath(victim, killer) {
    if (!victim.alive) return;
    victim.alive = false; victim.channel.active = false;
    spawnSparks(victim.x, 1.1, victim.z, 0xc93232, 16);
    if (victim.model) { scene.remove(victim.model.root); dispose3D(victim.model.root); }
    if (victim.uiEl) victim.uiEl.remove();

    const alive = State.units.filter(u => u.alive).length;
    if (killer && killer.id !== victim.id) {
        killer.kills++;
        if (killer.isPlayer) { State.stats.kills++; SFX.kill(); showBanner(`⚔️ ${victim.name} (${victim.cls.name}) 처치! (${State.stats.kills} 킬)`, 2200); }
        addKillFeed(`${killer.isPlayer ? '★ 나' : killer.name} ⚔️ ${victim.isPlayer ? '★ 나' : victim.name}`);
    } else addKillFeed(`🌀 자기장 💀 ${victim.isPlayer ? '★ 나' : victim.name}`);

    updateHudCounters();
    if (victim.isPlayer) { State.stats.rank = alive + 1; endMatch(false); }
    else if (alive <= 1 && State.player && State.player.alive) { State.stats.rank = 1; endMatch(true); }
}

// 투사체 & VFX
function spawnProj(cfg) {
    let mesh;
    if (cfg.kind === 'fireball') mesh = new THREE.Mesh(new THREE.SphereGeometry(.38, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff621a }));
    else if (cfg.kind === 'magic_missile') mesh = new THREE.Mesh(new THREE.SphereGeometry(.19, 8, 8), new THREE.MeshBasicMaterial({ color: 0x6be6ff }));
    else if (cfg.kind === 'arcane') mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.20, 0), new THREE.MeshBasicMaterial({ color: 0x99d6ff }));
    else {
        const g = new THREE.Group(), s = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .9, 5), new THREE.MeshBasicMaterial({ color: cfg.kind === 'bolt' ? 0xffe07d : (cfg.isQuick ? 0xffbb44 : 0xe8d5b5) }));
        s.rotation.x = Math.PI / 2; g.add(s); mesh = g;
    }
    mesh.position.set(cfg.x, cfg.y, cfg.z); mesh.lookAt(cfg.x + cfg.dx, cfg.y + cfg.dy, cfg.z + cfg.dz);
    scene.add(mesh); State.projectiles.push({ ...cfg, traveled: 0, mesh });
}

function updateProjectiles(dt) {
    const meshes = [];
    for (const u of State.units) if (u.alive && !u.isPlayer && u.model) meshes.push(...u.model.hitMeshes);

    for (let i = State.projectiles.length - 1; i >= 0; i--) {
        const p = State.projectiles[i], step = p.speed * dt;
        const nx = p.x + p.dx * step, ny = p.y + p.dy * step, nz = p.z + p.dz * step;
        raycaster.set(new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.dx, p.dy, p.dz).normalize());
        raycaster.far = step + p.radius + .25;

        let hit = false, hitUnit = null, hitPart = 'body', hitPt = new THREE.Vector3(nx, ny, nz);
        if (ny <= .08 || ny >= 17.5 || Math.hypot(nx, nz) >= ARENA_RADIUS || p.traveled + step >= p.range) hit = true;
        else { const wh = raycaster.intersectObjects(State.obstacleMeshes, false); if (wh.length) { hit = true; hitPt = wh[0].point; } }

        if (!hit) {
            for (const h of raycaster.intersectObjects(meshes, false)) {
                const uid = h.object.userData.unitId; if (uid === p.owner.id) continue;
                const t = State.units.find(u => u.id === uid);
                if (t && t.alive) { hitUnit = t; hitPart = h.object.userData.hitPart || 'body'; hitPt = h.point; hit = true; break; }
            }
        }
        if (!hit && State.player && State.player.alive && p.owner.id !== 'player') {
            const pl = State.player;
            if (Math.hypot(nx - pl.x, nz - pl.z) <= pl.radius + p.radius && ny >= .05 && ny <= 2.18) {
                hitUnit = pl; hitPart = ny >= 1.58 ? 'head' : (ny >= .80 ? 'body' : 'limb'); hit = true;
            }
        }

        p.x = nx; p.y = ny; p.z = nz; p.traveled += step; p.mesh.position.set(nx, ny, nz);
        if (hit) {
            if (p.kind === 'fireball') explodeFireball(p, hitUnit, hitPart, hitPt);
            else if (hitUnit) applyDamage(p.owner, hitUnit, p.baseDmg, hitPart, { fromX: p.owner.x, fromZ: p.owner.z, hitPoint: hitPt, isAmbush: p.isAmbush, applyAchilles: p.applyAchilles, special: p.isQuick ? '퀵샷' : undefined });
            scene.remove(p.mesh); dispose3D(p.mesh); State.projectiles.splice(i, 1);
        }
    }
}

function explodeFireball(p, directUnit, directPart, pt) {
    if (!State.player || dist2D(p, State.player) < 40) SFX.fireball();
    const sph = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff661a, transparent: true, opacity: .78 }));
    sph.position.copy(pt); scene.add(sph);
    State.vfx.push({ type: 'expand', mesh: sph, age: 0, life: .36, s0: .6, s1: p.aoeR });
    spawnSparks(pt.x, pt.y, pt.z, 0xff8822, 14);
    State.units.forEach(t => {
        if (!t.alive || t.id === p.owner.id) return;
        if (directUnit && t.id === directUnit.id) applyDamage(p.owner, t, p.directDmg, directPart, { fromX: p.owner.x, fromZ: p.owner.z, hitPoint: pt, special: '파이어볼' });
        else if (Math.hypot(t.x - pt.x, t.z - pt.z) <= p.aoeR + t.radius) applyDamage(p.owner, t, p.splashDmg, 'body', { fromX: pt.x, fromZ: pt.z, special: '폭발' });
    });
}

function spawnSparks(x, y, z, hex, cnt = 8) {
    for (let i = 0; i < cnt; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(.13, .13, .13), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: .95 }));
        m.position.set(x, y, z); scene.add(m);
        const a = Math.random() * Math.PI * 2, s = 2.2 + Math.random() * 4.2;
        State.vfx.push({ type: 'part', mesh: m, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3.2, vz: Math.sin(a) * s, age: 0, life: .3 + Math.random() * .2 });
    }
}

function updateVfx(dt) {
    for (let i = State.vfx.length - 1; i >= 0; i--) {
        const v = State.vfx[i]; v.age += dt; const t = Math.min(1, v.age / v.life);
        if (v.type === 'expand') { const s = v.s0 + (v.s1 - v.s0) * t; v.mesh.scale.setScalar(s); v.mesh.material.opacity = (1 - t) * .76; }
        else { v.vy -= 11 * dt; v.mesh.position.x += v.vx * dt; v.mesh.position.y = Math.max(.08, v.mesh.position.y + v.vy * dt); v.mesh.position.z += v.vz * dt; v.mesh.material.opacity = 1 - t; }
        if (v.age >= v.life) { scene.remove(v.mesh); dispose3D(v.mesh); State.vfx.splice(i, 1); }
    }
}
