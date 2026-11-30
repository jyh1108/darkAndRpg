# ⚔️ 다크 던전 로얄 v0.6.0 (Dark Dungeon Royale)

Three.js 기반 3D 1인칭 모바일 & PC 배틀로얄 웹 게임 (8인).  
별도의 빌드 과정 없이 **GitHub Pages**에서 바로 실행할 수 있도록 정적 파일 구조로 분리되어 있습니다.

## 📁 프로젝트 구조

```text
├── index.html        # 메인 HTML 진입점
├── .nojekyll         # GitHub Pages 정적 배포 설정
├── .gitignore        # 불필요한 OS/편집기 파일 제외
├── README.md         # 프로젝트 설명 및 배포 가이드
├── css/
│   └── style.css     # 전체 UI/HUD/모바일 반응형 스타일
└── js/
    ├── sfx.js        # Web Audio API 프로시저럴 사운드
    ├── data.js       # 직업/스킬 데이터, 밸런스 상수, 전역 상태
    ├── world.js      # Three.js 씬, 던전 맵, 자기장, 1인칭 뷰모델, 3D 적 모델
    ├── combat.js     # 유닛 생성, 무기 전환, 스킬, 전투, 투사체, VFX
    ├── ai.js         # AI 봇 전투·이동·자기장 회피 로직
    ├── game.js       # 메인 업데이트 루프, 카메라, HUD, 미니맵, 충돌, 자기장
    └── ui.js         # 로비 화면, 패치노트, 모바일/PC 입력 바인딩, 부트스트랩
```

## 🚀 GitHub Pages로 바로 실행하는 방법

1. GitHub에서 새 저장소(Repository)를 생성합니다. (Public 권장)
2. 압축을 푼 폴더 안의 모든 파일(`index.html`, `css/`, `js/`, `.nojekyll`, `README.md` 등)을 저장소 최상위(root)에 업로드(또는 `git push`)합니다.
3. 저장소 상단 메뉴에서 **Settings → Pages**로 이동합니다.
4. **Build and deployment → Source**를 `Deploy from a branch`로 두고, Branch를 `main` / `/(root)`로 선택한 뒤 **Save**를 누릅니다.
5. 1~2분 뒤 상단에 표시되는 `https://<유저명>.github.io/<저장소명>/` 링크로 접속하면 PC와 모바일 모두에서 바로 플레이할 수 있습니다.

## 🎮 조작 방법

- **PC:** 화면 클릭(시점 잠금) · `WASD` 이동(후진 -30%) · 좌클릭/`Space` 공격 · 우클릭 방어 · `Q`/`E` 스킬 · `R` 장전/석궁 스왑 · `X`/`3` 맨손 전환
- **모바일:** 좌측 가상 조이스틱 이동 · 우측 화면 드래그 시점 회전 · 우측 하단 액션 버튼 터치
