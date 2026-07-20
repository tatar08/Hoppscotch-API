# แนวทางปรับปรุง Hoppscotch API

เอกสารนี้เป็นข้อเสนอสำหรับพัฒนา repository `tatar08/Hoppscotch-API` ให้ทันสมัย ปลอดภัย ดูแลง่าย และรองรับการขยายตัวในอนาคต โดยอ้างอิง source เวอร์ชันปัจจุบัน `2026.6.1` และสภาพแวดล้อม self-hosted ที่ใช้ Docker Compose

## สรุปสำหรับตัดสินใจ

สิ่งที่ควรทำก่อนเพิ่มฟีเจอร์ใหม่คือทำให้ระบบ **ไม่ทำข้อมูลหาย**, **ตั้งค่า production ได้อย่างปลอดภัย** และ **ตรวจคุณภาพทุก commit อัตโนมัติ**

ลำดับที่แนะนำ:

| Priority | งาน | ผลลัพธ์หลัก | Effort |
| --- | --- | --- | --- |
| P0 | PostgreSQL persistence และ backup/restore | ป้องกันข้อมูลหายเมื่อ recreate container | S-M |
| P0 | Secure bootstrap และ config validation | ลดการตั้งค่าผิดและเลิกใช้ default secrets | M |
| P0 | CI/CD และ software supply-chain security | ทุก PR ผ่าน lint/test/build/security gate | M |
| P0 | Versioning และ upstream sync strategy | อัปเดต Hoppscotch ได้โดยไม่ทำ fork แตก | S-M |
| P1 | Observability ด้วย OpenTelemetry | หาเหตุขัดข้องและวัด performance ได้ | M |
| P1 | Contract-first API workspace | OpenAPI 3.2, lint, diff และ breaking-change check | L |
| P1 | Secret Vault integration | ไม่เก็บ token/password เป็น plain text | L |
| P1 | API workflows และ runner รุ่นใหม่ | ทดสอบ flow หลาย request และใช้ใน CI ได้ดีขึ้น | L |
| P1 | Self-hosted AI แบบ provider-neutral | AI ช่วยงานโดยไม่ส่ง secrets ออกโดยไม่ตั้งใจ | L |
| P2 | MCP/Agent interface | ให้ AI agent ใช้ collection อย่างมีสิทธิ์และ audit | L |
| P2 | AsyncAPI และ gRPC workspace | รองรับ event-driven และ RPC APIs | L |
| P2 | Plugin SDK | เพิ่ม protocol/auth/importer โดยไม่แก้ core | XL |

Effort เป็นค่าประมาณสัมพัทธ์:

- **S**: 1-2 สัปดาห์
- **M**: 2-5 สัปดาห์
- **L**: 1-3 เดือน
- **XL**: มากกว่า 3 เดือน

ระยะเวลาจริงขึ้นกับจำนวนคน ความคุ้นเคยกับ codebase และระดับ test coverage

## สภาพปัจจุบัน

ระบบมีพื้นฐานที่แข็งแรงอยู่แล้ว:

- REST, GraphQL, WebSocket, Socket.IO, SSE และ MQTT
- HTTP/1.1, HTTP/2 และ HTTP/3 ผ่าน Desktop relay
- Collections, environments, history, workspaces และ teams
- Mock servers และ published API documentation
- OpenAPI 3.1 import/export
- Pre-request และ post-request scripting sandbox
- CLI runner พร้อม JUnit report
- Browser, PWA, Desktop และ self-hosted AIO
- OAuth 2.0, PKCE, API keys และ certificate support
- Health check สำหรับ backend/AIO และ PostgreSQL

ช่องว่างสำคัญที่พบจาก repository นี้:

