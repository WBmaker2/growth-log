# 🌱 GrowthLog (`growth-log`) — 기초학력·두드림학교 진단→주간 지도 누적→성장 리포트 빌더 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **1M 대용량 컨텍스트(1학기 주간 지도 메모 누적 종합) + `Code Execution`(사전·중간·사후 진단 점수 향상도·참여율 100% 검산) + `Structured Outputs`**를 결합하여, 기초학력 보충지도·두드림학교·학습지원튜터 담당 교사가 매주 짧은 지도 메모와 진단 점수만 누적해 두면 학기말에 **교육청 두드림학교 성과 보고서(`.hwpx`)와 학부모용 따뜻한 개별 성장 편지(`.hwpx`)**를 자동 완성해 주는 **Vite + React + TypeScript 기반 기초학력 지원 웹앱**입니다.
>
> * **영어 프로젝트명**: `GrowthLog`
> * **권장 프로젝트 폴더명**: `growth-log`

> [!CAUTION]
> **학습지원대상자 최고 수준 개인정보 보호(Strict Zero-PII) 원칙**
> * 기초학력 보충지도·두드림학교 대상 학생의 실명, 학번, 가정환경 특이사항, 정서·행동 진단 정보는 최고 등급의 민감 정보입니다.
> * 본 앱은 학생 명단을 브라우저 로컬 메모리(`LocalLearnerMap`)에만 보관하고 모든 API 통신은 **`학습자 A ~ H` 익명 코드**로만 수행합니다.
> * 주간 지도 메모 입력 시에도 전송 전 `piiRedactor`가 학생·보호자 실명, 연락처, 가정사 민감 키워드를 자동 탐지·차단하며, **JSON 백업 파일 내보내기 시에도 비밀번호 기반 로컬 암호화(Web Crypto AES-GCM 선택 옵션)**를 지원합니다.

---

## 1. 기획 목표 및 기초학력 지도 현장 가치

* **대상 사용자**: 기초학력 전담교사, 두드림학교 주무·지도교사, 학습지원튜터 관리 담당자, 담임교사
* **해결하는 현장 Pain Point**:
  1. **주간 지도 기록 → 학기말 성과 보고서 이중 작업**: 매주 1~2회씩 15~30회차 동안 진행한 보충지도 일지를 학기말에 다시 들춰 보며 교육청 두드림학교 정산·성과 보고서와 학생별 성장 요약서를 쓰느라 큰 행정 피로 발생.
  2. **사전·중간·사후 진단 향상도 통계 정리 부담**: 읽기·쓰기·셈하기(3Rs) 또는 교과별 기초학력 진단 점수의 향상도(점수 변화, 도달/미도달 전환율, 출석률)를 학생별·영역별로 계산하고 그래프로 넣는 작업이 번거로움.
  3. **학부모에게 전하는 낙인 없는 따뜻한 성장 소통**: "점수가 몇 점 올랐습니다" 같은 건조한 통보 대신, 매주 관찰된 작은 성취(예: 스스로 받아올림 검산 시도, 읽기 자신감 향상)를 엮어 **강점·성장 중심의 따뜻한 학부모 성장 편지(`.hwpx`)**로 전달하고 싶은 현장 니즈. *(학습지 변환기 `easy-read`와 완벽 연계)*

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ growth-log (Vite + React + TypeScript Strict Zero-PII BYOK SPA)"]
        Roster["🔐 로컬 학습자 명단 (브라우저 전용)<br/>학습자 A~H 익명 코드 ↔ 실명 (절대 API 미전송!)"]
        Diag["📈 사전·중간·사후 진단 점수 & 목표 설정<br/>영역(읽기/쓰기/셈하기/국어/수학/영어) · 도달 기준선"]
        Weekly["📝 주간 1분 지도 메모 & 출석 누적 입력<br/>학습 내용 · 성취 포인트 · 막힌 부분 · 정서/태도 관찰"]
        PII["🛡️ PII 전송 전 가드 (piiRedactor.ts)<br/>메모 내 실명·연락처·민감 가정사 자동 탐지 및 차단"]
        StatEng["🧮 결정론적 성장 통계 엔진 (growthStatsEngine.ts)<br/>사전→사후 향상도(Δ) · 도달 전환율 · 출석률 100% 정확 계산"]
        Dash["📊 3-Tab 성장 트래커 & 리포트 대시보드<br/>학습자별 성장 꺾은선 차트 · 두드림 보고서 · 학부모 성장 편지"]
        Export["📦 출력 엔진<br/>두드림학교 결과 보고서 .hwpx · 개별 성장 편지 .hwpx(일괄 ZIP) · CSV"]
        DB[("💾 IndexedDB (로컬 영구 보관 + AES-GCM 선택 백업)<br/>1학기 누적 지도 메모 · 진단 점수 이력")]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 2단계 성장 종합 & 편지 생성 파이프라인"]
        S1["Stage 1: 학습자별 1학기 누적 메모 성장 서사 종합<br/>1M 컨텍스트 + tools: code_execution · thinking: medium<br/>시기별 변화(초기→중기→후기) · 핵심 강점 · 다음 학기 연계 제언"]
        S2["Stage 2: 교육청 두드림 결과보고서 & 학부모 성장 편지 생성<br/>response_format: JSON Schema · thinking: medium<br/>행정 보고체 성과 보고서 + 낙인 없는 강점 중심 학부모 편지"]
    end

    Diag --> StatEng
    Weekly --> PII --> DB
    StatEng --> S1
    DB -->|"익명(학습자 A~H) 누적 메모"| S1 --> S2 --> Dash --> Export
    Roster -.->|"학부모 성장 편지 .hwpx 출력 시에만 로컬 실명 결합"| Export
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 1학기 누적 타임라인 UI, 학습자별 성장 차트, GitHub Pages 정적 배포 |
| **스타일링 / 차트** | **Tailwind CSS v4** + `lucide-react` + SVG 꺾은선 차트 | 사전·중간·사후 점수 추이 및 도달 기준선 시각화, A4 편지/보고서 인쇄 |
| **Gemini API 연동** | **`@google/genai` (최신 Interactions API)** | `gemini-3.5-flash-lite` 1M 컨텍스트 누적 종합, `code_execution` 향상도 검산, JSON Schema |
| **보안 / 저장 / 스키마** | **Web Crypto API(AES-GCM 백업)** + **`idb`** + **Zod** | 1학기 누적 데이터 안전한 로컬 보관 및 PC 이전 시 암호화 JSON 백업/복원 |
| **`.hwpx` 출력** | **`jszip`** + 커스텀 **OWPML(KS X 6101) `.hwpx` 빌더** | 교육청 두드림학교 성과 보고서 `.hwpx` & 학부모 개별 성장 편지 `.hwpx` 일괄 ZIP |
| **테스트** | **Vitest** + **Playwright** | 향상도·도달 전환율·출석률 계산, Zero-PII 마스킹, AES-GCM 백업 복원, HWPX 검증 |

