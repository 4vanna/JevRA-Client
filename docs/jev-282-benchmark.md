# JEV-282 HR 목록 로딩 벤치마크

기준은 develop의 `1cca0640dc58c7ce80b4215494bec6a5d182e71e`다. 두 프로덕션 빌드를 같은 Chrome으로 실행하고 각 화면의 탐색 시작부터 첫 목록 행이 DOM에 들어올 때까지 잰다. 빌드별·화면별로 새 브라우저 컨텍스트에서 다섯 번 실행한다.

## 재현

Node.js 26과 로컬 Chrome을 사용한다. 저장소 루트에서 기준 소스를 임시 폴더에 풀고 두 빌드의 API 주소를 로컬의 같은 출처로 맞춘다.

```sh
baseline_dir=$(mktemp -d)
benchmark_deps=$(mktemp -d)
git archive 1cca0640dc58c7ce80b4215494bec6a5d182e71e web | tar xf - -C "$baseline_dir"
npm --prefix "$baseline_dir/web" ci
npm --prefix web ci
VITE_API_BASE_URL=/ npm --prefix "$baseline_dir/web" run build
VITE_API_BASE_URL=/ npm --prefix web run build
npm install --prefix "$benchmark_deps" --no-save playwright-core@1.65.2
```

별도 터미널 두 곳에서 실행한다. 아래 브라우저 명령에는 위에서 만든 임시 폴더 경로를 사용한다.

```sh
npm --prefix "$baseline_dir/web" run preview -- --host 127.0.0.1 --port 45146 --strictPort
npm --prefix web run preview -- --host 127.0.0.1 --port 45246 --strictPort
```

```sh
CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  NODE_PATH="$benchmark_deps/node_modules" \
  node web/scripts/benchmark-hr-lists.mjs http://127.0.0.1:45146 http://127.0.0.1:45246
```

브라우저 요청을 가로채는 로컬 픽스처에는 경력 파일 305개(서버 페이지 4개)와 검토 묶음 23개가 들어 있다. 경력 파일 목록은 페이지마다 180 ms, 파일 상세는 450 ms, 검토 묶음은 120 ms, 나머지 API는 20 ms를 적용한다. 외부 Pretendard 요청은 100 ms 후 빈 스타일시트로 응답하며 기타 외부 요청은 차단한다. 실제 서버 및 CDN 지연은 측정하지 않았다.

스크립트는 목록 요청 페이지와 파일 상세 ID, 폰트 요청의 출처를 검증한다. 후보 빌드에서 페이지 전환 시 조회 취소, 브라우저 뒤로 가기, 폴링, 상세 재시도, 검토 페이지 이동·선택 복원, 요약 403 시 파일별 검토, HR 권한 제한도 확인한다.

## 측정 결과

Chrome 158.0.8127.108에서 다섯 번 측정한 중앙값이다. 파일 상세 요청은 첫 목록을 열고 네트워크가 안정될 때까지 센다.

| 화면 | develop | 후보 빌드 | 파일 상세 요청 |
| --- | ---: | ---: | ---: |
| 경력 처리 현황 | 1,649 ms | 590 ms | 49 → 8 |
| 정규화 검토 | 1,636 ms | 379 ms | 48 → 0 |

두 빌드 모두 경력 파일 목록 페이지를 네 번 요청했다. 표준 → 그래프 → 표준 이동에서 고객사 표준 요청은 2회에서 1회로 줄었다. 두 화면에서 외부 Pretendard 스타일시트 요청은 1회에서 0회로 줄었고 후보 빌드는 앱의 WOFF2를 1회 요청했다.

서버 경력 파일 목록에 검토 대기 건수와 실패 사유가 포함되면 활성 페이지에서 추가로 조회하는 상세 요청도 줄일 수 있다.

## 폰트 출처

Pretendard Variable WOFF2는 upstream v1.3.9 배포 파일이다. SHA-256은 `9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4`다. 앱 배포 파일에는 SIL Open Font License 1.1 전문이 포함된다. [Pretendard v1.3.9](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9) · [라이선스](../web/public/fonts/Pretendard-OFL.txt)
