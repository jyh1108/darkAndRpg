/* =========================================================================
   게임 메인 업데이트, 카메라/HUD/미니맵, 충돌, 자기장 & 피드백 유틸
   ========================================================================= */
function updateGame(dt) {
    const tNow = performance.now() * .008;
    for (const tr of State.torches) {
        const fl = Math.sin(tNow + tr.ph) * .24 + Math.sin(tNow * 2.4 + tr.ph) * .14;
        tr.lt.intensity = tr.base + fl; tr.fl.scale.set(1 + fl * .16, 1 + fl * .25, 1 + fl * .16);
    }

    if (State.gameState !== 'PLAYING') {
        const t = performance.now() * .00018;
        camera.position.set(Math.sin(t) * 30, 9.5, Math.cos(t) * 30); camera.lookAt(0, 2.2, 0); return;
    }

    State.elapsed += dt;
    updateStorm(dt);
    updatePlayerInput(dt);

    for (const u of State.units) {
        if (!u.alive) continue;
        if (!u.isPlayer) updateBotAI(u, dt);
        if (isChanneling(u)) updateChannel(u, dt);
        else { u.x += u.vx * dt; u.z += u.vz * dt; }
        resolveCollisions(u);

        if (u.attackCd > 0) u.attackCd = Math.max(0, u.attackCd - dt);
        if (u.blockTapTimer > 0) u.blockTapTimer = Math.max(0, u.blockTapTimer - dt);
        if (u.cls.hasBlock && u.weaponSlot === 0 && !isChanneling(u)) u.isBlocking = (u.isPlayer && State.input.blockHeld) || u.blockTapTimer > 0;
        else { u.isBlocking = false; u.blockTapTimer = 0; }

        if (u.reloadTimer > 0) {
            u.reloadTimer -= dt;
            if (u.reloadTimer <= 0) {
                u.reloadTimer = 0;
                if (u.cls.hasCrossbow && u.weaponSlot === 1) {
                    u.crossbowLoaded = true; if (u.isPlayer) { SFX.reloadDone(); pushFeedback('🏹 석궁 장전 완료!', 'info'); }
                } else if (u.cls.hasQuiver) {
                    u.ammo = u.maxAmmo; if (u.isPlayer) { SFX.reloadDone(); pushFeedback(`🏹 화살 장전 완료! (${u.ammo}/${u.maxAmmo})`, 'info'); }
                }
            }
        }

        for (const sk of u.skills) {
            if (sk.recast > 0) sk.recast = Math.max(0, sk.recast - dt);
            if (sk.maxCharges > 1) {
                if (sk.charges < sk.maxCharges) { sk.cd -= dt; if (sk.cd <= 0) { sk.charges++; sk.cd = sk.charges < sk.maxCharges ? sk.def.cooldown : 0; } }
            } else if (sk.cd > 0) sk.cd = Math.max(0, sk.cd - dt);
        }

        if (u.burstQueue.length) {
            for (let i = u.burstQueue.length - 1; i >= 0; i--) {
                const q = u.burstQueue[i]; q.delay -= dt;
                if (q.delay <= 0) {
                    u.burstQueue.splice(i, 1);
                    if (u.isPlayer || dist2D(u, State.player) < 35) SFX.bow();
                    const d = getAimDir3D(u);
                    spawnProj({ owner: u, x: u.x + d.x * .8, y: EYE_HEIGHT - .14 + d.y * .4, z: u.z + d.z * .8, dx: d.x, dy: d.y, dz: d.z, speed: q.speed, range: q.range, baseDmg: q.dmg, kind: 'arrow', radius: .16, isQuick: true });
                    u.swingAnim = .75;
                }
            }
            if (!u.burstQueue.length && u.autoReloadAfterBurst) { u.autoReloadAfterBurst = false; if (u.ammo <= 0) startRangerReload(u, false); }
        }

        const b = u.buffs;
        ['sprint','rapidFire','stealth','ambush','rage','achillesReady','slow','counterAspd'].forEach(k => { if (b[k] > 0) b[k] = Math.max(0, b[k] - dt); });
        if (u.isPlayer && b.stealth <= 0) $('vig-stealth').style.opacity = '0';
        if (b.secondWind > 0) { b.secondWind = Math.max(0, b.secondWind - dt); u.hp = Math.min(u.maxHp, u.hp + b.secondWindRate * dt); }

        if (Math.hypot(u.x - State.storm.cx, u.z - State.storm.cz) > State.storm.curR) {
            u.stormTick += dt; if (u.stormTick >= 1) { u.stormTick -= 1; applyDamage(null, u, State.storm.dps, 'body', { isStorm: true }); }
        } else u.stormTick = 0;

        if (u.swingAnim > 0) u.swingAnim = Math.max(0, u.swingAnim - dt * 4.4);
        if (!u.isPlayer) updateEnemyModel(u, dt);
    }

    // 유닛 간 충돌 밀어내기
    for (let i = 0; i < State.units.length; i++) {
        const a = State.units[i]; if (!a.alive) continue;
        for (let j = i + 1; j < State.units.length; j++) {
            const b = State.units[j]; if (!b.alive) continue;
            const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), minD = a.radius + b.radius;
            if (d > .001 && d < minD) {
                const ov = (minD - d) * .5, nx = dx / d, nz = dz / d;
                if (!isChanneling(a)) { a.x -= nx * ov; a.z -= nz * ov; }
                if (!isChanneling(b)) { b.x += nx * ov; b.z += nz * ov; }
            }
        }
    }

    updateProjectiles(dt); updateVfx(dt); updateFirstPersonCamera(dt); updateEnemyUI(); updatePlayerHUD(); drawMinimap();
}