---

## 3. `gemini-3.5-flash-lite` 2단계 성장 종합 & 리포트 파이프라인

> [!IMPORTANT]
> **강점 중심 화법(Strength-Based Framing) & 사실 보존 원칙**
> * 학부모 성장 편지 생성 시 **"부족함·지진·뒤처짐·문제 행동"** 같은 낙인적 표현을 금지하고, 실제 주간 지도 메모에 근거한 **구체적 성취 순간(초기 대비 변화) + 가정에서 5분 실천할 수 있는 따뜻한 격려 팁** 중심으로 작성하도록 프롬프트 및 스키마를 설계합니다.
> * 구형 샘플링 파라미터(`temperature`, `top_p`, `top_k`)는 사용하지 않으며 `thinking_level`만 제어합니다.

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as 기초학력·두드림 교사
    participant App as growth-log 앱 (Zero-PII)
    participant S1 as Stage 1: 누적 메모 성장 종합<br/>(1M + code_execution + medium)
    participant S2 as Stage 2: 보고서 & 성장 편지<br/>(medium + JSON)

    loop 학기 중 주간 누적 (1~20주차)
        Teacher->>App: 학습자 A 주간 지도 메모(3줄) + 출석 체크 + 진단 점수 입력
        App->>App: piiRedactor 실명 차단 & IndexedDB 로컬 저장
    end
    Teacher->>App: 학기말 [🌱 성장 리포트 & 두드림 보고서 생성] 클릭
    App->>App: growthStatsEngine.ts 향상도(Δ)·도달 전환율·출석률 결정론적 산출
    App->>S1: 익명 학습자별(A~H) 진단 추이 + 20주 누적 메모(1M) + code_execution
    S1-->>App: 학습자별 초기→중기→후기 성장 변화 · 강점 · 차기 연계 제언 JSON
    App->>S2: 전체 그룹 성과 통계 + 개별 성장 서사 전달
    S2-->>App: ① 두드림학교 교육청 결과보고서 JSON + ② 학부모 개별 성장 편지 JSON
    App-->>Teacher: 3-Tab 대시보드 & 보고서/개별 성장 편지(.hwpx 일괄 ZIP) 활성화