- PostgreSQL ใน `docker-compose.yml` ยังไม่มี named volume
- `.env` ตัวอย่างมี password/key สำหรับ local development
- ไม่มี `.github/workflows` สำหรับ CI, security scan หรือ release
- ไม่มี automated backup/restore test
- ไม่มี OpenTelemetry tracing/metrics
- OpenAPI exporter ยังยึด 3.1 ขณะที่มาตรฐานล่าสุดคือ OpenAPI 3.2
- `pm.vault` ยังระบุว่าไม่รองรับ
- AI features ยังเป็น alpha และไม่รองรับ Self-Hosted ตามเอกสาร upstream
- มี legacy/experimental paths หลายส่วน เช่น scripting sandbox, Socket.IO compatibility และ CodeMirror legacy modes
- dependencies บางตัวอ้าง Git commit โดยตรง ทำให้ติดตาม provenance และอัปเดตยาก
- มี peer-dependency warnings ระหว่าง Vite และ plugins ระหว่าง build

## หลักการออกแบบ

ทุก improvement ควรยึดหลักต่อไปนี้:

1. **Secure by default** - ค่าเริ่มต้นต้องปลอดภัย ไม่ใช่หวังให้ผู้ดูแลจำมาแก้ภายหลัง
2. **Local-first แต่ sync ได้** - งานพื้นฐานต้องใช้ได้แม้ offline และ sync เมื่อพร้อม
3. **Open standards first** - ใช้ OpenAPI, AsyncAPI, OAuth/OIDC, OpenTelemetry และมาตรฐานที่มี ecosystem
4. **Provider-neutral** - ไม่ผูกกับ cloud, AI provider หรือ secret manager รายเดียว
5. **Backward compatible** - data schema, collection format และ plugin API ต้องมี version/migration
6. **Observable and recoverable** - ต้องรู้ว่าเสียตรงไหนและกู้กลับได้
7. **Least privilege** - user, token, plugin และ agent ได้สิทธิ์เท่าที่จำเป็น
8. **Human approval for side effects** - AI/automation ที่ส่ง request หรือเปลี่ยนข้อมูลต้องให้ผู้ใช้ยืนยัน
9. **Upstream-friendly** - แยก custom code ให้ rebase/merge จาก Hoppscotch upstream ได้ง่าย

# P0: ต้องทำก่อน

## 1. PostgreSQL Persistence และ Disaster Recovery

### ปัญหา

Compose ปัจจุบันไม่ได้ mount named volume ให้ PostgreSQL การใช้ `docker compose down` หรือ recreate database container อาจทำให้ข้อมูลสูญหาย

### MVP

เพิ่ม named volume:

```yaml
services:
  hoppscotch-db:
    volumes:
      - hoppscotch-db-data:/var/lib/postgresql/data

volumes:
  hoppscotch-db-data:
```

เพิ่ม scripts:

```text
scripts/backup.sh
scripts/restore.sh
scripts/verify-backup.sh
```

รองรับ:

- backup แบบ timestamped
- retention policy
- checksum
- restore ไปยัง temporary database
- encryption สำหรับ backup ที่ออกนอกเครื่อง
- S3-compatible target เป็น optional adapter

### Acceptance criteria

- `docker compose down` แล้ว `up` ข้อมูลเดิมยังอยู่
- มี automated test ที่สร้างข้อมูล, backup, restore และเทียบผล
- migration ล้มเหลวแล้วไม่เริ่ม application ต่อแบบเงียบ ๆ
- runbook ระบุ Recovery Point Objective และ Recovery Time Objective
- production deployment เตือนเมื่อไม่พบ persistent volume

## 2. Secure Bootstrap และ Config Validation

### ปัญหา

ผู้ใช้ต้องแก้ `.env` ด้วยตนเองและอาจรันด้วย `testpass`, encryption key ตัวอย่าง, origin ผิด หรือ URL ไม่ตรงกับ port

### ข้อเสนอ

สร้าง command เดียวที่ทำงานข้าม OS:

```bash
pnpm setup:selfhost
```

ให้ command นี้:

1. ตรวจ Docker/Compose และ port conflicts
2. สร้าง `.env` จาก schema
3. สุ่ม `DATA_ENCRYPTION_KEY` และ database password
4. ถาม base URL/domain
5. สร้าง `WHITELISTED_ORIGINS` ให้ถูกต้อง
6. ตรวจ URL, WebSocket URL และ callback URL
7. ตรวจว่า `.env.example` มี keys ครบ
8. แสดง diff โดยปิดบัง secrets ก่อนเขียนไฟล์
9. มี `--non-interactive` สำหรับ CI