function updatePlayerInput(dt) {
    const p = State.player; if (!p || !p.alive) return;
    let rightIn = State.input.joyActive ? State.input.joyVec.x : 0;
    let fwdIn = State.input.joyActive ? -State.input.joyVec.y : 0;
    const k = State.input.keys;
    if (k.KeyW || k.ArrowUp) fwdIn += 1;
    if (k.KeyS || k.ArrowDown) fwdIn -= 1;
    if (k.KeyD || k.ArrowRight) rightIn += 1;
    if (k.KeyA || k.ArrowLeft) rightIn -= 1;

    const mag = Math.hypot(rightIn, fwdIn);
    if (isChanneling(p)) {
        p.isBackpedaling = false; p.backMult = 1.0;
        if (mag > .12 && p.channel.elapsed >= .18) cancelChannel(p, true);
        else { p.vx = p.vz = 0; return; }
    }

    if (mag > .05) {
        const nr = rightIn / Math.max(1, mag), nf = fwdIn / Math.max(1, mag);
        // v0.6.0: 뒤로 이동(fwdIn < 0) 시 비례 감속 (직진 후진 = 0.70x, -30%)
        const backMult = fwdIn < 0 ? 1 + (fwdIn / Math.max(1, mag)) * 0.30 : 1.0;
        p.backMult = backMult;
        p.isBackpedaling = fwdIn < -0.15;
        const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw), rgtX = Math.cos(p.yaw), rgtZ = -Math.sin(p.yaw);
        const spd = getMoveSpeedStats(p).speed * SPEED_TO_WORLD * backMult;
        p.vx = (fwdX * nf + rgtX * nr) * spd;
        p.vz = (fwdZ * nf + rgtZ * nr) * spd;
    } else {
        p.vx = p.vz = 0; p.isBackpedaling = false; p.backMult = 1.0;
    }
    if (State.input.attackHeld || k.Space) performBasicAttack(p);
}

