# Improvement: Run with Parameters (Dataset File Iterations)

เอกสารนี้กำหนดแนวทางเพิ่มความสามารถ **Run with Parameters** ให้ Collection Runner ของ Hoppscotch เพื่อรัน Collection ซ้ำด้วยข้อมูลแต่ละแถวจาก Dataset คล้าย Postman Collection Runner และ Bruno โดยรองรับทั้ง Browser และ Desktop จาก implementation ร่วมใน `hoppscotch-common`

## เป้าหมาย

- เลือกไฟล์ `.csv` หรือ `.json` จาก Collection Runner
- ใช้ข้อมูลหนึ่งแถวหรือหนึ่ง object ต่อหนึ่ง iteration
- อ้างตัวแปร Dataset ใน URL, query, headers, authentication, body และ scripts
- แสดงผลแยกตาม iteration และสรุปผลรวมของการรันทั้งหมด
- ประมวลผล Dataset ภายในเครื่อง ไม่อัปโหลดหรือ sync โดยอัตโนมัติ
- ให้ GUI และ Hoppscotch CLI ใช้กฎการ parse และ execute ชุดเดียวกัน
- รองรับ workflow ที่ย้ายมาจาก Postman หรือ Bruno ได้ง่าย

## สถานะปัจจุบัน

### Hoppscotch CLI

CLI มีพื้นฐานสำหรับ data-driven testing แล้ว:

```bash
hopp test collection.json \
  --iteration-data dataset.csv \
  --iteration-count 10
```

พฤติกรรมปัจจุบัน:

- รองรับเฉพาะ CSV
- ใช้ `PapaParse` และอ่านชื่อ variable จาก header
- ถ้าไม่กำหนด `--iteration-count` จะใช้จำนวนแถวใน Dataset
- Dataset มี priority สูงกว่า Environment ที่ส่งเข้า CLI
- ถ้าจำนวน iteration มากกว่าจำนวนแถว จะใช้แถวสุดท้ายซ้ำ

### Browser และ Desktop

- `TestRunnerConfig` มี field `iterations` แล้ว แต่ GUI ยังไม่มี control ให้ผู้ใช้ตั้งค่า
- Test Runner service ยังรัน Collection เพียงรอบเดียว
- ยังไม่มี file picker, Dataset preview หรือผลลัพธ์แบบแยก iteration
- `pm.info.iteration`, `pm.info.iterationCount` และ `pm.iterationData` ยังเป็น unsupported API ใน scripting sandbox

ดังนั้นฟีเจอร์นี้ไม่ควรสร้าง engine ใหม่ทั้งหมด แต่ควรย้าย logic ที่มีใน CLI ไปเป็น shared module แล้วต่อเข้ากับ Collection Runner

## User Experience

### Runner Configuration

เพิ่มส่วน **Parameters** ในหน้าต่าง Run Collection:

1. ปุ่มเลือกไฟล์ Dataset
2. รองรับ `.csv` และ `.json`
3. แสดงชื่อไฟล์, ขนาดไฟล์, จำนวน rows และจำนวน columns
4. แสดง Preview 5-10 แถวแรก
5. ปุ่มเปลี่ยนหรือลบ Dataset
6. input สำหรับจำนวน Iterations
7. ค่าเริ่มต้น Iterations เท่ากับจำนวนแถวของ Dataset
8. validation แสดงตำแหน่ง row/column ที่ผิดอย่างชัดเจน

เมื่อไม่ได้เลือก Dataset ผู้ใช้ยังสามารถกำหนด Iterations เพื่อรัน Collection ซ้ำด้วย Environment เดิมได้

### Dataset Preview

Preview ควรแสดงเป็นตารางที่เลื่อนแนวนอนได้ โดยมี:

- ลำดับแถว
- ชื่อ variable จาก CSV header หรือ JSON object keys
- ค่าแต่ละแถว พร้อมปิดบังค่า sensitive เมื่อผู้ใช้กำหนดให้เป็น secret
- warning เมื่อ header ซ้ำ, ไม่มีชื่อ, หรือบางแถวมีโครงสร้างไม่ตรงกัน
- สถานะว่าไฟล์พร้อมรันหรือมี error

ไม่ควร render Dataset ทุกแถวพร้อมกัน เพราะไฟล์ขนาดใหญ่อาจทำให้ Browser ใช้หน่วยความจำสูง ควรใช้ pagination หรือ virtualized table

## รูปแบบ Dataset

### CSV

```csv
baseURL,username,password,expectedStatus
https://api.example.com,user1,secret1,200
https://api.example.com,user2,secret2,201
```

ต้องรองรับ:

- UTF-8 และ UTF-8 BOM
- comma ภายใน quoted field
- newline ภายใน quoted field
- empty cell
- CRLF และ LF
- escaped quotes

### JSON

ใช้ JSON array ที่สมาชิกแต่ละรายการเป็น object:

```json
[
  {
    "baseURL": "https://api.example.com",
    "username": "user1",
    "expectedStatus": 200
  },
  {
    "baseURL": "https://api.example.com",
    "username": "user2",
    "expectedStatus": 201
  }
]
```

รองรับค่า string, number, boolean และ null โดยไม่แปลงทุกค่าเป็น string ภายใน scripting API ส่วนการแทนค่า `{{variable}}` ให้ใช้กฎ serialization เดียวกับ Environment variables ของ Hoppscotch

## Variable Resolution

ในแต่ละ iteration ให้สร้าง Dataset scope แบบ read-only และกำหนดลำดับ priority ดังนี้:

1. Request/local variables
2. Iteration Dataset
3. Collection variables
4. Temporary environment variables
5. Selected environment
6. Global variables

กฎสำคัญ:

- Dataset ไม่แก้ไข Environment หรือ Global variables ต้นฉบับ
- Dataset row ใหม่ต้องไม่รับค่าที่ scripts แก้จาก row ก่อนหน้า
- Empty cell ต้องมี behavior ชัดเจน: ค่า empty string หมายถึงกำหนดค่าเป็น `""` ไม่ใช่ fallback ไป scope ล่าง
- Missing key เท่านั้นที่ fallback ไป scope ล่าง
- `keepVariableValues` มีผลกับค่าที่ scripts แก้ แต่ไม่มีผลให้เขียนทับ Dataset
- Dataset values ต้องใช้ได้กับ `{{variable}}` ทุกส่วนของ request

## Iteration Rules

ค่าเริ่มต้นที่แนะนำ:

- ไม่มี Dataset และไม่กำหนด Iterations: รัน 1 รอบ
- มี Dataset และไม่แก้ Iterations: รันเท่าจำนวน rows
- Iterations น้อยกว่าจำนวน rows: ใช้ rows ตามลำดับจนถึงจำนวนที่กำหนด
- Iterations มากกว่าจำนวน rows: แสดง validation ให้เลือก policy

Policy สำหรับ Dataset สั้นกว่าจำนวน Iterations:

- `Stop`: หยุดเมื่อหมด rows
- `Cycle`: วนกลับไป row แรก
- `Repeat last`: ใช้ row สุดท้ายซ้ำ เพื่อรักษา compatibility กับ CLI ปัจจุบัน

ค่าเริ่มต้นควรเป็น `Stop` เพื่อป้องกันการส่ง request ซ้ำโดยไม่ตั้งใจ ส่วน CLI เดิมควรรักษา `Repeat last` ชั่วคราวและแสดง deprecation warning ก่อนเปลี่ยน behavior ใน major release

## Scripting API

### Postman-compatible API

```javascript
const username = pm.iterationData.get("username");

pm.test("status matches dataset", () => {
  pm.expect(pm.response.code).to.equal(
    Number(pm.iterationData.get("expectedStatus")),
  );
});

console.log(pm.info.iteration);
console.log(pm.info.iterationCount);
```

