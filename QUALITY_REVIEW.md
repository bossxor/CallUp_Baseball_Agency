# 콜업 야구 에이전시 | 사용자 관점 검수

기준: 기본 브랜치 main · [337cda0c](https://github.com/bossxor/CallUp_Baseball_Agency/commit/337cda0c80f4641b748b4d547c9ed00285bd6b95) · 2026-12-19

## 먼저 고칠 것: 손상된 저장본을 보관해도 다시 시작할 길이 없음

**P1 · 웹 시제품에서 재현.** 시작 시 저장을 읽지 못하면 “원본을 파일로 보관한 뒤 새로 시작”하라고 안내한다. 하지만 손상 모드에서는 사무실 열기가 비활성화되고, 보관 버튼은 파일 다운로드만 요청할 뿐 모드를 해제하지 않는다. 재접속해도 같은 저장을 다시 읽는다. 정상 저장을 임의로 지우면 안 된다. [초기 상태](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/src/main.ts#L23-L34) · [시작 화면](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/src/main.ts#L373-L381) · [보관 동작](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/src/main.ts#L508-L517)

- 재현 절차: 별도 테스트 브라우저 프로필에서 읽을 수 없는 합성 저장본으로 시작 → 원본 보관 선택 → 사무실 다시 열기 가능 여부 확인. **완료 기준:** 보관 후 별도 확인을 거쳐 새 게임을 시작할 수 있고, 취소하면 원본이 바뀌지 않는다.
- **P2 · 웹과 APK 설명 분리.** README는 개인 PC 경로와 APK 포크부터 안내하고, 브랜치 표에는 과거 main 커밋이 적혀 있으며, 이후 실행법은 PC 작업본 기준이라고 적는다. 반면 이 커밋의 웹 진입점은 dist/main.js를 불러온다. “웹 시제품: 설치→테스트→로컬 주소”, “APK 포크: 별도 작업선”으로 분리하고 테스트가 어느 쪽을 보장하는지 표시하자. [현재 안내](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/README.md#L23-L65) · [웹 진입점](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/index.html#L6-L13) · [테스트 명령](https://github.com/bossxor/CallUp_Baseball_Agency/blob/337cda0c80f4641b748b4d547c9ed00285bd6b95/package.json#L6-L12)

## 이번 검증과 한계

Node 24.24.0, 임시 복사본에서 `npm ci --ignore-scripts --no-audit --no-fund && npm test` 실행. lockfile의 TypeScript 5.9.3으로 빌드 및 게임 엔진 **17/17 통과**. 선수 계약, 중복 수수료 방지, 주차 진행과 정상 저장 복원이 포함된다. 이는 타이틀 화면의 손상 복구·APK 실행 검사가 아니다. 추가 검증: Python의 ThreadingHTTPServer를 127.0.0.1에 띄우고 Playwright Chromium(390×844)으로 외부 요청을 차단한 상태에서 재현했다. 정상 저장은 새로고침 뒤 이어하기가 표시됐다. 합성 손상 저장에서는 callup-save-recovery.json 다운로드가 발생했지만 사무실 열기는 비활성 상태였고, 다시 새로고침해도 그대로였다. APK 설치·실기 미실행.

### 2026-12-20 · 사무실 개설과 저장 권한 (기준 e7cb86f)
- 첫 저장이 실패한 뒤 입력한 에이전시 이름이 기본값으로 바뀌었다. 이제 이름과 편집 위치를 유지해 같은 값으로 다시 시도할 수 있다.
- 저장소 읽기 자체가 막힌 경우 손상 파일로 오인하지 않고 권한 확인 후 다시 열기를 제공한다. 내용을 읽지 못한 저장소에 새 저장을 쓰지 않는다.
- 수정 전 합성 쓰기 실패로 이름 초기화를 Chromium에서 재현. 수정 후 320/1440px에서 재입력 없이 재시도, 이어하기, 소개서와 복귀를 확인. 읽기 차단 상황도 별도로 확인. 기존 단위 테스트 19개 통과. 실제 계정·외부 서버·Android 앱은 사용하지 않았다.
