# 혼자 살아남기: 마지막 동네

무너진 동네에서 혼자 털고, 숨고, 막고, 버티는 1인용 탑다운 2.5D 생존 게임입니다. 서버·외부 CDN·이미지 파일 없이 정적 파일만으로 돌아갑니다. 지형·건물·인물·소리는 모두 실행할 때 코드로 만듭니다.

## 조작

| 동작 | PC | 모바일 |
| --- | --- | --- |
| 이동 | WASD / 방향키 | 화면 왼쪽을 끌기 |
| 조준·공격 | 마우스 / 왼쪽 클릭 | **공격** (가까운 적 자동 조준) |
| 밀치기·붙잡힘 탈출 | Space / 오른쪽 클릭 | **밀치기** |
| 달리기 / 은신 | Shift / C | **달리기** / **은신** |
| 수색·줍기·문·잠 | E | **줍기** 또는 화면의 글자 |
| 손전등 / 재장전 | F / R | **손전등** / **장전** |
| 문에 판자 박기 | B (닫힌 문 앞, 판자 1 + 못 2) | **막기** |
| 가방·제작 / 지도 | I·Tab / M | **가방** |
| 핫바 / 일시정지 | 1–5 / Esc | 칸 누르기 / ⏸ |

바닥에 퍼지는 링이 소리가 닿는 범위이고, 그 안의 좀비는 모두 듣습니다. 죽으면 저장은 지워지고 기록만 남습니다.

## 개발

설치할 패키지가 없습니다. Node 22 이상이면 됩니다.

```bash
npm start            # http://localhost:8080
npm run build        # 정적 파일·배포 설정 점검 (산출물 없음)
npm test             # 지도·규칙·무작위 입력 테스트
npm run test:e2e     # 헤드리스 Chromium 통합 테스트 (playwright가 있는 환경)
```

| 파일 | 내용 |
| --- | --- |
| `public/js/world.js` | 지도·건물·가구·길찾기 |
| `public/js/items.js` | 아이템·제작·루팅표 |
| `public/js/game.js` | 규칙 전체 (DOM·WebGL 없음) |
| `public/js/mesh.js`, `human.js` | 건물·소품·인물 형상 |
| `public/js/render.js`, `shaders.js` | WebGL2 렌더링 |
| `public/js/ui.js`, `input.js`, `audio.js`, `main.js` | 화면·입력·소리·루프와 저장 |

주소에 `?test`를 붙이면 테스트용 `window.__t`가 열립니다. `?q=low|mid|high`로 그래픽 품질을 정할 수 있습니다.

## 배포 (Cloudflare Workers Builds)

| 항목 | 값 |
| --- | --- |
| Worker 이름 | `last-neighborhood` |
| 프로덕션 브랜치 | `main` |
| Root directory | `survival-game` |
| Build command | 비워 둠 (점검까지 하려면 `npm run build`) |
| Deploy command | `npx wrangler deploy` |
| 빌드 변수·시크릿 | 없음 |

계정의 workers.dev 하위 도메인이 `adskfauri`이면 주소는 <https://last-neighborhood.adskfauri.workers.dev> 입니다.