```

```typescript
// Stage 2: 두드림학교 성과 보고서 & 강점 중심 학부모 성장 편지 생성 (thinking_level: medium)
const stage2Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `운영 프로그램: ${programConfig.programName} (${programConfig.semester})
검산 완료 전체 성과 통계: ${JSON.stringify(verifiedGroupStats)}
익명 학습자별 성장 서사(Stage 1): ${JSON.stringify(learnerGrowthNarratives)}

아래 2가지 산출물을 JSON으로 생성해줘:
1. officialReport: 교육청 제출용 두드림학교/기초학력 운영 결과보고서 (추진 개요, 영역별 도달률 향상 분석, 우수 지도 사례[익명], 차기 운영 개선안)
2. parentLetters[]: 각 익명 학습자(학습자 A~H)별 학부모 성장 편지
   - 절대 금지: '부진', '지진', '결손', '산만함' 등 부정적·낙인적 표현 사용 금지
   - 필수 포함: 주간 지도 기록에서 실제로 관찰된 구체적 성장 장면 2가지, 학기 초 대비 좋아진 점, 가정에서 칭찬해 주면 좋은 포인트 1가지 (실명 자리는 {{STUDENT_NAME}} 플레이스홀더로 표기)`,
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: growthReportsJsonSchema,
  },
  generation_config: { thinking_level: "medium" },
});
```

---

## 4. 출력 엔진 설계 & 프로젝트 디렉토리 구조 (`growth-log/`)

* **`growthHwpxBuilder.ts`** (`JSZip` + `mimetype` 무압축 `STORE`, A4 공문/편지 여백, XML 이스케이프):
  1. **`[📘 두드림학교_기초학력_운영결과보고서.hwpx]`**: 참여 인원·총 지도 시수·출석률 요약 표, **사전→사후 진단 도달률 향상 비교표(`<hp:tbl>`)**, 익명 우수 성장 사례, 차기 연계 계획 수록.
  2. **`[💌 학부모용_개별_성장편지_모음.hwpx / 개별 ZIP]`**: 브라우저 로컬에서만 `{{STUDENT_NAME}}`을 학생 실명으로 치환해 1페이지 따뜻한 성장 카드 편지로 출력.

```text
growth-log/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── growthLog.ts                # LearnerProfile, DiagnosticScore, WeeklyMemo, GrowthStats, GrowthReportPackage
    ├── schemas/
    │   └── growthSchemas.ts            # Stage 1·2 JSON Schema & Zod 검증기
    ├── services/
    │   ├── privacy/
    │   │   ├── learnerAnonymizer.ts    # 학습자 A~H 로컬 분리 & {{STUDENT_NAME}} 로컬 결합기
    │   │   ├── piiRedactor.ts          # 주간 메모 실명·연락처·가정사 민감 패턴 차단
    │   │   └── encryptedBackup.ts      # Web Crypto AES-GCM 비밀번호 암호화 JSON 백업/복원
    │   ├── stats/
    │   │   └── growthStatsEngine.ts    # 사전·중간·사후 향상도(Δ)·도달 전환율·출석률 결정론적 산출
    │   ├── gemini/
    │   │   ├── geminiClient.ts
    │   │   └── growthReportPipeline.ts # Stage 1 누적 종합(1M+code_execution) → Stage 2 보고서·성장편지
    │   ├── export/
    │   │   ├── growthHwpxBuilder.ts    # 두드림 보고서 & 개별 성장 편지 .hwpx/ZIP 빌더 (mimetype STORE)
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, report/letterSectionXml.ts
    │   └── storage/
    │       └── growthDb.ts             # IndexedDB 학기 누적 저장소
    ├── hooks/
    │   └── useGrowthTracker.ts
    ├── components/
    │   ├── LearnerSidebar.tsx          # 학습자 A~H(로컬 실명 토글) 선택 & 도달 배지
    │   ├── WeeklyMemoInputCard.tsx     # 1분 주간 메모 + 출석 + PII 실시간 경고
    │   └── tabs/
    │       ├── GrowthChartTab.tsx      # 사전·중간·사후 꺾은선 성장 차트
    │       ├── OfficialReportTab.tsx   # 두드림학교 결과보고서 편집 & .hwpx
    │       └── ParentLetterTab.tsx     # 강점 중심 개별 성장 편지 미리보기 & 일괄 ZIP
    └── __tests__/
        ├── growthStatsEngine.test.ts   # 향상도, 도달 전환율, 출석률 100% 정확도 테스트
        ├── encryptedBackup.test.ts     # AES-GCM 암호화 백업·복원 라운드트립 테스트
        ├── piiRedactor.test.ts         # 메모 내 실명·연락처 차단 테스트
        └── growthHwpxBuilder.test.ts   # 보고서·편지 .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
```

---

## 5. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>익명 명단 · PII 가드 &<br/>IndexedDB/암호화 백업"] --> P2["Phase 2<br/>주간 메모 누적 UI &<br/>성장 통계·꺾은선 차트"]
    P2 --> P3["Phase 3<br/>Stage 1·2 1M 성장 종합 &<br/>보고서·성장 편지 생성"]
    P3 --> P4["Phase 4<br/>두드림 보고서 &<br/>성장 편지 .hwpx/ZIP"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `growthStatsEngine`: 8명 중 미도달 8명 → 사후 도달 6명 전환 시 `도달 전환율 75.0%`, 평균 향상 점수 정확 산출 검증.
  * `encryptedBackup`: 잘못된 비밀번호로 복호화 시도 시 안전하게 거부되고, 올바른 비밀번호 시 100% 원본 복원 검증.
  * `growthHwpxBuilder`: `mimetype` 무압축 최우선 배치 및 `{{STUDENT_NAME}}` 치환 누락 0건 검증.
* **수동 실사용 검증**: 가상 학습자 5명 × 12주 누적 메모 + 사전/사후 점수를 입력해 ① 학부모 성장 편지에 부정적 낙인 표현이 없는지, ② 한컴 한글에서 두드림 결과보고서와 개별 성장 편지 `.hwpx`가 깔끔하게 열리는지 확인.
