/* =========================================================================
   Three.js 씬, 던전 맵, 자기장, 1인칭 뷰모델 & 3D 적 모델
   ========================================================================= */
let scene, camera, renderer, raycaster, stormWall, nextRing, vmRig = null;
const worldUiEl = $('world-ui'), miniCanvas = $('minimap'), miniCtx = miniCanvas.getContext('2d');

function makeStoneTex(bg, line, rep = 22) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
        const off = (r % 2) * 32;
        for (let col = -1; col <= 4; col++) {
            const x = col * 64 + off, y = r * 64, sh = 18 + ((Math.random() * 18) | 0);
            g.fillStyle = `rgba(${sh+14},${sh+10},${sh+18},.55)`; g.fillRect(x + 2, y + 2, 60, 60);
            g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, 62, 62);
        }
    }
    for (let i = 0; i < 280; i++) {
        g.fillStyle = Math.random() > .5 ? 'rgba(255,245,230,.08)' : 'rgba(0,0,0,.14)';
        g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rep, rep);
    return tex;
}

function initThree() {
    const canvas = $('three-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0812);
    scene.fog = new THREE.FogExp2(0x0d0915, 0.014);

    // v0.6.0: 시야각 FOV 88로 확대
    camera = new THREE.PerspectiveCamera(88, window.innerWidth / window.innerHeight, 0.08, 180);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    raycaster = new THREE.Raycaster();

    scene.add(new THREE.AmbientLight(0x6b6188, 0.88), new THREE.HemisphereLight(0x8e83ad, 0x1b151e, 0.54));
    const sun = new THREE.DirectionalLight(0xe8d2ad, 0.72);
    sun.position.set(28, 48, 22); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75 });
    scene.add(sun);
    const vmLight = new THREE.PointLight(0xffe6c2, 0.65, 5.5); vmLight.position.set(0, 0.25, -0.32); camera.add(vmLight);

    buildArena();
    buildStormMeshes();

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function buildArena() {
    const floor = new THREE.Mesh(
        new THREE.CircleGeometry(ARENA_RADIUS + 8, 52),
        new THREE.MeshStandardMaterial({ map: makeStoneTex('#26212d', '#110e16', 26), roughness: 0.9, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

    const ceil = new THREE.Mesh(new THREE.CircleGeometry(ARENA_RADIUS + 10, 32), new THREE.MeshBasicMaterial({ color: 0x120d1b, side: THREE.BackSide }));
    ceil.rotation.x = -Math.PI / 2; ceil.position.y = 18; scene.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({ map: makeStoneTex('#312a3a', '#141019', 2), roughness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x4d435a, roughness: 0.8 });

    const segs = 28;
    for (let i = 0; i < segs; i++) {
        const a = ((i + 0.5) / segs) * Math.PI * 2, len = 2 * (ARENA_RADIUS + 1.5) * Math.sin(Math.PI / segs) + 0.9;
        const w = new THREE.Mesh(new THREE.BoxGeometry(len, 18, 2.8), wallMat);
        w.position.set(Math.cos(a) * (ARENA_RADIUS + 1.5), 9, Math.sin(a) * (ARENA_RADIUS + 1.5));
        w.rotation.y = -a + Math.PI / 2; scene.add(w); State.obstacleMeshes.push(w);
    }

    State.obstacles = [];
    const addPillar = (x, z, r = 2.2) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .92, r, 18, 8), wallMat);
        m.position.set(x, 9, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.16, 0.8, 8), trimMat);
        b.position.set(x, 0.4, z); scene.add(b);
        State.obstacles.push({ type: 'circle', x, z, r: r + 0.15 }); State.obstacleMeshes.push(m);
    };
    const addWall = (x, z, w, d) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), wallMat);
        m.position.set(x, 1.8, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
        const c = new THREE.Mesh(new THREE.BoxGeometry(w + .3, .34, d + .3), trimMat);
        c.position.set(x, 3.74, z); scene.add(c);
        State.obstacles.push({ type: 'box', x, z, hw: w / 2, hd: d / 2 }); State.obstacleMeshes.push(m);
    };

    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; addPillar(Math.cos(a) * 16, Math.sin(a) * 16, 2.0); }
    addWall(0, -30, 11, 2.4); addWall(0, 30, 11, 2.4); addWall(-30, 0, 2.4, 11); addWall(30, 0, 2.4, 11);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; addPillar(Math.cos(a) * 46, Math.sin(a) * 46, 2.3); }

    State.torches = [];
    [[0,0],[24,24],[-24,24],[24,-24],[-24,-24]].forEach(([x, z], idx) => {
        const g = new THREE.Group();
        const st = new THREE.Mesh(new THREE.CylinderGeometry(.5, .72, 1.5, 7), new THREE.MeshStandardMaterial({ color: 0x2a2328, metalness: .6 }));
        st.position.y = .75;
        const fl = new THREE.Mesh(new THREE.ConeGeometry(.48, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0xff8d2b }));
        fl.position.y = 1.85;
        const lt = new THREE.PointLight(0xff7d2b, idx === 0 ? 2.6 : 1.9, 32, 1.4); lt.position.y = 3.0;
        g.add(st, fl, lt); g.position.set(x, 0, z); scene.add(g);
        State.torches.push({ lt, fl, base: lt.intensity, ph: Math.random() * 10 });
        if (idx === 0) { State.obstacles.push({ type: 'circle', x: 0, z: 0, r: 0.95 }); State.obstacleMeshes.push(st); }
    });
}