function updateFirstPersonCamera(dt) {
    const p = State.player; if (!p) return;
    const mSpd = Math.hypot(p.vx, p.vz);
    if (mSpd > .2 && !isChanneling(p)) p.walkCycle += dt * mSpd * 1.4;
    const bobY = Math.sin(p.walkCycle * 2) * .038 * Math.min(1, mSpd / 4);
    const bobX = Math.cos(p.walkCycle) * .020 * Math.min(1, mSpd / 4);

    camera.position.set(p.x, EYE_HEIGHT + bobY, p.z);
    camera.rotation.y = p.yaw; camera.rotation.x = p.pitch;
    if (!vmRig) return;

    vmRig.root.scale.setScalar(camera.aspect < .85 ? Math.max(.68, camera.aspect * .95) : 1);
    vmRig.root.position.set(bobX, bobY * .55, 0);

    const bare = isBareHanded(p);
    vmRig.bareRoot.visible = bare; vmRig.weaponRoot.visible = !bare;
    const sw = Math.sin(p.swingAnim * Math.PI);

    if (bare) {
        const rP = vmRig.punchSide > 0 ? sw : 0, lP = vmRig.punchSide < 0 ? sw : 0;
        vmRig.fistR.position.set(.28 - rP * .14, -.34 + rP * .09, -.56 - rP * .32);
        vmRig.fistL.position.set(-.28 + lP * .14, -.34 + lP * .09, -.56 - lP * .32);
        return;
    }

    if (vmRig.classId === 'fighter') {
        const isC = p.weaponSlot === 1;
        vmRig.swordGrp.visible = !isC; vmRig.shieldGrp.visible = !isC; vmRig.crossbowGrp.visible = isC;
        vmRig.swordGrp.rotation.set(-.22 - sw * 1.15, -.18 + sw * .9, .12 + sw * .45);
        vmRig.swordGrp.position.set(.36 - sw * .24, -.36 + sw * .06, -.66 - sw * .14);
        vmRig.blockLerp += ((p.isBlocking ? 1 : 0) - vmRig.blockLerp) * Math.min(1, dt * 18);
        vmRig.shieldGrp.position.set(-.42 + vmRig.blockLerp * .26, -.34 + vmRig.blockLerp * .21, -.64 + vmRig.blockLerp * .06);
        vmRig.shieldGrp.rotation.set(.08 - vmRig.blockLerp * .08, .42 - vmRig.blockLerp * .36, -.06);
        if (vmRig.sparkTimer > 0) vmRig.sparkTimer = Math.max(0, vmRig.sparkTimer - dt);
        vmRig.shieldGlow.material.opacity = vmRig.sparkTimer > 0 ? .65 : (p.isBlocking ? .18 : 0);
        if (isC) {
            vmRig.boltMesh.visible = p.crossbowLoaded;
            const tilt = p.reloadTimer > 0 ? Math.sin((1 - p.reloadTimer / p.cls.crossbowReload) * Math.PI) * .35 : 0;
            vmRig.crossbowGrp.position.set(.20, -.27 - tilt * .22, -.60 + sw * .12);
            vmRig.crossbowGrp.rotation.x = -tilt * .9;
        }
    } else if (vmRig.classId === 'ranger') {
        const tilt = p.reloadTimer > 0 ? Math.sin((1 - p.reloadTimer / Math.max(.1, p.reloadDuration)) * Math.PI) * .22 : 0;
        vmRig.bowGrp.position.set(camera.aspect < .75 ? .24 : .36, -.26 - tilt * .45, -.44 + sw * .06);
        vmRig.bowGrp.rotation.set(.06 - tilt * 1.1 + sw * .12, -.24, -.20);
        vmRig.bowArrow.visible = (p.ammo > 0 && p.reloadTimer <= 0) || p.quickshotReady;
        vmRig.bowArrow.position.z = -.10 + sw * .14;
        vmRig.bowGlow.material.opacity = p.quickshotReady ? (.42 + Math.sin(performance.now() * .014) * .22) : 0;
    } else if (vmRig.classId === 'rogue') {
        vmRig.rightW.position.z = -.58 - sw * .22; vmRig.leftW.position.z = -.58 - sw * .12; vmRig.rightW.rotation.x = -.48 - sw * .6;
    } else {
        vmRig.rightW.rotation.x = -.25 - sw * .95; vmRig.rightW.rotation.y = -.22 + sw * .75;
    }
}