ใช้ schema เช่น Zod ร่วมกันระหว่าง setup CLI, backend และ frontend เพื่อไม่ต้องมี validation หลายชุด

### Acceptance criteria

- production mode ปฏิเสธ default password และ example encryption key
- error ระบุชื่อตัวแปรและแนวทางแก้ ไม่แสดง secret value
- มีคำสั่ง `pnpm config:check`
- config schema มี version และ migration
- Windows PowerShell, macOS และ Linux ผ่าน test matrix

## 3. CI/CD Quality Gates

### Workflow ที่ควรมี

`ci.yml`:

- install ด้วย lockfile
- lint
- typecheck
- unit tests
- build packages ที่ได้รับผลกระทบ
- Docker build
- Compose smoke test
- ตรวจว่า migration ทำงานกับ PostgreSQL จริง

`security.yml`:

- dependency review
- CodeQL
- secret scanning
- container vulnerability scan
- license policy
- SBOM แบบ SPDX หรือ CycloneDX

`release.yml`:

- semantic version/tag
- reproducible image build
- multi-architecture `amd64` และ `arm64`
- image digest
- sign image และ provenance
- release notes
- rollback instructions

### Acceptance criteria

- branch `main` เปิด protection และบังคับ CI
- PR ไม่ผ่านหาก lint/typecheck/test/build ล้ม
- CI ใช้เวลาเป้าหมายไม่เกิน 15 นาทีด้วย cache และ affected packages
- image ถูก pin ด้วย digest ใน production
- release ทุกชุดมี SBOM, checksum และ signature
- Dependabot หรือ Renovate เปิด PR อัปเดต dependencies อัตโนมัติ

## 4. Upstream Sync และ Fork Governance

### ปัญหา

โปรเจกต์นี้เป็น fork เต็ม monorepo หากแก้ core โดยไม่มีขอบเขต การ merge รุ่นใหม่จาก upstream จะยากขึ้นทุกครั้ง

### ข้อเสนอ

เพิ่ม remote:

```bash
git remote add upstream https://github.com/hoppscotch/hoppscotch.git
```

กำหนดนโยบาย:

- `main` เป็นรุ่นที่ deploy ได้
- `upstream-sync/<version>` สำหรับ merge/rebase
- custom features อยู่ใน package หรือ adapter แยกเมื่อทำได้
- บันทึก custom patches ใน `docs/fork-delta.md`
- sync upstream ตามรอบ เช่น รายเดือน
- ทดสอบ schema migration และ collection compatibility ก่อน merge

### Acceptance criteria

- รู้ได้ชัดว่าต่างจาก upstream ไฟล์ใดและเพราะอะไร
- มี automated upstream drift report
- upgrade หนึ่ง release ไม่ต้องแก้ custom code กระจายหลาย module
- breaking changes มี migration guide

# P1: เพิ่มคุณค่าหลัก

## 5. Observability ด้วย OpenTelemetry

### เป้าหมาย

ทำให้ผู้ดูแลตอบได้ว่า request ช้า/ล้มที่ frontend, relay, backend, database หรือ upstream API

### MVP

- structured JSON logs
- correlation/request ID ตั้งแต่ ingress ถึง backend
- OpenTelemetry traces สำหรับ NestJS, GraphQL, Prisma และ outbound HTTP
- metrics เช่น request rate, latency, error rate, DB pool และ queue
- แยก `/health/live` กับ `/health/ready`
- optional OTLP exporter
- dashboard ตัวอย่างสำหรับ Grafana
- redaction headers เช่น `Authorization`, `Cookie`, `Set-Cookie`, API keys

### Acceptance criteria

- trace หนึ่งรายการเชื่อม frontend/relay/backend/database ได้
- telemetry ปิดได้และไม่ส่งออกภายนอกโดย default
- ไม่มี body, token หรือ secret ใน logs/spans
- alert จาก SLO เช่น availability และ p95 latency
- health endpoint แยก process alive ออกจาก dependencies ready