API ที่ควรรองรับ:

- `pm.iterationData.get(key)`
- `pm.iterationData.has(key)`
- `pm.iterationData.toObject()`
- `pm.iterationData.toJSON()`
- `pm.info.iteration` ใช้ index เริ่มจาก 0
- `pm.info.iterationCount` เป็นจำนวนรอบทั้งหมด

ไม่ควรรองรับ `set()` และ `unset()` ในรุ่นแรก เพราะ Dataset scope ควรเป็น immutable และลดความสับสนระหว่าง requests

### Hoppscotch-native API

ควรเพิ่ม API ที่ไม่ผูกกับ Postman ด้วย:

```javascript
hopp.iteration.index;
hopp.iteration.count;
hopp.iteration.data.get("username");
hopp.iteration.data.toObject();
```

Postman-compatible และ Hoppscotch-native API ต้องอ่าน context เดียวกัน

## Execution Architecture

สร้าง shared types และ utilities สำหรับ GUI กับ CLI:

```text
Dataset
  -> Parser
  -> Validator
  -> Iteration Planner
  -> Variable Scope
  -> Collection Runner
  -> Iteration Results
```

องค์ประกอบหลัก:

1. `DatasetParser` parse CSV/JSON และคืน typed rows พร้อม diagnostics
2. `IterationPlanner` ตัดสินจำนวนรอบและ row ที่ใช้ในแต่ละรอบ
3. `IterationContext` เก็บ index, count และ Dataset row ปัจจุบัน
4. `VariableResolver` รวม Dataset scope ตาม precedence ที่กำหนด
5. `RunnerResult` เก็บผลแบบแยก iteration โดยไม่ทำลาย result schema เดิมทันที

Test Runner service ควรมี loop ระดับบนสุด:

```text
for each iteration
  check cancellation
  create isolated iteration context
  reset non-persistent variable state
  run collection tree
  collect iteration result
  apply stop-on-error policy
```

ต้องตรวจ cancellation ก่อนเริ่ม iteration, ก่อน request และระหว่าง delay เพื่อให้ปุ่ม Stop ตอบสนองเร็ว

## Result View

หน้าผลลัพธ์ควรมี:

- ตัวเลือกดู All Iterations หรือ iteration ที่เลือก
- สถานะ Running, Passed, Failed, Stopped ต่อ iteration
- จำนวน requests และ tests ที่ผ่าน/ไม่ผ่าน
- เวลารวมและเวลาเฉลี่ย
- Dataset row number ที่ใช้
- filter เฉพาะ failed requests/tests
- export summary เป็น JSON และ JUnit

ไม่ควรแสดงค่า secret เต็มใน URL, headers, request body, console log หรือ exported report

## Security และ Privacy

- Parse ไฟล์ใน Browser/Desktop โดยไม่ upload ไป backend
- ไม่เก็บ File object หรือ Dataset content ใน synchronized tab document
- การ Run Again ต้องให้เลือกไฟล์ใหม่เมื่อ Browser ไม่สามารถเข้าถึงไฟล์เดิมได้อย่างปลอดภัย
- จำกัดขนาดไฟล์และจำนวน rows ด้วยค่าที่ config ได้
- เตือนเมื่อพบ column ที่น่าจะเป็น secret เช่น `password`, `token`, `api_key` หรือ `authorization`
- redact secret จาก logs, results, telemetry และ error reports
- ป้องกัน CSV formula injection เมื่อ export หรือเปิด Dataset preview
- ห้าม scripts เข้าถึง path ของไฟล์บนเครื่อง
- Desktop ต้องไม่ส่ง path หรือ Dataset content ไป renderer logs

ค่าจำกัดเริ่มต้นที่แนะนำ:

| รายการ                        | ค่าเริ่มต้น |
| ----------------------------- | ----------: |
| ขนาดไฟล์                      |       10 MB |
| จำนวน rows                    |      10,000 |
| จำนวน columns                 |         200 |
| Preview rows                  |          10 |
| Iterations สูงสุดต่อการกด Run |      10,000 |