function buildStormMeshes() {
    stormWall = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 20, 64, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xa026eb, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false })
    );
    stormWall.position.y = 10; scene.add(stormWall);
    const edge = new THREE.Mesh(new THREE.RingGeometry(.988, 1, 64), new THREE.MeshBasicMaterial({ color: 0xe65cff, side: THREE.DoubleSide, transparent: true, opacity: .9 }));
    edge.rotation.x = -Math.PI / 2; edge.position.y = -9.9; stormWall.add(edge);

    nextRing = new THREE.Mesh(new THREE.RingGeometry(.988, 1, 64), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, side: THREE.DoubleSide, transparent: true, opacity: .55 }));
    nextRing.rotation.x = -Math.PI / 2; nextRing.position.y = .08; scene.add(nextRing);
}

/** 1인칭 뷰모델 (슬림 YZ 평면 레인저 활 + 공용 맨손 양주먹) */
function buildViewmodel(classId) {
    if (vmRig && vmRig.root) { camera.remove(vmRig.root); dispose3D(vmRig.root); }
    const root = new THREE.Group(), weaponRoot = new THREE.Group(), bareRoot = new THREE.Group();
    const rightW = new THREE.Group(), leftW = new THREE.Group();
    weaponRoot.add(rightW, leftW); root.add(weaponRoot, bareRoot);

    const steel = new THREE.MeshStandardMaterial({ color: 0xdce5f0, roughness: .25, metalness: .85 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b166, roughness: .35, metalness: .65 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x734a26, roughness: .72 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x26212c, roughness: .8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xdfb393, roughness: .75 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: .85 });

    const makeFist = side => {
        const g = new THREE.Group();
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.11, .11, .38), glove); arm.position.set(0, -.02, .18);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(.13, .12, .15), skin);
        const kn = new THREE.Mesh(new THREE.BoxGeometry(.135, .05, .045), glove); kn.position.set(0, .025, -.06);
        g.add(arm, hand, kn); g.position.set(side * .28, -.34, -.56); g.rotation.set(.12, -side * .18, side * .12);
        return g;
    };
    const fistL = makeFist(-1), fistR = makeFist(1);
    bareRoot.add(fistL, fistR); bareRoot.visible = false;

    let swordGrp = null, shieldGrp = null, shieldGlow = null, crossbowGrp = null, boltMesh = null;
    let bowGrp = null, bowArrow = null, bowGlow = null;

    if (classId === 'fighter') {
        swordGrp = new THREE.Group();
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(.022, .026, .20, 6), dark);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(.22, .032, .045), gold); guard.position.y = .10;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(.052, .68, .02), steel); blade.position.y = .45;
        swordGrp.add(grip, guard, blade); swordGrp.position.set(.36, -.36, -.66); swordGrp.rotation.set(-.22, -.18, .12);
        rightW.add(swordGrp);

        shieldGrp = new THREE.Group();
        const plate = new THREE.Mesh(new THREE.BoxGeometry(.42, .50, .055), new THREE.MeshStandardMaterial({ color: 0x62738a, roughness: .45, metalness: .6 }));
        const trim = new THREE.Mesh(new THREE.BoxGeometry(.45, .53, .042), gold);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(.12, .24, .068), gold);
        shieldGlow = new THREE.Mesh(new THREE.BoxGeometry(.48, .56, .075), new THREE.MeshBasicMaterial({ color: 0x5ee3ff, transparent: true, opacity: 0 }));
        shieldGrp.add(trim, plate, crest, shieldGlow); shieldGrp.position.set(-.42, -.34, -.64); shieldGrp.rotation.set(.08, .42, -.06);
        leftW.add(shieldGrp);

        crossbowGrp = new THREE.Group();
        const stock = new THREE.Mesh(new THREE.BoxGeometry(.072, .088, .72), wood);
        const prod = new THREE.Mesh(new THREE.BoxGeometry(.56, .04, .055), steel); prod.position.set(0, .025, -.26);
        const str = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .34, 4), new THREE.MeshBasicMaterial({ color: 0xeee6d8 }));
        str.rotation.z = Math.PI / 2; str.position.set(0, .036, -.16);
        boltMesh = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .52, 5), new THREE.MeshStandardMaterial({ color: 0xffe49e, metalness: .5 }));
        boltMesh.rotation.x = Math.PI / 2; boltMesh.position.set(0, .058, -.16);
        crossbowGrp.add(stock, prod, str, boltMesh); crossbowGrp.position.set(.20, -.27, -.60); crossbowGrp.visible = false;
        rightW.add(crossbowGrp);
    } else if (classId === 'wizard') {
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, .96, 7), wood);
        const cry = new THREE.Mesh(new THREE.OctahedronGeometry(.095, 0), new THREE.MeshBasicMaterial({ color: 0x6be6ff })); cry.position.y = .53;
        rightW.add(staff, cry); rightW.position.set(.36, -.42, -.66); rightW.rotation.set(-.22, -.1, .08);
        leftW.add(new THREE.Mesh(new THREE.SphereGeometry(.068, 10, 10), new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: .85 })));
        leftW.position.set(-.32, -.34, -.62);
    } else if (classId === 'ranger') {
        bowGrp = new THREE.Group();
        const curve = new THREE.Mesh(new THREE.TorusGeometry(.185, .011, 6, 18, Math.PI), wood);
        curve.rotation.y = Math.PI / 2; curve.rotation.z = Math.PI / 2;
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .09, 6), dark); riser.position.set(0, 0, -.185);
        const str = new THREE.Mesh(new THREE.CylinderGeometry(.0032, .0032, .36, 4), new THREE.MeshBasicMaterial({ color: 0xf2eadc }));
        bowGlow = new THREE.Mesh(new THREE.TorusGeometry(.188, .017, 6, 18, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffb833, transparent: true, opacity: 0 }));
        bowGlow.rotation.copy(curve.rotation);

        bowArrow = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0065, .38, 5), new THREE.MeshStandardMaterial({ color: 0xe8d0a8 })); shaft.rotation.x = Math.PI / 2;
        const head = new THREE.Mesh(new THREE.ConeGeometry(.013, .05, 4), steel); head.rotation.x = -Math.PI / 2; head.position.z = -.20;
        const flt = new THREE.Mesh(new THREE.BoxGeometry(.028, .008, .055), new THREE.MeshBasicMaterial({ color: 0xd94b3b })); flt.position.z = .16;
        bowArrow.add(shaft, head, flt); bowArrow.position.set(-.018, .01, -.10);

        bowGrp.add(curve, riser, str, bowGlow, bowArrow);
        bowGrp.position.set(.34, -.26, -.44); bowGrp.rotation.set(.06, -.24, -.20);
        rightW.add(bowGrp);
    } else if (classId === 'rogue') {
        const makeDag = () => {
            const g = new THREE.Group();
            const h = new THREE.Mesh(new THREE.CylinderGeometry(.018, .02, .15, 6), dark);
            const b = new THREE.Mesh(new THREE.ConeGeometry(.032, .40, 4), steel); b.position.y = .27;
            g.add(h, b); return g;
        };
        rightW.add(makeDag()); rightW.position.set(.34, -.34, -.58); rightW.rotation.set(-.48, -.22, .16);
        leftW.add(makeDag()); leftW.position.set(-.34, -.34, -.58); leftW.rotation.set(-.48, .22, -.16);
    } else if (classId === 'barbarian') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(.026, .03, 1.05, 7), wood);
        const bL = new THREE.Mesh(new THREE.BoxGeometry(.20, .32, .03), steel); bL.position.set(-.11, .38, 0);
        const bR = new THREE.Mesh(new THREE.BoxGeometry(.20, .32, .03), steel); bR.position.set(.11, .38, 0);
        rightW.add(handle, bL, bR); rightW.position.set(.38, -.42, -.70); rightW.rotation.set(-.28, -.32, .25);
    }

    camera.add(root);
    vmRig = {
        root, weaponRoot, bareRoot, rightW, leftW, fistL, fistR, classId,
        swordGrp, shieldGrp, shieldGlow, crossbowGrp, boltMesh,
        bowGrp, bowArrow, bowGlow, blockLerp: 0, sparkTimer: 0, punchSide: 1
    };
}