## 6. Contract-First API Workspace

### เหตุผล

source ปัจจุบันรองรับ OpenAPI 3.1 import/export แล้ว ขั้นต่อไปไม่ควรเป็น importer เพิ่มอย่างเดียว แต่ควรทำให้ contract เป็นศูนย์กลางของ collection, mock, tests และ docs

### ฟีเจอร์

- รองรับ OpenAPI 3.2 โดยยังอ่าน 3.0/3.1 ได้
- editor พร้อม schema validation และ lint rules
- diff ระหว่าง contract versions
- breaking-change detection
- sync จาก Git URL/repository
- สร้าง collection, mocks, examples และ tests จาก contract
- update แบบ three-way merge โดยไม่ทับ request ที่ผู้ใช้แก้
- validate response จริงกับ JSON Schema
- เก็บ unknown extensions (`x-*`) เพื่อ round-trip ได้
- แสดง deprecation และ migration hints

### Acceptance criteria

- import/export OpenAPI 3.0, 3.1 และ 3.2 ผ่าน fixture suite
- round-trip ไม่ทำ semantic data สูญหาย
- PR check export SARIF/JUnit ได้
- breaking changes เช่นลบ endpoint/field ถูกตรวจพบ
- secret/example ที่ sensitive ไม่ถูก publish ไป documentation

## 7. Secret Vault และ External Secret Providers

### เป้าหมาย

แยก “ค่าตัวแปร” ออกจาก “ตำแหน่งเก็บ secret” และไม่ sync secret plaintext โดยไม่จำเป็น

### Provider interface

```text
Local OS keychain
HashiCorp Vault
AWS Secrets Manager
Azure Key Vault
Google Secret Manager
Kubernetes Secrets
Environment variables
```

รูปแบบ reference:

```text
vault://team-a/staging/API_TOKEN
env://PAYMENT_API_KEY
```

### ฟีเจอร์

- secret masking และ one-time reveal
- copy permission
- expiration/rotation metadata
- workspace policy ว่าใครใช้หรือแก้ secret ได้
- resolve เฉพาะตอนส่ง request
- redact จาก logs, history, exports, AI prompts และ documentation
- audit เฉพาะการเข้าถึง metadata ไม่บันทึก secret value
- compatibility layer สำหรับ `pm.vault`

### Acceptance criteria

- plaintext ไม่ถูกบันทึกใน collection export
- Desktop ใช้ OS keychain
- Browser ใช้ encrypted local storage หรือ external provider
- CLI inject secrets จาก CI environment โดยไม่พิมพ์ลง log
- provider ล่มแล้ว fail closed พร้อม error ที่เข้าใจได้

## 8. API Workflow และ Runner รุ่นใหม่

### ฟีเจอร์

- visual workflow/DAG ระหว่าง requests
- branch, loop, retry, delay และ conditional step
- extract value จาก response ไป step ถัดไป
- parallel execution พร้อม concurrency limit
- data-driven runs จาก CSV/JSON
- environment matrix เช่น dev/staging/prod
- contract assertions, JSON Schema และ performance thresholds
- scheduled monitors
- flaky-test detection
- reports: JUnit, JSON, HTML และ SARIF
- share workflow ระหว่าง Browser, Desktop และ CLI

### Acceptance criteria

- format เดียวกันรันได้เหมือนกันใน UI และ CLI
- deterministic mode สำหรับ CI
- timeout/retry/cancellation ทำงานทุกระดับ
- secret ถูก redact จาก report
- runner รองรับ resume และเก็บผลแบบมี retention
- collection format มี version และ migration

## 9. Self-Hosted AI Copilot แบบควบคุมข้อมูล

### หลักการ

AI ควรช่วยลดงานซ้ำ แต่ไม่ควรส่ง token, cookies หรือ production response ออกไปโดยไม่แจ้งผู้ใช้

### Provider abstraction

- OpenAI-compatible endpoint
- Azure OpenAI
- local models ผ่าน Ollama/vLLM
- provider อื่นผ่าน adapter

