/* =========================================================================
   로비 UI, 패치노트, 모바일/PC 입력 바인딩 & 메인 루프 부트스트랩
   ========================================================================= */
function initLobby() {
    const grid = $('class-grid'); grid.innerHTML = '';
    CLASS_ORDER.forEach(cid => {
        const c = CLASS_DATA[cid], card = document.createElement('div');
        card.className = 'c-card'; card.dataset.cid = cid;
        card.innerHTML = `<div class="c-emblem">${c.icon}</div><div class="c-name">${c.name}</div><div class="c-mini">HP <b>${c.hp}</b> · 공 <b>${c.attackDamage}</b><br>맨손 <b>${c.moveSpeed}</b><br>무기 <span class="pen">${c.moveSpeed - c.weaponPenalty}(-${c.weaponPenalty})</span></div>`;
        card.addEventListener('click', () => selectClass(cid));
        grid.appendChild(card);
    });
    renderPatchNotes(); selectClass(State.selectedClass);
}

function selectClass(cid) {
    State.selectedClass = cid; const c = CLASS_DATA[cid];
    document.querySelectorAll('.c-card').forEach(el => el.classList.toggle('sel', el.dataset.cid === cid));
    $('d-ico').textContent = c.icon; $('d-name').textContent = c.name; $('d-desc').textContent = c.desc;
    $('d-hp').textContent = c.hp;
    $('d-spd').textContent = `${c.moveSpeed} → ${c.moveSpeed - c.weaponPenalty}`;
    $('d-spd-sub').textContent = `맨손 ${c.moveSpeed} / 무기 -${c.weaponPenalty} (후진 -30%)`;
    $('d-aspd').textContent = `${c.attackSpeed}회/초`;
    $('d-aspd-sub').textContent = `간격 ${c.attackCooldown.toFixed(2)}초`;

    const cards = [];
    if (cid === 'fighter') {
        cards.push(
            `<div class="sk-card"><div class="sk-ico">🛡️</div><div><div class="sk-head"><span class="sk-tit">1번: 검과 방패 + 상시 방어</span><span class="sk-tag cyan">피해 21 · 쿨없음</span></div><div class="sk-desc">머리 32 / 몸통 21 / 팔·다리 15. 방어 버튼/우클릭으로 전방 120° 피해 무효화, 성공 시 <b>1초 공속 +80%</b>!</div></div></div>`,
            `<div class="sk-card"><div class="sk-ico">🏹</div><div><div class="sk-head"><span class="sk-tit">2번 무기: 석궁 (R/2)</span><span class="sk-tag">피해 16 · 장전 2.0초</span></div><div class="sk-desc">머리 24 / 몸통 16 / 팔·다리 11 피해, 2초 장전. 석궁·맨손 시 방어 불가.</div></div></div>`
        );
    } else if (cid === 'ranger') {
        cards.push(`<div class="sk-card"><div class="sk-ico">🏹</div><div><div class="sk-head"><span class="sk-tit">장궁 & 8발 탄창 (R 장전)</span><span class="sk-tag amb">피해 18 · 8발/1.5초</span></div><div class="sk-desc">머리 27 / 몸통 18 / 팔·다리 13. 8발 소진 시 자동 1.5초 장전, 8발 미만 시 R/장전 버튼 수동 장전.</div></div></div>`);
    } else {
        cards.push(`<div class="sk-card"><div class="sk-ico">${c.attackIcon}</div><div><div class="sk-head"><span class="sk-tit">${c.weaponName} (${c.attackType === 'melee' ? '근접' : '원거리'})</span><span class="sk-tag">피해 ${c.attackDamage} · 이속 -${c.weaponPenalty}</span></div><div class="sk-desc">머리 ${Math.round(c.attackDamage * 1.5)} / 몸통 ${c.attackDamage} / 팔·다리 ${Math.round(c.attackDamage * .7)}. 장착 시 이속 ${c.moveSpeed - c.weaponPenalty}.</div></div></div>`);
    }
    cards.push(`<div class="sk-card"><div class="sk-ico">✊</div><div><div class="sk-head"><span class="sk-tit">맨손 전환 (X / 3 / 맨손)</span><span class="sk-tag grn">이속 ${c.moveSpeed} · 펀치 6</span></div><div class="sk-desc">무기 패널티 0으로 카이팅/추격. 주먹 펀치(기본 피해 6, 간격 0.70초).</div></div></div>`);
    c.skills.forEach((sid, i) => {
        const sk = SKILL_DB[sid], tCls = sk.tagCyan ? 'cyan' : (sk.tagAmb ? 'amb' : '');
        cards.push(`<div class="sk-card"><div class="sk-ico">${sk.icon}</div><div><div class="sk-head"><span class="sk-tit">스킬 ${i+1}: ${sk.name}</span><span class="sk-tag ${tCls}">${sk.tag}</span></div><div class="sk-desc">${sk.desc}</div></div></div>`);
    });
    $('d-skills').innerHTML = cards.join('');
}