/** 부위별 히트박스(Head 150% / Body 100% / Limb 70%) 3D 적 모델 */
function createEnemyModel(unitId, classId) {
    const cls = CLASS_DATA[classId], root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const mainM = new THREE.MeshStandardMaterial({ color: cls.color, roughness: .6, metalness: classId === 'fighter' ? .55 : .15 });
    const accM = new THREE.MeshStandardMaterial({ color: cls.accent, roughness: .48, metalness: .35 });
    const skinM = new THREE.MeshStandardMaterial({ color: 0xe0b596, roughness: .8 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x1e1a24, roughness: .85 });
    const steelM = new THREE.MeshStandardMaterial({ color: 0xd6dee8, roughness: .3, metalness: .85 });

    const hitMeshes = [], bodyMeshes = [];
    const tag = (mesh, part) => { mesh.userData = { unitId, hitPart: part }; mesh.castShadow = true; hitMeshes.push(mesh); bodyMeshes.push(mesh); return mesh; };

    const leftLeg = tag(new THREE.Mesh(new THREE.BoxGeometry(.28, .78, .30), darkM.clone()), 'limb'); leftLeg.position.set(-.21, .39, 0);
    const rightLeg = tag(new THREE.Mesh(new THREE.BoxGeometry(.28, .78, .30), darkM.clone()), 'limb'); rightLeg.position.set(.21, .39, 0);
    const tw = classId === 'barbarian' ? .90 : .76;
    const torso = tag(new THREE.Mesh(new THREE.BoxGeometry(tw, .88, .50), mainM.clone()), 'body'); torso.position.y = 1.20;
    body.add(leftLeg, rightLeg, torso);

    const leftArmP = new THREE.Group(); leftArmP.position.set(-(tw / 2 + .15), 1.50, 0);
    const lArm = tag(new THREE.Mesh(new THREE.BoxGeometry(.24, .72, .26), mainM.clone()), 'limb'); lArm.position.y = -.26; leftArmP.add(lArm);
    const rightArmP = new THREE.Group(); rightArmP.position.set(tw / 2 + .15, 1.50, 0);
    const rArm = tag(new THREE.Mesh(new THREE.BoxGeometry(.24, .72, .26), mainM.clone()), 'limb'); rArm.position.y = -.26; rightArmP.add(rArm);
    body.add(leftArmP, rightArmP);

    const headG = new THREE.Group(); headG.position.y = 1.88;
    headG.add(tag(new THREE.Mesh(new THREE.BoxGeometry(.48, .48, .48), (classId === 'fighter' ? mainM : (classId === 'rogue' ? darkM : skinM)).clone()), 'head'));
    body.add(headG);

    const rightWpn = new THREE.Group(), leftWpn = new THREE.Group();
    rightArmP.add(rightWpn); leftArmP.add(leftWpn);
    let eSword = null, eShield = null, eCross = null;

    if (classId === 'fighter') {
        const pl = tag(new THREE.Mesh(new THREE.BoxGeometry(.11, .24, .42), new THREE.MeshStandardMaterial({ color: 0xb82828 })), 'head'); pl.position.set(0, .34, -.04); headG.add(pl);
        eSword = new THREE.Mesh(new THREE.BoxGeometry(.09, .07, 1.25), steelM); eSword.position.set(0, -.45, .60); rightWpn.add(eSword);
        eShield = new THREE.Mesh(new THREE.BoxGeometry(.14, .84, .66), mainM.clone()); eShield.position.set(-.08, -.26, .35); leftWpn.add(eShield);
        eCross = new THREE.Mesh(new THREE.BoxGeometry(.65, .12, .75), new THREE.MeshStandardMaterial({ color: 0x6b4423 })); eCross.position.set(-.15, -.35, .48); eCross.visible = false; rightWpn.add(eCross);
    } else if (classId === 'wizard') {
        const hat = tag(new THREE.Mesh(new THREE.ConeGeometry(.42, .86, 8), mainM.clone()), 'head'); hat.position.y = .56; headG.add(hat);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.9, 6), new THREE.MeshStandardMaterial({ color: 0x5c3c24 })); st.position.set(0, -.1, .35); st.rotation.x = .25;
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), new THREE.MeshBasicMaterial({ color: 0x70e4ff })); cr.position.set(0, .85, .56);
        rightWpn.add(st, cr);
    } else if (classId === 'ranger') {
        const hd = tag(new THREE.Mesh(new THREE.ConeGeometry(.38, .52, 7), mainM.clone()), 'head'); hd.position.set(0, .36, -.04); headG.add(hd);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(.46, .045, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8a5a30 }));
        bow.position.set(0, -.25, .48); bow.rotation.y = Math.PI / 2; bow.rotation.z = -Math.PI / 2; leftWpn.add(bow);
    } else if (classId === 'rogue') {
        const sc = tag(new THREE.Mesh(new THREE.BoxGeometry(.54, .16, .52), accM.clone()), 'head'); sc.position.y = -.22; headG.add(sc);
        const dag = new THREE.Mesh(new THREE.BoxGeometry(.07, .06, .72), steelM); dag.position.set(0, -.45, .38);
        rightWpn.add(dag); leftWpn.add(dag.clone());
    } else if (classId === 'barbarian') {
        const hL = tag(new THREE.Mesh(new THREE.ConeGeometry(.09, .45, 6), new THREE.MeshStandardMaterial({ color: 0xe8dec8 })), 'head');
        hL.position.set(-.34, .28, 0); hL.rotation.z = .75;
        const hR = hL.clone(); hR.position.x = .34; hR.rotation.z = -.75; headG.add(hL, hR);
        const axe = new THREE.Mesh(new THREE.BoxGeometry(.12, .72, .60), steelM); axe.position.set(0, -.45, .96); rightWpn.add(axe);
    }

    const aura = new THREE.Mesh(new THREE.RingGeometry(.88, 1.32, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
    aura.rotation.x = -Math.PI / 2; aura.position.y = .06; root.add(aura);

    return { root, leftLeg, rightLeg, leftArmP, rightArmP, rightWpn, leftWpn, eSword, eShield, eCross, aura, hitMeshes, bodyMeshes };
}

function dispose3D(obj) {
    if (!obj) return;
    obj.traverse(ch => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) (Array.isArray(ch.material) ? ch.material : [ch.material]).forEach(m => m.dispose());
    });
}