## Error Handling

ต้องแยก error อย่างน้อยดังนี้:

- ไม่สามารถอ่านไฟล์
- file type ไม่รองรับ
- CSV syntax ผิด
- CSV header ซ้ำหรือว่าง
- JSON syntax ผิด
- JSON root ไม่ใช่ array
- JSON row ไม่ใช่ object
- Dataset ไม่มีข้อมูล
- Iterations ไม่ใช่จำนวนเต็มบวก
- Iterations เกิน limit
- Dataset rows ไม่พอกับ policy ที่เลือก
- request หรือ script ล้มเหลวใน iteration ใด

Error message ต้องระบุชื่อไฟล์, row/column เมื่อหาได้ และวิธีแก้ โดยไม่เปิดเผยค่าที่เป็น secret

## Testing Strategy

### Unit Tests

- CSV/JSON parsing
- BOM, quotes, commas, multiline values และ empty cells
- duplicate/missing headers
- type preservation ของ JSON
- variable precedence
- iteration policies
- immutable Dataset scope
- secret redaction

### Integration Tests

- Dataset substitution ใน URL, headers, auth และ body
- pre-request และ post-request scripts อ่าน iteration context
- `stopOnError`, delay, cancellation และ `keepVariableValues`
- folder/collection inherited scripts ในทุก iteration
- CLI และ GUI ให้ผลเหมือนกันจาก fixture เดียวกัน

### End-to-End Tests

- เลือก Dataset, preview และ Run จาก Browser
- Run จาก Desktop
- ดูและกรองผลลัพธ์แต่ละ iteration
- malformed file แสดง error โดยไม่เริ่มยิง request
- Dataset ขนาดใหญ่ไม่ทำให้ UI ค้าง
- Stop ระหว่าง iteration แล้วไม่มี request ใหม่ถูกส่ง

## Delivery Plan

### Phase 1: MVP

- CSV และ JSON parser แบบ shared
- file picker และ Dataset preview
- iterations input และ validation
- variable substitution ในทุกส่วนของ request
- execution loop และ cancellation
- result grouping ตาม iteration
- unit/integration tests

### Phase 2: Scripting Compatibility

- `pm.iterationData`
- `pm.info.iteration`
- `pm.info.iterationCount`
- `hopp.iteration`
- CLI และ GUI contract tests

### Phase 3: Production Hardening

- secret column controls และ redaction
- large-file virtualization/streaming
- JSON/JUnit report ต่อ iteration
- performance metrics
- migration/deprecation plan สำหรับ CLI repeat-last behavior

## Acceptance Criteria

- Browser และ Desktop เลือก CSV/JSON แล้วรันหนึ่ง row ต่อหนึ่ง iteration ได้
- Dataset values ใช้กับ URL, query, headers, auth, body และ scripts ได้
- GUI และ CLI ใช้ parser และ iteration rules ชุดเดียวกัน
- Results แสดง iteration, request และ test failures ได้ชัดเจน
- Stop และ stop-on-error หยุดการสร้าง request ใหม่ได้ถูกต้อง
- Dataset ไม่ถูก upload, sync หรือ persist โดยอัตโนมัติ
- Secrets ไม่ปรากฏใน logs, results และ exports
- existing Collection Runner ที่ไม่ใช้ Dataset ยังทำงานเหมือนเดิม
- tests ครอบคลุม parsing, precedence, iteration lifecycle และ scripting APIs

## Definition of Done

ฟีเจอร์ถือว่าเสร็จเมื่อผ่าน acceptance criteria ทั้งหมด, documentation สำหรับ Browser/Desktop/CLI ถูกอัปเดต, มีตัวอย่าง CSV/JSON, migration ไม่มีผลกระทบต่อ tab เดิม และ CI ผ่าน lint, typecheck, unit, integration และ end-to-end tests