### Use cases

- สร้าง request จากคำอธิบายหรือ OpenAPI
- สร้าง request body และ edge cases
- สร้าง pre-request/test scripts
- อธิบาย error และ response schema
- สร้าง mock examples
- แนะนำ test coverage ที่ขาด
- สรุป contract diff
- แปลง cURL/Postman/Insomnia โดยอธิบายส่วนที่สูญหาย

### Guardrails

- redact secrets ก่อนสร้าง prompt
- แสดงข้อมูลที่จะส่งและ provider ปลายทาง
- diff/preview ก่อน apply
- per-workspace allow/deny policy
- token/cost budget
- prompt injection defense สำหรับ response/documentation
- no-training/data-retention setting
- audit event โดยไม่เก็บ prompt ที่มีข้อมูลลับ

### Acceptance criteria

- Self-Hosted ใช้ local model ได้โดยไม่มี outbound AI traffic
- AI ไม่มีสิทธิ์ส่ง request จริงโดย default
- การเปลี่ยนแปลงทุกครั้ง undo ได้
- secret scanner ทำงานก่อน prompt dispatch
- provider ถูกสลับได้โดยไม่แก้ UI/core logic

## 10. Offline-First Sync และ Version History

### ฟีเจอร์

- operation log หรือ revision model แทน last-write-wins อย่างเดียว
- conflict UI แบบ field-level
- collection/environment version history
- restore revision
- optimistic updates พร้อม retry queue
- export/import ที่รักษา revision metadata
- sync status ที่อธิบายได้ ไม่ใช่เพียง spinner
- encrypted local cache
- background sync บน Desktop/PWA

### Acceptance criteria

- แก้ collection จากสองเครื่อง offline แล้วข้อมูลไม่หายเงียบ
- conflict สามารถ merge หรือเลือก revision ได้
- migration ทดสอบข้าม schema versions
- local corruption มี recovery path
- sync protocol มี compatibility window อย่างน้อยหนึ่ง major version

# P2: ลงทุนระยะยาว

## 11. MCP และ Agent-Safe Automation

สร้าง MCP server หรือ agent API เพื่อให้ coding agents ค้นหา collections, อ่าน schemas, สร้าง test draft และเรียก runner ได้

### Security model

- default เป็น read-only
- แยก permission: read, edit, execute, manage secrets
- request ที่มี side effect ต้องขอ approval
- จำกัด workspace/environment
- allowlist domains และ methods
- rate limit และ budget
- audit ทุก tool call
- response size/time limits
- ห้ามส่ง secret กลับ model โดยตรง

### Acceptance criteria

- agent อ่าน contract ได้โดยไม่เห็น secret
- `POST`, `PUT`, `PATCH`, `DELETE` ต้องมี explicit policy/approval
- personal access token มี scopes และ expiry
- revoke token แล้ว session ใช้ต่อไม่ได้
- tool schemas มี versioning และ backward compatibility

## 12. AsyncAPI และ gRPC

### AsyncAPI

เพิ่ม workspace สำหรับ event-driven APIs โดยรองรับ AsyncAPI 3.1:

- channels, operations และ messages
- Kafka, NATS, AMQP และ MQTT adapters
- schema registry integration
- publish/subscribe inspector
- generate mocks/tests/docs จาก AsyncAPI

### gRPC

- import `.proto` และ reflection
- unary, client-streaming, server-streaming และ bidirectional streaming
- metadata, deadlines, TLS/mTLS
- Protobuf editor และ message history
- gRPC-Web สำหรับ Browser และ native transport สำหรับ Desktop/Agent

ควรเริ่มเมื่อมีผู้ใช้จริงหรือ use case ชัดเจน เพราะแต่ละ protocol เพิ่มภาระ test matrix สูง

## 13. Plugin SDK

แยก extension points ที่มี versioned interfaces:

- transport
- authentication
- importer/exporter
- code generator
- response renderer
- secret provider
- AI provider
- test reporter

ข้อกำหนด:

