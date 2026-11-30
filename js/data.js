/* =========================================================================
   밸런스 상수, 스킬 DB, 5개 직업 데이터 & 전역 상태 (v0.6.0)
   ========================================================================= */
const HIT_MULT = { head: 1.5, body: 1.0, limb: 0.7 };
const HIT_LBL = { head: 'HEAD', body: 'BODY', limb: 'LIMB' };
const BARE_DMG = 6, BARE_CD = 0.70, BARE_RANGE = 2.6;
const ARENA_RADIUS = 72, EYE_HEIGHT = 1.70, SPEED_TO_WORLD = 0.0417; // v0.6.0: 0.0595 -> 0.0417 (-30%)

const SKILL_DB = {
    sprint: { id:'sprint', name:'질주', icon:'💨', cooldown:10, duration:4, maxCharges:1, tag:'이속+35% · 10초', desc:'4초간 이동속도가 35% 증가합니다.' },
    second_wind: { id:'second_wind', name:'세컨드 윈드', icon:'💚', cooldown:18, duration:5, maxCharges:1, tag:'HP 50% 회복 · 18초', desc:'5초간 최대 체력의 50%(75 HP)를 지속 회복합니다.' },
    magic_missile: { id:'magic_missile', name:'매직 미사일', icon:'✨', cooldown:11, count:8, interval:0.25, duration:2.00, projSpeed:16.8, damage:8, maxCharges:1, tag:'발당8 · 0.25초간격', tagCyan:true, desc:'8발(개당 8)을 0.25초 간격(총 2.00초, 탄속 16.8 u/s) 연사. 시전 중 방향 전환 가능, 이동 시 즉시 취소!' },
    fireball: { id:'fireball', name:'파이어볼', icon:'🔥', cooldown:9, directDamage:24, splashDamage:14, aoeRadius:5.5, maxCharges:1, tag:'직격24/폭발14 · 9초', desc:'화염구를 발사해 직격 24 + 주변 폭발 14(반경 5.5) 피해를 입힙니다.' },
    quickshot: { id:'quickshot', name:'퀵샷', icon:'🏹', cooldown:9, count:3, interval:0.11, damage:12, maxCharges:1, tag:'대기형 3연사(12×3)', tagAmb:true, desc:'즉발이 아닌 [퀵샷 준비] 태세 진입! 잔탄 3발 이하(0~3발)면 장전 취소 후 즉시 3발 충전. 다음 공격 시 0.11초 간격 3연사(발당 12) 후 쿨타임 시작.' },
    rapid_fire: { id:'rapid_fire', name:'속사', icon:'⚡', cooldown:12, duration:5, maxCharges:1, tag:'공속+50% · 12초', desc:'5초간 공격속도가 50% 증가(0.80→1.20회/초)합니다.' },
    hide: { id:'hide', name:'은신', icon:'👤', cooldown:10, recastDelay:0.9, duration:4, maxCharges:2, tag:'2회 충전 · 10초', desc:'최대 2회 충전. 4초간 투명화되며 적 AI 어그로가 해제됩니다. (공격 시 해제)' },
    ambush: { id:'ambush', name:'기습 공격', icon:'🗡️', cooldown:9, duration:5, maxCharges:1, tag:'다음공격+50% · 9초', desc:'다음 공격 적중 시 추가 피해 +50%를 입힙니다.' },
    rage: { id:'rage', name:'격노', icon:'💢', cooldown:12, duration:5, maxCharges:1, tag:'이속+25/공+30/피격+10%', desc:'5초간 이속 +25%, 공격력 +30% 증가, 내가 받는 피해 +10% 증가.' },
    achilles_strike: { id:'achilles_strike', name:'아킬레스 절단', icon:'🪓', cooldown:10, duration:6, maxCharges:1, tag:'2초 40% 둔화 · 10초', desc:'다음 타격 적중 시 대상의 이동속도를 2초간 40% 감소시킵니다.' }
};