function updateEnemyModel(u, dt) {
    const m = u.model; if (!m) return;
    m.root.position.set(u.x, 0, u.z); m.root.rotation.y = u.yaw + Math.PI;
    const spd = Math.hypot(u.vx, u.vz);
    if (spd > .2) { u.walkCycle += dt * spd * 1.4; m.leftLeg.rotation.x = Math.sin(u.walkCycle) * .55; m.rightLeg.rotation.x = -Math.sin(u.walkCycle) * .55; }
    else { m.leftLeg.rotation.x *= .8; m.rightLeg.rotation.x *= .8; }

    const bare = isBareHanded(u); m.rightWpn.visible = !bare; m.leftWpn.visible = !bare;
    m.rightArmP.rotation.x = -Math.sin(u.swingAnim * Math.PI) * 1.25;
    if (u.classId === 'fighter' && !bare) {
        const isC = u.weaponSlot === 1; m.eSword.visible = !isC; m.eShield.visible = !isC; m.eCross.visible = isC;
        m.leftArmP.rotation.x = u.isBlocking ? -.95 : 0; m.leftArmP.rotation.y = u.isBlocking ? .55 : 0;
    } else { m.leftArmP.rotation.x = m.leftArmP.rotation.y = 0; }

    m.root.visible = u.buffs.stealth <= 0;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    m.bodyMeshes.forEach(mesh => {
        if (mesh.material.emissive) mesh.material.emissive.setHex(u.hitFlash > 0 ? 0xaa2222 : (isChanneling(u) ? 0x144880 : (u.buffs.rage > 0 ? 0x520e0e : 0)));
    });
    const am = m.aura.material;
    if (u.isBlocking) { am.color.setHex(0x5ee3ff); am.opacity = .84; }
    else if (u.quickshotReady) { am.color.setHex(0xffae33); am.opacity = .8; }
    else if (u.buffs.slow > 0) { am.color.setHex(0xe83333); am.opacity = .8; }
    else if (u.buffs.rage > 0) { am.color.setHex(0xff453a); am.opacity = .72; }
    else if (isChanneling(u)) { am.color.setHex(0x57c7ff); am.opacity = .85; }
    else am.opacity = 0;
}

function updateEnemyUI() {
    const w = window.innerWidth, h = window.innerHeight, v = new THREE.Vector3(), cd = new THREE.Vector3();
    camera.getWorldDirection(cd);
    for (const u of State.units) {
        if (u.isPlayer || !u.alive || !u.uiEl) continue;
        if (u.buffs.stealth > 0) { u.uiEl.style.display = 'none'; continue; }
        const to = new THREE.Vector3(u.x - camera.position.x, 1.5 - camera.position.y, u.z - camera.position.z);
        if (to.length() > 56 || cd.dot(to.normalize()) < .12) { u.uiEl.style.display = 'none'; continue; }
        v.set(u.x, 2.6, u.z).project(camera);
        if (v.z > 1) { u.uiEl.style.display = 'none'; continue; }
        u.uiEl.style.display = 'flex';
        u.uiEl.style.transform = `translate3d(${(v.x * .5 + .5) * w}px,${(-v.y * .5 + .5) * h}px,0) translate(-50%,-100%)`;
        u.hpFillEl.style.width = `${Math.max(0, (u.hp / u.maxHp) * 100)}%`;
        const tags = [];
        if (u.isBlocking) tags.push('<span class="ov-tag t-block">🛡️방어</span>');
        if (u.quickshotReady) tags.push('<span class="ov-tag t-qs">🏹퀵샷준비</span>');
        if (isChanneling(u)) tags.push('<span class="ov-tag t-cast">시전중</span>');
        if (isBareHanded(u)) tags.push('<span class="ov-tag t-fist">✊맨손</span>');
        if (u.buffs.slow > 0) tags.push('<span class="ov-tag t-slow">둔화-40%</span>');
        if (u.buffs.rage > 0) tags.push('<span class="ov-tag t-rage">격노</span>');
        u.tagsEl.innerHTML = tags.join('');
    }
}