function renderPatchNotes() {
    $('patch-list').innerHTML = `
        <div class="p-entry cur">
            <div class="p-ver"><span>v0.6.0 · 시야각 확대 · 이속/후진 감속 · 전 피해량 -20% · 코드 경량화</span><span class="p-badge">현재 버전</span></div>
            <ul class="p-list">
                <li><b>시야각 확대:</b> 1인칭 카메라 FOV를 <b>75 → 88</b>로 넓혀 모바일 세로·PC 전투 시야 대폭 개선.</li>
                <li><b>전 직업 이동속도 30% 추가 하향:</b> 월드 이동 배율 <b>0.0595 → 0.0417 (-30%)</b>.</li>
                <li><b>후진 시 추가 감속(-30%):</b> 바라보는 방향 반대(뒤로) 이동 시 비례하여 최대 <b>30% 추가 감속</b> (HUD 주황 <b>(후진)</b> 표시, AI 봇 동일 적용).</li>
                <li><b>모든 피해량 20% 감소:</b> 전 직업 평타·스킬·맨손·자기장 DPS 일괄 20% 하향.</li>
            </ul>
            <table class="p-table">
                <thead><tr><th>항목</th><th>v0.5.1</th><th>v0.6.0 (-20%)</th></tr></thead>
                <tbody>
                    <tr><td>파이터 검 / 석궁</td><td>26 / 20</td><td><b>21 / 16</b></td></tr>
                    <tr><td>마법사 평타 / 미사일 / 파이어볼</td><td>20 / 10 / 30·18</td><td><b>16 / 8 / 24·14</b></td></tr>
                    <tr><td>레인저 활 / 퀵샷</td><td>22 / 15</td><td><b>18 / 12</b></td></tr>
                    <tr><td>로그 단검 / 바바리안 도끼 / 맨손</td><td>20 / 36 / 8</td><td><b>16 / 29 / 6</b></td></tr>
                    <tr><td>자기장 DPS (1~4단계)</td><td>4 / 7 / 11 / 16</td><td><b>3 / 6 / 9 / 13</b></td></tr>
                </tbody>
            </table>
        </div>
        <div class="p-entry">
            <div class="p-ver"><span>v0.5.1 · 전 직업 이속 -30% & 매직 미사일 방향전환/이동취소</span><span class="p-badge prev">직전 버전</span></div>
            <ul class="p-list">
                <li><b>전 직업 이동속도 30% 하향:</b> 이동 배율 0.085 → 0.0595.</li>
                <li><b>매직 미사일 속도 -30% & 조작 개편:</b> 4.00발/초(0.25초 간격, 탄속 16.8 u/s), 시전 중 방향 전환 가능 및 이동 입력 시 즉시 취소.</li>
            </ul>
        </div>`;
}

