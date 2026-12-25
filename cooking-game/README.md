# 둘이서 한 주방 🍳

폰 두 대의 브라우저로 접속해 함께 요리하는 부부 협동 게임입니다. 설치도 로그인도 없습니다.

> **왜 `cooking-game/` 폴더인가요?**
> 저장소 루트에는 이미 다른 게임(칼퇴 서바이벌: `index.html`, `game.js`, `style.css`)과 `game-2/`(완전범죄)가 있습니다.
> 기존 파일을 건드리지 않으려고 별도 폴더에 만들었습니다. 빌드와 서버가 필요해 GitHub Pages가 아니라 Cloudflare에 배포합니다.

## 플레이 방법

1. 한 명이 **방 만들기** → **초대 링크 보내기**(또는 방 코드 5자리를 알려 주기)
2. 다른 한 명이 링크를 열거나 코드를 입력해 **입장**
3. 스테이지를 고르고 둘 다 **준비 완료!** 를 누르면 시작 (폰은 가로로)

| 조작 | 터치 | 키보드 |
| --- | --- | --- |
| 이동 | 화면 왼쪽 아무 데나 누르고 끌기 | WASD / 방향키 |
| 집기·놓기·썰기 등 | 오른쪽 큰 버튼 (지금 할 행동이 버튼에 표시됨) | Space / E |
| 대시 | 파란 버튼 | Shift |
| 핑 | 여기 봐! / 이거 먼저! | 1 / 2 |

- **썰기·설거지·탄 요리 살리기**는 버튼을 **꾹** 누릅니다. 같은 자리에서 둘이 함께 하면 두 배보다 더 빠릅니다.
- 재료 상자 → (도마) → (냄비·프라이팬·그릴) → 접시 → 초록색 서빙 카운터 순서입니다. 주문 카드의 작은 아이콘이 필요한 손질입니다.
- 떡볶이·라면·꼬치·크림소스는 재료를 **조리도구 하나에 모두** 넣어야 조리가 시작됩니다.
- 주문 시간이 지나도 실패가 아니라 팁만 사라집니다. 음식은 타기 전에 경고가 뜨고, 타더라도 살릴 수 있습니다.
- 별 1개만 받으면 다음 스테이지가 열립니다. **혼자 연습하기**는 서버 없이 돌아가고 기록은 기기에만 저장됩니다.
- 연결이 끊기거나 새로고침해도 같은 자리로 돌아옵니다. 그동안 라운드는 멈추고, 남은 사람은 **혼자 계속하기**를 고를 수 있습니다.

## 로컬 실행

Node.js 22.18 이상이 필요합니다.

```bash
cd cooking-game
npm ci
npm run dev
```

PC는 `http://localhost:8787`, 같은 와이파이의 폰은 `http://<PC의 IP>:8787`로 접속합니다.

| 명령 | 내용 |
| --- | --- |
| `npm test` | 게임 로직·방 상태·예측 보정 단위 테스트, 봇으로 전 스테이지 클리어 검증 |
| `npm run typecheck` | 클라이언트/서버 타입 검사 |
| `npm run build` | `dist/`에 정적 자산 생성 |
| `npm run smoke` | `npm run dev`를 켜 둔 상태에서 방 생성 → 2인 입장 → 시작 → 이탈 → 복귀 점검 |
| `node scripts/balance.ts` | 봇 점수로 별 기준 확인 |

## 배포 (Cloudflare)

`main`에 `cooking-game/` 변경이 들어오면 GitHub Actions가 테스트 후 자동 배포합니다. **처음 한 번만** 아래를 해 주세요.

### 1. Cloudflare 준비

1. <https://dash.cloudflare.com> 에서 가입/로그인합니다. (무료 요금제로 동작합니다)
2. **Workers & Pages** 메뉴를 한 번 열어 `*.workers.dev` 하위 도메인을 정합니다.
3. 같은 화면에 보이는 **Account ID**를 복사해 둡니다.

### 2. API 토큰 발급

1. 오른쪽 위 프로필 → **My Profile** → **API Tokens** → **Create Token**
2. **Edit Cloudflare Workers** 템플릿의 **Use template** 선택
3. *Account Resources*는 내 계정, *Zone Resources*는 *All zones from an account* → 내 계정으로 지정
4. **Continue to summary** → **Create Token** → 표시된 토큰을 복사 (다시 볼 수 없습니다)

### 3. GitHub 시크릿 등록

저장소 → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

| 이름 | 값 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 2단계에서 만든 토큰 |
| `CLOUDFLARE_ACCOUNT_ID` | 1단계의 Account ID |

토큰은 코드·이슈·채팅에 붙여 넣지 마세요. 노출됐다면 Cloudflare에서 바로 **Roll** 하면 됩니다.

### 4. 배포

`main`에 병합하거나, **Actions** → **요리 게임 배포 (Cloudflare)** → **Run workflow**를 누릅니다.
끝나면 로그에 나오는 `https://couple-kitchen.<내 하위 도메인>.workers.dev` 로 접속합니다.
시크릿이 없으면 배포 단계는 경고만 남기고 건너뜁니다.

내 PC에서 직접 배포할 수도 있습니다.

```bash
npx wrangler login
```

```bash
npm run deploy
```

되돌리기는 Cloudflare 대시보드의 Worker → **Deployments** → 이전 버전 **Rollback** 입니다.

## 구조

```
src/shared/   서버·클라이언트 공용 순수 로직
  data.ts       재료·조리법·레시피·스테이지(지도)
  game.ts       라운드 시뮬레이션(이동, 상호작용, 조리, 주문, 점수, 배지)
  room.ts       방 상태 기계(로비 → 카운트다운 → 플레이 ↔ 일시정지 → 결과)
  protocol.ts   메시지 형식과 검증
src/server/   Worker + Durable Object(방 1개 = 객체 1개, SQLite에 5초마다 저장)
src/client/   Canvas 2D 렌더러, 예측/보간, 터치 입력, 합성 사운드, 화면
```

- 서버가 40Hz로 시뮬레이션하고 20Hz로 스냅샷을 보냅니다. 클라이언트는 입력만 보냅니다.
- 내 캐릭터는 같은 이동 코드로 즉시 예측하고 서버 위치와의 차이를 부드럽게 보정합니다. 상대는 100ms 뒤를 보간합니다.
- 서버 검증: 방 2명 제한, 입력 형식·범위, 행동·대시·핑 쿨다운, 초당 메시지 수, 다른 출처 차단. 자리 토큰은 서버가 발급합니다.
- 아무도 없는 방은 30분 뒤 삭제됩니다.
- 혼자 연습 모드는 `room.ts`를 브라우저 안에서 그대로 실행합니다.

새 스테이지는 `data.ts`의 `STAGES`에 지도와 레시피를 추가하면 됩니다. 테스트가 모든 시설에 닿을 수 있는지, 봇이 깰 수 있는지 확인해 줍니다.

글꼴은 [Jua](https://fonts.google.com/specimen/Jua)(SIL OFL 1.1)를 함께 배포합니다.