function updatePlayerHUD() {
    const p = State.player; if (!p) return;
    $('hp-fill').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    $('hp-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    const bare = isBareHanded(p), qsOn = p.quickshotReady && !bare;
    $('crosshair').classList.toggle('qs-ready', qsOn);
    $('btn-attack').classList.toggle('qs-ready-atk', qsOn);

    const { speed, penalty } = getMoveSpeedStats(p);
    const effSpd = Math.round(speed * p.backMult);
    $('live-wpn').textContent = bare ? '✊ 맨손' : (p.weaponSlot === 1 ? (p.reloadTimer > 0 ? '🏹 석궁(장전)' : '🏹 석궁(1/1)') : `${p.cls.attackIcon} ${p.cls.weaponName}`);

    if (p.cls.hasQuiver) {
        const ae = $('live-ammo');
        ae.textContent = p.reloadTimer > 0 ? '🏹 장전중' : `🏹 ${p.ammo}/${p.maxAmmo}`;
        ae.className = p.ammo <= 3 ? 'ammo-low' : 'ammo-val';
        $('lbl-reload').textContent = `${p.ammo}/${p.maxAmmo}`;
        const rc = $('cd-reload');
        if (p.reloadTimer > 0) { rc.style.display = 'flex'; rc.textContent = p.reloadTimer.toFixed(1); $('btn-reload').classList.remove('locked'); }
        else { rc.style.display = 'none'; $('btn-reload').classList.toggle('locked', p.ammo >= p.maxAmmo); }
    }

    // v0.6.0: 후진 중이면 주황색 (후진) 표기
    const spdEl = $('live-spd');
    if (isChanneling(p)) { spdEl.className = 'spd-pen'; spdEl.textContent = '시전중'; }
    else {
        spdEl.className = bare ? 'spd-fast' : 'spd-pen';
        const penStr = bare ? '' : `(-${penalty})`;
        spdEl.innerHTML = `이속 ${effSpd}${penStr}${p.isBackpedaling ? '<span class="spd-back">(후진)</span>' : ''}`;
    }
    $('live-aspd').textContent = `⚡${(1 / getAttackInterval(p)).toFixed(2)}/초`;

    $('ico-atk').textContent = bare ? '✊' : (qsOn ? '🔥' : (p.weaponSlot === 1 ? '🏹' : p.cls.attackIcon));
    $('lbl-atk').textContent = bare ? '펀치' : (qsOn ? '3연사!' : (p.reloadTimer > 0 ? '장전중' : '공격'));
    $('btn-bare').classList.toggle('bare-on', bare);
    $('ico-bare').textContent = bare ? p.cls.attackIcon : '✊';
    $('lbl-bare').textContent = bare ? '무기' : '맨손';
    if (p.cls.hasCrossbow) { $('ico-swap').textContent = p.weaponSlot === 1 ? '🛡️' : '🏹'; $('lbl-swap').textContent = p.weaponSlot === 1 ? '검/방패' : '석궁'; }

    const pBox = $('hud-prog'), pLbl = $('hud-prog-lbl'), pFill = $('hud-prog-fill');
    pBox.classList.remove('reload', 'block');
    if (isChanneling(p)) {
        pBox.style.display = 'flex';
        pLbl.textContent = `✨ 매직 미사일 (${p.channel.fired}/${p.channel.total}) · 방향전환 가능 / 이동 시 취소`;
        pFill.style.width = `${Math.min(100, (p.channel.elapsed / p.channel.duration) * 100)}%`;
    } else if (p.reloadTimer > 0) {
        pBox.style.display = 'flex'; pBox.classList.add('reload');
        pLbl.textContent = `${p.cls.hasQuiver ? '🏹 화살' : '🏹 석궁'} 장전 중... ${p.reloadTimer.toFixed(1)}초`;
        pFill.style.width = `${Math.min(100, (1 - p.reloadTimer / Math.max(.1, p.reloadDuration)) * 100)}%`;
    } else if (p.isBlocking) {
        pBox.style.display = 'flex'; pBox.classList.add('block');
        pLbl.textContent = '🛡️ 전방 120° 방어 중 (쿨타임 없음)'; pFill.style.width = '100%';
    } else pBox.style.display = 'none';

    const bs = [];
    if (p.quickshotReady) bs.push('<span class="b-chip qs">🏹 퀵샷 준비! 다음 공격 3연사</span>');
    if (p.buffs.counterAspd > 0) bs.push(`<span class="b-chip cnt">⚡ 반격 공속+80% ${p.buffs.counterAspd.toFixed(1)}s</span>`);
    if (p.buffs.sprint > 0) bs.push(`<span class="b-chip">💨 질주+35% ${p.buffs.sprint.toFixed(1)}s</span>`);
    if (p.buffs.secondWind > 0) bs.push(`<span class="b-chip heal">💚 회복 ${p.buffs.secondWind.toFixed(1)}s</span>`);
    if (p.buffs.rapidFire > 0) bs.push(`<span class="b-chip">⚡ 속사+50% ${p.buffs.rapidFire.toFixed(1)}s</span>`);
    if (p.buffs.stealth > 0) bs.push(`<span class="b-chip stl">👤 은신 ${p.buffs.stealth.toFixed(1)}s</span>`);
    if (p.buffs.ambush > 0) bs.push('<span class="b-chip stl">🗡️ 기습+50%</span>');
    if (p.buffs.rage > 0) bs.push(`<span class="b-chip rage">💢 격노 ${p.buffs.rage.toFixed(1)}s</span>`);
    if (p.buffs.achillesReady > 0) bs.push('<span class="b-chip">🪓 아킬레스 준비</span>');
    if (p.buffs.slow > 0) bs.push(`<span class="b-chip slow">🩸 둔화 -40% ${p.buffs.slow.toFixed(1)}s</span>`);
    $('buffs-row').innerHTML = bs.join('');

    // 공격 원형 쿨다운 스윕
    let cdV = qsOn ? 0 : p.attackCd, cdM = p.attackCdMax;
    if (!qsOn && p.reloadTimer > 0 && ((p.cls.hasCrossbow && p.weaponSlot === 1) || (p.cls.hasQuiver && !bare))) { cdV = p.reloadTimer; cdM = Math.max(.1, p.reloadDuration); }
    const swEl = $('atk-sweep'), txtEl = $('atk-cd-txt');
    if (cdV > .03) {
        const deg = Math.round(Math.min(1, cdV / Math.max(.1, cdM)) * 360);
        swEl.style.display = 'block'; swEl.style.background = `conic-gradient(rgba(8,6,12,.8) 0deg ${deg}deg, transparent ${deg}deg 360deg)`;
        txtEl.style.display = 'flex'; txtEl.textContent = cdV.toFixed(1);
    } else { swEl.style.display = 'none'; txtEl.style.display = 'none'; }

    if (p.cls.hasBlock) {
        const locked = p.weaponSlot !== 0;
        $('btn-block').classList.toggle('block-on', p.isBlocking);
        $('btn-block').classList.toggle('locked', locked);
        $('cd-block').style.display = locked ? 'flex' : 'none'; $('cd-block').textContent = '🔒';
    }

    p.skills.forEach((sk, i) => {
        const n = i + 1, btn = $(`btn-sk${n}`), cdEl = $(`cd-sk${n}`), chg = $(`chg-sk${n}`);
        btn.classList.toggle('locked', isChanneling(p));
        if (sk.id === 'quickshot') { btn.classList.toggle('qs-on', p.quickshotReady); $(`lbl-sk${n}`).textContent = p.quickshotReady ? '준비!' : sk.def.name; }
        else btn.classList.remove('qs-on');
        if (sk.maxCharges > 1) {
            chg.textContent = `${sk.charges}/${sk.maxCharges}`;
            if (sk.charges <= 0) { cdEl.style.display = 'flex'; cdEl.textContent = Math.ceil(sk.cd); }
            else if (sk.recast > 0) { cdEl.style.display = 'flex'; cdEl.textContent = sk.recast.toFixed(1); }
            else cdEl.style.display = 'none';
        } else if (sk.cd > 0) { cdEl.style.display = 'flex'; cdEl.textContent = Math.ceil(sk.cd); }
        else cdEl.style.display = 'none';
    });
}

function drawMinimap() {
    const size = miniCanvas.width, half = size / 2, sc = (half - 6) / ARENA_RADIUS, g = miniCtx;
    g.clearRect(0, 0, size, size);
    g.fillStyle = '#13101b'; g.beginPath(); g.arc(half, half, half - 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(132,122,154,.46)';
    for (const o of State.obstacles) {
        const ox = half + o.x * sc, oz = half + o.z * sc;
        if (o.type === 'circle') { g.beginPath(); g.arc(ox, oz, Math.max(1.6, o.r * sc), 0, Math.PI * 2); g.fill(); }
        else g.fillRect(ox - o.hw * sc, oz - o.hd * sc, o.hw * 2 * sc, o.hd * 2 * sc);
    }
    const s = State.storm;
    if (s.state !== 'final') {
        g.save(); g.strokeStyle = 'rgba(235,245,255,.6)'; g.setLineDash([3, 3]); g.lineWidth = 1.2;
        g.beginPath(); g.arc(half + s.nx * sc, half + s.nz * sc, Math.max(1, s.nextR * sc), 0, Math.PI * 2); g.stroke(); g.restore();
    }
    g.strokeStyle = '#c84bff'; g.lineWidth = 2;
    g.beginPath(); g.arc(half + s.cx * sc, half + s.cz * sc, Math.max(1, s.curR * sc), 0, Math.PI * 2); g.stroke();
    for (const u of State.units) {
        if (!u.alive || (!u.isPlayer && u.buffs.stealth > 0)) continue;
        const ux = half + u.x * sc, uz = half + u.z * sc;
        if (u.isPlayer) {
            const fwd = getFwdXZ(u), ang = Math.atan2(fwd.z, fwd.x);
            g.fillStyle = u.isBlocking ? 'rgba(94,227,255,.36)' : 'rgba(250,224,162,.26)';
            g.beginPath(); g.moveTo(ux, uz); g.arc(ux, uz, 17, ang - .76, ang + .76); g.closePath(); g.fill();
        }
        g.fillStyle = u.isPlayer ? '#ffe07d' : '#ff4d4d';
        g.beginPath(); g.arc(ux, uz, u.isPlayer ? 3.5 : 2.5, 0, Math.PI * 2); g.fill();
    }
}

// 충돌, 자기장 & 보조 유틸
function resolveCollisions(u) {
    const d0 = Math.hypot(u.x, u.z), maxR = ARENA_RADIUS - u.radius;
    if (d0 > maxR) { u.x *= maxR / d0; u.z *= maxR / d0; }
    for (const o of State.obstacles) {
        if (o.type === 'circle') {
            const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz), minD = o.r + u.radius;
            if (d < minD && d > .001) { u.x = o.x + (dx / d) * minD; u.z = o.z + (dz / d) * minD; }
        } else {
            const cx = Math.max(o.x - o.hw, Math.min(u.x, o.x + o.hw)), cz = Math.max(o.z - o.hd, Math.min(u.z, o.z + o.hd));
            const dx = u.x - cx, dz = u.z - cz, d = Math.hypot(dx, dz);
            if (d < u.radius && d > .001) { u.x = cx + (dx / d) * u.radius; u.z = cz + (dz / d) * u.radius; }
        }
    }
}

function updateStorm(dt) {
    const s = State.storm, ph = STORM_PHASES[s.phaseIdx], box = $('hud-storm'), txt = $('hud-storm-txt');
    if (ph) {
        s.timer -= dt;
        if (s.state === 'waiting') {
            box.classList.remove('shrinking'); txt.textContent = `자기장 ${ph.label} ${Math.ceil(Math.max(0, s.timer))}초`;
            if (s.timer <= 0) { s.state = 'shrinking'; s.timer = ph.shrink; s.startR = s.curR; s.startCX = s.cx; s.startCZ = s.cz; showBanner(`🌀 다크 스웜(${ph.label}) 축소 시작!`, 2400); }
        } else if (s.state === 'shrinking') {
            box.classList.add('shrinking');
            const t = 1 - Math.max(0, s.timer) / ph.shrink;
            s.curR = s.startR + (s.nextR - s.startR) * t; s.cx = s.startCX + (s.nx - s.startCX) * t; s.cz = s.startCZ + (s.nz - s.startCZ) * t;
            txt.textContent = `축소 중 ${Math.ceil(Math.max(0, s.timer))}초`;
            if (s.timer <= 0) {
                s.phaseIdx++;
                if (s.phaseIdx < STORM_PHASES.length) {
                    const np = STORM_PHASES[s.phaseIdx], sh = Math.max(0, s.curR - np.targetRadius) * .45, a = Math.random() * Math.PI * 2;
                    Object.assign(s, { state: 'waiting', timer: np.wait, dps: np.dps, nextR: np.targetRadius, nx: s.cx + Math.cos(a) * sh, nz: s.cz + Math.sin(a) * sh });
                } else { s.state = 'final'; txt.textContent = '최종 자기장!'; }
            }
        }
    }
    const r = Math.max(.8, s.curR);
    stormWall.position.set(s.cx, 10, s.cz); stormWall.scale.set(r, 1, r);
    nextRing.visible = s.state !== 'final'; nextRing.position.set(s.nx, .08, s.nz); nextRing.scale.set(s.nextR, s.nextR, 1);
    if (State.player && State.player.alive) $('vig-storm').style.opacity = Math.hypot(State.player.x - s.cx, State.player.z - s.cz) > s.curR ? '1' : '0';
}

const dist2D = (a, b) => (!a || !b) ? 999 : Math.hypot(a.x - b.x, a.z - b.z);
let hmTimer = null, bnrTimer = null;
function showHitmarker(kind) { const hm = $('hitmarker'); hm.className = `show hm-${kind}`; clearTimeout(hmTimer); hmTimer = setTimeout(() => hm.classList.remove('show'), 180); }
function pushFeedback(msg, kind = 'body') {
    const st = $('feedback-stack'), el = document.createElement('div');
    el.className = `cf-msg cf-${kind}`; el.textContent = msg; st.prepend(el);
    while (st.children.length > 3) st.removeChild(st.lastChild);
    setTimeout(() => el.remove(), 960);
}
function flashVig(id, ms) { $(id).style.opacity = '1'; setTimeout(() => $(id).style.opacity = '0', ms); }
function showBanner(msg, ms = 2200) { $('banner').textContent = msg; $('banner').style.opacity = '1'; clearTimeout(bnrTimer); bnrTimer = setTimeout(() => $('banner').style.opacity = '0', ms); }
function addKillFeed(txt) {
    const f = $('kill-feed'), d = document.createElement('div'); d.className = 'kill-line'; d.textContent = txt; f.prepend(d);
    while (f.children.length > 4) f.removeChild(f.lastChild); setTimeout(() => d.remove(), 6000);
}
function updateHudCounters() { $('hud-alive').textContent = `${State.units.filter(u => u.alive).length}/8`; $('hud-kills').textContent = String(State.stats.kills); }

function endMatch(win) {
    State.gameState = 'ENDED'; resetInputState();
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
    const r = $('res-rank'), c = CLASS_DATA[State.selectedClass];
    r.textContent = win ? '#1 우승!' : `#${State.stats.rank} 탈락`; r.className = `res-rank ${win ? 'win' : 'lose'}`;
    $('res-sub').textContent = win ? '1인칭 던전에서 최후의 1인으로 살아남았습니다!' : '어둠 속에 쓰러졌습니다. 다시 도전하세요!';
    $('res-cls').textContent = `${c.icon} ${c.name}`;
    $('res-kills').textContent = `${State.stats.kills} 킬 / 🎯 ${State.stats.headshots}`;
    $('res-time').textContent = `${String((State.elapsed / 60) | 0).padStart(2,'0')}:${String((State.elapsed % 60) | 0).padStart(2,'0')}`;
    $('res-dmg').textContent = String(State.stats.dmg);
    $('result-modal').classList.add('open');
}

function returnToLobby() {
    resetInputState(); clearMatchEntities(); State.gameState = 'LOBBY';
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
    $('result-modal').classList.remove('open'); $('hud-layer').style.display = 'none';
    $('lobby-screen').style.display = 'flex'; $('lobby-screen').style.pointerEvents = 'auto';
}