// 모바일 멀티터치 & PC 입력 바인딩
function initControls() {
    $('btn-start').addEventListener('click', startMatch);
    $('btn-retry').addEventListener('click', startMatch);
    $('btn-lobby').addEventListener('click', returnToLobby);
    const pm = $('patch-modal');
    $('btn-open-patch').addEventListener('click', () => pm.classList.add('open'));
    $('btn-close-patch').addEventListener('click', () => pm.classList.remove('open'));
    pm.addEventListener('click', e => { if (e.target === pm) pm.classList.remove('open'); });
    $('btn-sfx').addEventListener('click', e => { e.target.textContent = SFX.toggle() ? '🔊' : '🔇'; });
    $('btn-sens').addEventListener('click', e => { State.sensIdx = (State.sensIdx + 1) % SENS_LIST.length; e.target.textContent = `🎯 감도:${SENS_LIST[State.sensIdx].label}`; });
    window.addEventListener('blur', resetInputState);

    // 모바일 조이스틱
    const joyZone = $('joy-zone'), joyBase = $('joy-base'), joyKnob = $('joy-knob'), maxR = 38;
    let jcx = 0, jcy = 0;
    const moveJoy = (cx, cy) => {
        const dx = cx - jcx, dy = cy - jcy, cl = Math.min(maxR, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
        const kx = Math.cos(a) * cl, ky = Math.sin(a) * cl;
        joyKnob.style.transform = `translate(${kx}px,${ky}px)`;
        State.input.joyVec.x = kx / maxR; State.input.joyVec.y = ky / maxR;
    };
    joyZone.addEventListener('touchstart', e => {
        if (State.gameState !== 'PLAYING') return;
        e.preventDefault(); SFX.unlock();
        if (State.input.joyTouchId === null && e.changedTouches.length) {
            const t = e.changedTouches[0], r = joyBase.getBoundingClientRect();
            jcx = r.left + r.width / 2; jcy = r.top + r.height / 2;
            State.input.joyTouchId = t.identifier; State.input.joyActive = true; moveJoy(t.clientX, t.clientY);
        }
    }, { passive: false });

    // 모바일 우측 화면 터치 시점 회전
    const lookZone = $('look-zone');
    lookZone.addEventListener('touchstart', e => {
        if (State.gameState !== 'PLAYING') return;
        e.preventDefault(); SFX.unlock();
        if (State.input.lookTouchId === null && e.changedTouches.length) {
            const t = e.changedTouches[0];
            State.input.lookTouchId = t.identifier; State.input.lookLastX = t.clientX; State.input.lookLastY = t.clientY;
        }
    }, { passive: false });

    window.addEventListener('touchmove', e => {
        if (State.gameState !== 'PLAYING') return;
        for (const t of e.changedTouches) {
            if (State.input.joyActive && t.identifier === State.input.joyTouchId) { e.preventDefault(); moveJoy(t.clientX, t.clientY); }
            else if (State.input.lookTouchId !== null && t.identifier === State.input.lookTouchId) {
                e.preventDefault();
                const dx = t.clientX - State.input.lookLastX, dy = t.clientY - State.input.lookLastY;
                State.input.lookLastX = t.clientX; State.input.lookLastY = t.clientY;
                const p = State.player;
                if (p && p.alive) { const s = SENS_LIST[State.sensIdx].touch; p.yaw -= dx * s; p.pitch = Math.max(-1.12, Math.min(1.12, p.pitch - dy * s)); }
            }
        }
    }, { passive: false });

    const endTouch = e => {
        for (const t of e.changedTouches) {
            if (State.input.joyActive && t.identifier === State.input.joyTouchId) {
                State.input.joyActive = false; State.input.joyTouchId = null; State.input.joyVec.x = State.input.joyVec.y = 0; joyKnob.style.transform = 'translate(0px,0px)';
            }
            if (State.input.lookTouchId !== null && t.identifier === State.input.lookTouchId) State.input.lookTouchId = null;
        }
    };
    window.addEventListener('touchend', endTouch); window.addEventListener('touchcancel', endTouch);

    // 액션 버튼
    const bindHold = (id, key, fn) => {
        const el = $(id);
        const st = e => { e.preventDefault(); e.stopPropagation(); SFX.unlock(); State.input[key] = true; el.classList.add('pressed'); if (State.gameState === 'PLAYING' && State.player) fn(State.player); };
        const en = () => { State.input[key] = false; el.classList.remove('pressed'); };
        el.addEventListener('touchstart', st, { passive: false }); el.addEventListener('touchend', en); el.addEventListener('touchcancel', en); el.addEventListener('mousedown', st);
    };
    bindHold('btn-attack', 'attackHeld', performBasicAttack);
    bindHold('btn-block', 'blockHeld', startFighterBlock);

    const bindTap = (id, fn) => {
        const el = $(id), h = e => { e.preventDefault(); e.stopPropagation(); SFX.unlock(); if (State.gameState === 'PLAYING' && State.player) fn(State.player); };
        el.addEventListener('touchstart', h, { passive: false }); el.addEventListener('mousedown', h);
    };
    bindTap('btn-sk1', p => useSkill(p, 0)); bindTap('btn-sk2', p => useSkill(p, 1));
    bindTap('btn-bare', toggleBareHands); bindTap('btn-swap', toggleFighterSwap);
    bindTap('btn-reload', p => startRangerReload(p, true));

    // PC 키보드 & 마우스
    window.addEventListener('keydown', e => {
        if (State.gameState !== 'PLAYING') return;
        State.input.keys[e.code] = true;
        const p = State.player; if (!p) return;
        if (e.code === 'KeyQ') useSkill(p, 0);
        if (e.code === 'KeyE') useSkill(p, 1);
        if (e.code === 'Digit1') setWeaponSlot(p, 0);
        if (e.code === 'Digit2') setWeaponSlot(p, 1);
        if (e.code === 'KeyX' || e.code === 'Digit3') toggleBareHands(p);
        if (e.code === 'KeyR') { if (p.cls.hasQuiver) startRangerReload(p, true); else if (p.cls.hasCrossbow) toggleFighterSwap(p); }
        if (e.code === 'Space') { e.preventDefault(); performBasicAttack(p); }
    });
    window.addEventListener('keyup', e => { State.input.keys[e.code] = false; });

    const canvas = $('three-canvas');
    const onMouseDown = e => {
        if (State.gameState !== 'PLAYING') return;
        SFX.unlock();
        if (!document.pointerLockElement && canvas.requestPointerLock) try { canvas.requestPointerLock(); } catch (err) {}
        if (e.button === 0) {
            State.input.attackHeld = true; State.input.mouseDragging = true; State.input.mouseLastX = e.clientX; State.input.mouseLastY = e.clientY;
            if (State.player) performBasicAttack(State.player);
        } else if (e.button === 2) { State.input.blockHeld = true; if (State.player) startFighterBlock(State.player); }
    };
    canvas.addEventListener('mousedown', onMouseDown); lookZone.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', e => {
        if (e.button === 0) { State.input.attackHeld = false; State.input.mouseDragging = false; $('btn-attack').classList.remove('pressed'); }
        if (e.button === 2) { State.input.blockHeld = false; $('btn-block').classList.remove('pressed'); }
    });
    document.addEventListener('pointerlockchange', () => { State.input.pointerLocked = (document.pointerLockElement === canvas); });
    window.addEventListener('mousemove', e => {
        if (State.gameState !== 'PLAYING') return;
        const p = State.player; if (!p || !p.alive) return;
        const s = SENS_LIST[State.sensIdx].mouse;
        if (State.input.pointerLocked) { p.yaw -= e.movementX * s; p.pitch = Math.max(-1.12, Math.min(1.12, p.pitch - e.movementY * s)); }
        else if (State.input.mouseDragging) {
            const dx = e.clientX - State.input.mouseLastX, dy = e.clientY - State.input.mouseLastY;
            State.input.mouseLastX = e.clientX; State.input.mouseLastY = e.clientY;
            p.yaw -= dx * s * 1.4; p.pitch = Math.max(-1.12, Math.min(1.12, p.pitch - dy * s * 1.4));
        }
    });
    window.addEventListener('contextmenu', e => e.preventDefault());
}

// 단일 영구 게임 루프
function mainLoop(now) {
    requestAnimationFrame(mainLoop);
    if (!State.lastTime) State.lastTime = now;
    const dt = Math.min(Math.max((now - State.lastTime) / 1000, 0), 0.05);
    State.lastTime = now;
    updateGame(dt);
    renderer.render(scene, camera);
}

window.onload = function () {
    try {
        initThree(); initLobby(); initControls();
        State.lastTime = performance.now();
        requestAnimationFrame(mainLoop);
    } catch (err) {
        console.error('다크 던전 로얄 v0.6.0 초기화 오류:', err);
    }
};