- capability manifest
- sandbox
- signed package
- permission prompt
- stable API version
- compatibility test kit
- kill switch
- resource limits

อย่าเปิด plugin marketplace ก่อน sandbox, signing และ permission model พร้อม

## 14. UX, Accessibility และ Performance

- keyboard-first command palette ที่ทำทุก workflow หลักได้
- WCAG 2.2 AA
- screen-reader labels และ focus management
- virtualized collection/history lists
- streaming renderer สำหรับ response ขนาดใหญ่
- cancel parsing/rendering
- memory and CPU budgets
- Web Worker สำหรับ import, schema validation และ diff
- performance regression tests
- responsive layout สำหรับ tablet
- diagnostics export ที่ redact secrets อัตโนมัติ

# งาน Technical Debt ที่ควรทำคู่กัน

## Dependency และ Build Hygiene

1. แก้ peer-dependency warnings ของ Vite/plugins
2. ลด dependency ที่ deprecated
3. เปลี่ยน Git commit dependencies เป็น signed release/package เมื่อทำได้
4. pin Docker base images ด้วย digest
5. ตรวจ license และ provenance
6. แยก generated code ออกจาก source diff
7. ทำ build reproducible
8. กำหนด Node/pnpm/Rust/Go versions ในไฟล์เดียว
9. เพิ่ม cache strategy สำหรับ pnpm, Rust, Go และ Docker layers

## Legacy Cleanup

1. กำหนดวันเลิก legacy scripting sandbox
2. วัด usage ก่อนตัด Socket.IO v2/v3 compatibility
3. ย้าย CodeMirror legacy modes ทีละภาษา
4. เลิก `subscriptions-transport-ws` และใช้ maintained GraphQL transport
5. ลบ deprecated backend resolvers หลัง compatibility window
6. ใช้ feature flags พร้อม owner และ expiry date
7. TODO/FIXME ที่มีผลต่อ correctness ต้องกลายเป็น tracked issues

## Architecture

- รักษา `kernel` เป็น boundary ระหว่าง Browser/Desktop/Agent
- version types ใน `hoppscotch-data`
- แยก domain logic ออกจาก Vue/Nest adapters
- ใช้ contract tests ระหว่าง frontend/backend/CLI
- migrations ต้อง idempotent และมี preflight
- event names และ storage keys ต้องมี namespace/version
- หลีกเลี่ยง rewrite เป็น microservices จนมี scaling evidence

# Roadmap ที่แนะนำ

## Phase 0: Stabilize (0-4 สัปดาห์)

- PostgreSQL named volume
- backup/restore scripts
- config validator
- secure secret generation
- CI lint/typecheck/unit test
- Docker/Compose smoke test
- branch protection
- upstream sync policy

Definition of Done:

- restart/recreate แล้วข้อมูลไม่หาย
- fresh install สำเร็จจากเอกสารบน Windows/macOS/Linux
- PR ที่ build ไม่ผ่าน merge ไม่ได้
- `.env` และ secrets ไม่เข้า Git/image/log

## Phase 1: Operate (1-3 เดือน)

- OpenTelemetry logs/metrics/traces
- readiness/liveness
- SLO dashboard
- security scanning, SBOM และ signed images
- automated backup verification
- dependency modernization
- production deployment guide

Definition of Done:

- incident หนึ่งรายการ trace root cause ได้
- restore drill ผ่าน
- release artifact ตรวจ signature/SBOM ได้
- high-severity vulnerability มี SLA

## Phase 2: Differentiate (3-6 เดือน)

- OpenAPI 3.2
- contract lint/diff/breaking checks
- Secret Vault MVP
- workflow runner MVP
- Git-backed API contracts
- self-hosted AI provider abstraction

Definition of Done:

- contract เปลี่ยนแล้วสร้าง collection/mock/test update ได้
- CI หยุด breaking API change ได้
- secret ไม่อยู่ใน exports/logs/prompts
- UI และ CLI รัน workflow format เดียวกัน

## Phase 3: Extend (6-12 เดือน)