const CLASS_DATA = {
    fighter: {
        id:'fighter', name:'파이터', icon:'🛡️', color:0x8da0b8, accent:0xd9b166,
        hp:150, moveSpeed:125, weaponPenalty:40, weaponName:'검과 방패',
        attackSpeed:0.625, attackCooldown:1.60, attackType:'melee', attackIcon:'⚔️', attackDamage:21, attackRange:3.9,
        hasBlock:true, hasCrossbow:true, crossbowDamage:16, crossbowSpeed:48, crossbowRange:44, crossbowReload:2.0,
        skills:['sprint','second_wind'],
        desc:'쿨타임 없는 전방 120° 방패 방어(성공 시 1초 공속 +80%)와 2번 무기 석궁(피해 16, 2초 장전). 무기 장착 시 이속 -40.'
    },
    wizard: {
        id:'wizard', name:'마법사', icon:'🧙', color:0x3b58c8, accent:0x70d6ff,
        hp:90, moveSpeed:140, weaponPenalty:30, weaponName:'마법 지팡이',
        attackSpeed:0.50, attackCooldown:2.00, attackType:'ranged', attackIcon:'🔮', attackDamage:16, attackRange:38, projSpeed:30,
        skills:['magic_missile','fireball'],
        desc:'방향 전환 가능한 매직 미사일(8발×8, 이동 시 취소)과 광역 파이어볼(24/14). 지팡이 장착 시 이속 -30.'
    },
    ranger: {
        id:'ranger', name:'레인저', icon:'🏹', color:0x357a4a, accent:0xa4d65e,
        hp:90, moveSpeed:140, weaponPenalty:35, weaponName:'장궁',
        attackSpeed:0.80, attackCooldown:1.25, attackType:'ranged', attackIcon:'🏹', attackDamage:18, attackRange:48, projSpeed:44,
        hasQuiver:true, maxAmmo:8, bowReload:1.5, skills:['quickshot','rapid_fire'],
        desc:'8발 탄창(1.5초 장전) & 대기형 퀵샷(3발 이하 즉시 충전, 3연사 12×3). 슬림 활 뷰모델로 넓은 시야 확보.'
    },
    rogue: {
        id:'rogue', name:'로그', icon:'🗡️', color:0x322b3d, accent:0xb666f0,
        hp:100, moveSpeed:150, weaponPenalty:25, weaponName:'쌍단검',
        attackSpeed:1.00, attackCooldown:1.00, attackType:'melee', attackIcon:'🗡️', attackDamage:16, attackRange:3.3,
        skills:['hide','ambush'],
        desc:'최고 기본 이속(150)과 적은 무기 패널티(-25). 은신 2회 충전과 기습 공격(+50%)의 암살자.'
    },
    barbarian: {
        id:'barbarian', name:'바바리안', icon:'🪓', color:0x9c3329, accent:0xf29f4b,
        hp:150, moveSpeed:125, weaponPenalty:50, weaponName:'양손도끼',
        attackSpeed:0.40, attackCooldown:2.50, attackType:'melee', attackIcon:'🪓', attackDamage:29, attackRange:4.4,
        skills:['rage','achilles_strike'],
        desc:'강력한 양손도끼(기본 29, 헤드 44). 무기 이속 -50으로 무거워 맨손(125) 추격 후 도끼 전환이 핵심.'
    }
};

const CLASS_ORDER = ['fighter','wizard','ranger','rogue','barbarian'];
const BOT_NAMES = ['철갑기사','화염술사','숲의사수','그림자칼날','광전사','심연추적자','던전약탈자'];
const STORM_PHASES = [
    { wait:18, shrink:24, targetRadius:50, dps:3, label:'1단계' },
    { wait:15, shrink:22, targetRadius:30, dps:6, label:'2단계' },
    { wait:12, shrink:18, targetRadius:12, dps:9, label:'3단계' },
    { wait:10, shrink:16, targetRadius:1.5, dps:13, label:'최종' }
];
const SENS_LIST = [
    { label:'느림', touch:0.0038, mouse:0.0018 },
    { label:'보통', touch:0.0056, mouse:0.0025 },
    { label:'빠름', touch:0.0078, mouse:0.0035 }
];

// 전역 상태 & 입력 초기화
const $ = id => document.getElementById(id);
const State = {
    selectedClass: 'fighter', gameState: 'LOBBY', sensIdx: 1, elapsed: 0, lastTime: 0,
    units: [], player: null, projectiles: [], vfx: [], obstacles: [], obstacleMeshes: [], torches: [], storm: null,
    stats: { kills: 0, headshots: 0, dmg: 0, rank: 8 },
    input: {
        keys: {}, joyActive: false, joyTouchId: null, joyVec: { x: 0, y: 0 },
        lookTouchId: null, lookLastX: 0, lookLastY: 0,
        mouseDragging: false, mouseLastX: 0, mouseLastY: 0,
        attackHeld: false, blockHeld: false, pointerLocked: false
    }
};

function resetInputState() {
    const i = State.input;
    i.keys = {}; i.joyActive = false; i.joyTouchId = null; i.joyVec.x = 0; i.joyVec.y = 0;
    i.lookTouchId = null; i.mouseDragging = false; i.attackHeld = false; i.blockHeld = false;
    $('joy-knob').style.transform = 'translate(0px,0px)';
    $('btn-attack').classList.remove('pressed', 'qs-ready-atk');
    $('btn-block').classList.remove('pressed', 'block-on');
    $('crosshair').classList.remove('qs-ready');
}
