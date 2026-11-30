# 온라인 불멍 (Online Bulmeong)

밤하늘 아래 타닥타닥 타오르는 모닥불을 바라보는 정적 웹사이트입니다.
기존 Netlify 사이트(`https://onlinebulmeong.netlify.app/`)의 기능과 감성은 그대로 두고,
비주얼·사운드·인터랙션을 한 단계 끌어올려 GitHub Pages에 올릴 수 있게 만든 버전입니다.

---

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 페이지 구조 · 메타태그(OG/Twitter/파비콘/테마컬러) |
| `style.css` | 글래스모피즘 컨트롤 바, 세이프 에어리어 대응, 비네트·그레인 |
| `app.js` | Canvas 렌더링 · 파티클 · Web Audio · 모든 상호작용 |
| `favicon.svg` | 불꽃 파비콘 |
| `apple-touch-icon.png` | iOS 홈 화면 아이콘 (180×180) |
| `og-image.png` | 공유 미리보기 이미지 (1200×630, 실제 화면 캡처) |

빌드 도구 없이 순수 정적 파일입니다. `index.html`을 그대로 열어도 동작합니다.

---

## 기능

- **실시간 타이머** — `00:00`부터 흐르는 불멍 시간
- **모닥불 클릭/터치** — 불꽃이 타오르고 불티가 솟아오릅니다 (열기 링 + 번쩍임)
- **🪵 장작 넣기** — 장작이 화면 밖에서 포물선을 그리며 날아와 불 위에 떨어지고, 화력이 올라갑니다
- **🌌 은하수 ON/OFF** — 성운 띠 · 별가루 · 별빛 밝기가 부드럽게 크로스페이드
- **🍡 마시멜로 굽기** — 꼬치에 꽂힌 마시멜로를 **끌어서** 불 가까이 대면 더 빨리 익습니다.
  하양 → 크림 → 골든브라운 → 살짝 탄 → 숯 단계로 색이 변하고, 말풍선이 상태를 알려 줍니다.
  버튼을 다시 누르면 새 마시멜로가 됩니다.
- **🔇/🔊 장작소리** — Web Audio로 합성한 저음 럼블 + 불규칙한 탁탁/파지직 + 밤 공기 앰비언스 (페이드 인/아웃)
- **👁️ 화면만 보기** — UI를 숨기고 불만 남깁니다. 더블클릭/더블탭(또는 `Esc`)으로 복귀

## 연출 요소

- 다층(4겹) 불꽃 + 저해상도 캔버스 업스케일 블룸
- 장작·돌멩이·숯·바닥에 반사되는 실시간 불빛 (화력에 따라 밝기 변화)
- 불티의 상승 → 냉각 → 낙하 물리, 불규칙한 열기 아지랑이, 옅은 연기
- 은하수 성운 그라데이션 + 3단 밝기 별의 반짝임 + 간헐적 유성
- 지평선의 먼 산 3겹과 침엽수 숲 실루엣 (원근 안개)
- `prefers-reduced-motion` 사용자는 파티클 밀도·흔들림이 줄어듭니다

## 반응형

- 데스크탑 · 태블릿 · 모바일(390×844) 확인 완료
- iPhone 세이프 에어리어(`env(safe-area-inset-*)`) 대응, 가로 모드 대응
- `touch-action: none` + Pointer Events로 터치 드래그 지원

---

## GitHub Pages 배포

- 저장소: `https://github.com/555555788888/onlinebulmeong`
- 사이트: **`https://555555788888.github.io/onlinebulmeong/`**
- `main`과 `gh-pages` 두 브랜치에 같은 내용이 올라가 있고, Pages는 `gh-pages / (root)` 소스로 동작합니다.
- 이 폴더를 그대로 저장소 루트로 올리면 됩니다.
  ```bash
  git remote add origin https://github.com/555555788888/onlinebulmeong.git
  git push -u origin main && git push -u origin HEAD:gh-pages
  ```

### OG 이미지 주소

공유 미리보기는 절대 주소만 읽으므로 `index.html`의 OG 이미지는 배포 주소로 넣어 두었습니다.

```html
<meta property="og:image" content="https://555555788888.github.io/onlinebulmeong/og-image.png" />
<meta name="twitter:image" content="https://555555788888.github.io/onlinebulmeong/og-image.png" />
```

---

## 브라우저 지원

Chrome · Edge · Safari · Firefox 최신 버전 기준입니다.
`CanvasRenderingContext2D.roundRect`가 없는 구형 브라우저를 위해 폴리필이 들어 있습니다.