- MCP server แบบ read-only ก่อน
- agent approval/policy layer
- AsyncAPI
- gRPC
- Plugin SDK
- advanced offline conflict resolution

Definition of Done:

- extension ไม่ต้องแก้ core
- agent ทุก action มี scope/audit
- protocol ใหม่ใช้ shared request/result model
- schema migration รองรับข้อมูลจากรุ่นก่อน

# Metrics ที่ควรวัด

## Reliability

- availability
- p50/p95/p99 latency
- error rate
- failed migrations
- backup success rate
- restore duration
- sync conflict/data-loss incidents

## Developer Experience

- fresh setup time
- CI duration
- flaky test rate
- build cache hit rate
- upstream merge effort
- time from PR to release

## Product

- request success/failure by transport
- runner completion rate
- mock server usage
- contract validation failures
- documentation publish/use
- Desktop self-host connection success

## Security

- secrets detected before commit
- time to patch high/critical CVEs
- expired tokens still in use
- blocked unauthorized agent/plugin actions
- percentage of signed release artifacts

Telemetry ต้อง opt-in, aggregate เท่าที่จำเป็น และไม่เก็บ request/response content โดย default

# สิ่งที่ยังไม่ควรทำ

- rewrite ทั้งระบบเป็น microservices โดยไม่มีข้อมูล bottleneck
- สร้าง AI model เองก่อนมี provider abstraction และ privacy controls
- เปิด plugin marketplace ก่อนมี sandbox/signing
- เพิ่ม protocol จำนวนมากโดยไม่มีผู้ใช้หรือ test ownership
- ทำ custom authentication protocol แทน OAuth/OIDC/WebAuthn standards
- fork core UI หลายจุดจน sync upstream ไม่ได้
- เก็บ secrets ใน database เพียงเพราะเข้ารหัสได้ โดยไม่มี rotation/audit model
- เพิ่ม Kubernetes ก่อน Docker Compose production path เสถียร

# Backlog เริ่มต้นที่นำไปสร้าง Issues ได้

1. `infra: persist PostgreSQL data with a named volume`
2. `infra: add automated backup and restore verification`
3. `config: add cross-platform self-host setup and validation CLI`
4. `security: reject development secrets in production mode`
5. `ci: add lint, typecheck, unit test and Docker smoke workflows`
6. `security: generate SBOM and sign container releases`
7. `ops: add OpenTelemetry traces, metrics and structured logs`
8. `api-contract: add OpenAPI 3.2 parser compatibility`
9. `api-contract: add contract diff and breaking-change detection`
10. `secrets: define provider-neutral vault interface`
11. `runner: define versioned workflow execution schema`
12. `ai: define self-hosted provider and prompt-redaction boundary`
13. `agent: design read-only MCP server threat model`
14. `maintenance: document and automate upstream sync`
15. `maintenance: remove Vite peer warnings and deprecated dependencies`

# เอกสารอ้างอิง

- [Hoppscotch documentation](https://docs.hoppscotch.io/)
- [Hoppscotch AI features](https://docs.hoppscotch.io/documentation/features/ai-features)
- [Hoppscotch API Mocking](https://docs.hoppscotch.io/documentation/features/mock)
- [Hoppscotch CLI](https://docs.hoppscotch.io/documentation/clients/cli/overview)
- [OpenAPI Specification 3.2](https://spec.openapis.org/oas/latest.html)
- [AsyncAPI Specification 3.1](https://www.asyncapi.com/docs/reference/specification/latest)
- [OpenTelemetry Specification](https://opentelemetry.io/docs/specs/otel/)
- [OWASP API Security Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)

# ข้อสรุป

ถ้าเลือกทำได้เพียง 3 เรื่อง ให้เริ่มจาก:

1. **Persistent database + tested backup/restore**
2. **Secure setup/config validation**
3. **CI/CD + supply-chain security**

สามเรื่องนี้ไม่หวือหวา แต่เป็นฐานที่ทำให้ Contract Hub, Vault, AI, MCP และ protocol ใหม่ทั้งหมดสร้างต่อได้โดยไม่เพิ่มความเสี่ยงจนควบคุมไม่ได้
