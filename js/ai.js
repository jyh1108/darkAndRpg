/* =========================================================================
   AI 봇 행동 로직 (후진 감속, 매직 미사일 회전 추적, 맨손 카이팅, 퀵샷, 방패/석궁)
   ========================================================================= */
function updateBotAI(u, dt) {
    if (isChanneling(u)) {
        u.vx = u.vz = 0;
        const tgt = State.units.find(t => t.id === u.ai.targetId && t.alive && t.buffs.stealth <= 0);
        if (tgt) { u.yaw = Math.atan2(-(tgt.x - u.x), -(tgt.z - u.z)); u.pitch = 0; }
        return;
    }
    u.ai.think -= dt; u.ai.strafeTimer -= dt;
    if (u.ai.strafeTimer <= 0) { u.ai.strafe = Math.random() > .5 ? 1 : -1; u.ai.strafeTimer = 1.4 + Math.random() * 1.8; }

    const st = State.storm;
    let target = State.units.find(t => t.id === u.ai.targetId);
    if (!target || !target.alive || target.buffs.stealth > 0) { target = null; u.ai.targetId = null; }
    if (u.ai.think <= 0) {
        u.ai.think = .38 + Math.random() * .24;
        let bestD = 42, best = null;
        for (const c of State.units) {
            if (!c.alive || c.id === u.id || c.buffs.stealth > 0) continue;
            const d = dist2D(u, c); if (d < bestD) { bestD = d; best = c; }
        }
        if (best) { target = best; u.ai.targetId = best.id; }
    }

    let mx = 0, mz = 0;
    if (Math.hypot(u.x - st.cx, u.z - st.cz) > st.curR - 3.5) {
        if (!isBareHanded(u)) setWeaponSlot(u, 2);
        const dx = st.nx - u.x, dz = st.nz - u.z, l = Math.hypot(dx, dz) || 1;
        mx = dx / l; mz = dz / l; u.yaw = Math.atan2(-mx, -mz); u.pitch = 0;
    } else if (target) {
        const dx = target.x - u.x, dz = target.z - u.z, dist = Math.hypot(dx, dz) || 1;
        u.yaw = Math.atan2(-dx, -dz); u.pitch = (Math.random() - .46) * .05;

        if (u.cls.attackType === 'melee') {
            if (u.classId === 'fighter') {
                if (dist > 14 && dist < 30 && u.crossbowLoaded) setWeaponSlot(u, 1);
                else if (dist > 13 && !u.crossbowLoaded) setWeaponSlot(u, 2);
                else if (dist <= 13) setWeaponSlot(u, 0);
                if (u.weaponSlot === 0 && dist < 7 && Math.random() < .035) startFighterBlock(u);
            } else setWeaponSlot(u, dist > 10.5 ? 2 : 0);
        } else setWeaponSlot(u, (dist < 7.5 && u.attackCd > .35 && !u.quickshotReady) ? 2 : 0);

        if (u.classId === 'fighter') { if (dist > 8 && dist < 24) useSkill(u, 0); if (u.hp < u.maxHp * .6) useSkill(u, 1); }
        else if (u.classId === 'wizard') { if (dist < 28 && !useSkill(u, 1) && dist > 8) useSkill(u, 0); }
        else if (u.classId === 'ranger') { if (dist < 34) { if (!u.quickshotReady && (u.ammo <= 3 || Math.random() < .06)) useSkill(u, 0); if (dist < 26) useSkill(u, 1); } }
        else if (u.classId === 'rogue') { if (u.hp < u.maxHp * .5 || (dist > 8 && dist < 18)) useSkill(u, 0); if (dist < 6) useSkill(u, 1); }
        else if (u.classId === 'barbarian') { if (dist < 16) useSkill(u, 0); if (dist < 6.5) useSkill(u, 1); }

        if (isChanneling(u)) { u.vx = u.vz = 0; return; }

        const isRanged = !isBareHanded(u) && (u.cls.attackType === 'ranged' || (u.cls.hasCrossbow && u.weaponSlot === 1));
        if (u.cls.attackType === 'ranged') {
            if (dist < 11) { mx = -dx / dist; mz = -dz / dist; }
            else if (dist > 22) { mx = dx / dist; mz = dz / dist; }
            else { mx = (-dz / dist) * u.ai.strafe; mz = (dx / dist) * u.ai.strafe; }
        } else if (isRanged) { mx = (-dz / dist) * u.ai.strafe * .6; mz = (dx / dist) * u.ai.strafe * .6; }
        else if (dist > u.cls.attackRange * .75) { mx = dx / dist; mz = dz / dist; }
        else { mx = (-dz / dist) * u.ai.strafe * .5; mz = (dx / dist) * u.ai.strafe * .5; }

        const atkRange = isRanged ? 32 : (isBareHanded(u) ? BARE_RANGE : u.cls.attackRange + target.radius * .4);
        if (dist <= atkRange && !isBareHanded(u)) performBasicAttack(u);
    } else {
        if (u.cls.hasQuiver && u.ammo < u.maxAmmo && u.reloadTimer <= 0) startRangerReload(u, false);
        else if (!isBareHanded(u) && u.reloadTimer <= 0) setWeaponSlot(u, 2);
        u.ai.wanderTimer -= dt;
        if (u.ai.wanderTimer <= 0) {
            u.ai.wanderTimer = 2 + Math.random() * 2.2;
            u.ai.wanderYaw = Math.atan2(-(st.nx - u.x), -(st.nz - u.z)) + (Math.random() - .5) * 1.4;
        }
        u.yaw = u.ai.wanderYaw;
        const fwd = getFwdXZ(u); mx = fwd.x * .72; mz = fwd.z * .72;
    }

    for (const o of State.obstacles) {
        const ox = u.x - o.x, oz = u.z - o.z, r = (o.type === 'circle' ? o.r : Math.max(o.hw, o.hd)) + 1.8, d = Math.hypot(ox, oz);
        if (d < r && d > .01) { const push = (r - d) / r; mx += (ox / d) * push * 1.5; mz += (oz / d) * push * 1.5; }
    }

    const l = Math.hypot(mx, mz);
    if (l > .05) {
        const nx = mx / l, nz = mz / l, fwd = getFwdXZ(u);
        // v0.6.0: AI 봇도 바라보는 방향 기준 후진 시 최대 -30% 감속 적용
        const dot = nx * fwd.x + nz * fwd.z;
        const backMult = dot < 0 ? 1 + dot * 0.30 : 1.0;
        const spd = getMoveSpeedStats(u).speed * SPEED_TO_WORLD * backMult;
        u.vx = nx * spd; u.vz = nz * spd;
    } else { u.vx = u.vz = 0; }
}
