# คู่มือการติดตั้ง Hoppscotch API

คู่มือนี้สำหรับ Hoppscotch Community Edition ในโฟลเดอร์นี้ ครอบคลุมการใช้งาน 2 แบบ:

1. **Browser** - รัน Hoppscotch server ด้วย Docker แล้วเปิดผ่านเว็บเบราว์เซอร์
2. **Desktop** - ติดตั้ง Hoppscotch Desktop บน Windows, macOS หรือ Linux แล้วเชื่อมต่อกับ server

> โปรเจกต์นี้ตั้งหน้า Browser ไว้ที่ `http://localhost:3038` แทนพอร์ตมาตรฐาน `3000`

## พอร์ตของระบบ

| บริการ | URL/พอร์ต | หน้าที่ |
| --- | --- | --- |
| Browser App | `http://localhost:3038` | หน้าหลักสำหรับทดสอบ API |
| Admin Dashboard | `http://localhost:3100` | จัดการระบบและผู้ใช้ |
| Backend | `http://localhost:3170` | REST/GraphQL backend |
| Desktop Bundle Server | `http://localhost:3200` | ส่ง self-hosted bundle ให้ Desktop App |
| AIO HTTP | `http://localhost:3080` | Caddy endpoint ของ AIO |
| PostgreSQL | `hoppscotch-db:5432` | ใช้ภายใน Docker network ไม่เปิดสู่ host |

ไฟล์สำคัญ:

- `.env` - ค่าที่ container ใช้ขณะรัน
- `.env.example` - รายชื่อตัวแปรที่ frontend ใช้ตอน build ห้ามลบหรือปล่อยว่าง
- `docker-compose.yml` - services, profiles และ port mappings
- `prod.Dockerfile` - ขั้นตอนสร้าง production images

## ความต้องการขั้นต่ำ

สำหรับ build image:

- CPU 4 cores ขึ้นไป
- RAM 4 GB ขึ้นไป
- พื้นที่ว่าง 10-15 GB
- Docker Engine 20+
- Docker Compose V2
- Git 2+ หากต้อง clone source
- อินเทอร์เน็ต

หลัง build เสร็จ แนะนำอย่างน้อย 1 CPU core และ RAM 2 GB สำหรับการรัน

ตรวจสอบ:

```bash
docker --version
docker compose version
git --version
```

ต้องใช้คำสั่ง `docker compose` แบบ Compose V2 ไม่ใช่ `docker-compose` แบบ V1

## 1. ติดตั้ง Docker

### Windows

รองรับ Windows 10/11 แบบ 64-bit และแนะนำ WSL 2 backend

1. เปิด Virtualization ใน BIOS/UEFI
2. เปิด PowerShell แบบ Administrator
3. ติดตั้ง WSL 2:

```powershell
wsl --install
```

4. Restart Windows
5. ติดตั้ง [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
6. เปิด Docker Desktop และรอจน Docker Engine เป็น Running
7. ตรวจว่า Settings เปิด **Use the WSL 2 based engine**
8. ทดสอบ:

```powershell
docker --version
docker compose version
docker run --rm hello-world
```

ถ้าทำงานผ่าน WSL ควรเก็บ source ใน Linux filesystem เช่น `/home/<user>/Projects` เพื่อให้ build เร็วกว่าการใช้ `/mnt/c`

### macOS

รองรับ Intel และ Apple Silicon

ตรวจ architecture:

```bash
uname -m
```

- `arm64` = Apple Silicon
- `x86_64` = Intel

ดาวน์โหลด [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) ให้ตรงกับ architecture เปิด `.dmg` แล้วลาก Docker ไปที่ Applications จากนั้นเปิด Docker อย่างน้อยหนึ่งครั้ง

ติดตั้งด้วย Homebrew ได้เช่นกัน:

```bash
brew install --cask docker
```

ตรวจสอบ:

```bash
docker --version
docker compose version
docker run --rm hello-world
```

### Linux

แนะนำ Ubuntu 22.04/24.04 หรือ distribution รุ่นใหม่ ติดตั้ง Docker Engine และ Compose plugin ตาม [คู่มือ Docker](https://docs.docker.com/engine/install/)

เปิด service:

```bash
sudo systemctl enable --now docker
```

เพิ่ม user ปัจจุบันเข้า group `docker`:

```bash
sudo usermod -aG docker "$USER"
```

Logout/Login ใหม่หรือ Restart แล้วทดสอบ:

```bash
groups
docker --version
docker compose version
docker run --rm hello-world
```

หากพบ `permission denied` ที่ `/var/run/docker.sock` แสดงว่า session ยังไม่ได้รับ group `docker`

## 2. เตรียม Source Code

ถ้ามีโฟลเดอร์โปรเจกต์อยู่แล้วให้ข้ามการ clone

### Windows PowerShell

```powershell
Set-Location "C:\Projects"
git clone https://github.com/hoppscotch/hoppscotch.git "Hoppscotch API"
Set-Location "C:\Projects\Hoppscotch API"
```

### macOS/Linux

```bash
mkdir -p ~/Projects
cd ~/Projects
git clone https://github.com/hoppscotch/hoppscotch.git "Hoppscotch API"
cd "Hoppscotch API"
```

ตำแหน่งของโปรเจกต์บนเครื่องนี้:

```bash
cd "/home/tar-ai-lab/Projects/Hoppscotch API"
```

## 2.1 ตั้งพอร์ต Browser เป็น 3038

source ใหม่จาก GitHub อาจยังใช้ mapping `"3000:3000"` ให้แก้ `docker-compose.yml` ใน 3 services ต่อไปนี้:

- `hoppscotch-app`
- `hoppscotch-aio`
- `hoppscotch-aio-no-db`

เปลี่ยนจาก:

```yaml
- "3000:3000"
```

เป็น:

```yaml
- "3038:3000"
```

ฝั่งซ้าย `3038` คือพอร์ตบน host ส่วนฝั่งขวา `3000` เป็นพอร์ตภายใน container และต้องคงไว้

โปรเจกต์ในเครื่องนี้แก้ครบแล้ว ตรวจสอบได้ด้วย:

Windows PowerShell:

```powershell
Select-String -Path docker-compose.yml -Pattern '3038:3000'
```

macOS/Linux:

```bash
grep -n '3038:3000' docker-compose.yml
```

ควรพบ 3 รายการ จากนั้นตรวจ syntax:

```bash
docker compose --profile default config --quiet
```

หาก host มี PostgreSQL ใช้พอร์ต `5432` อยู่แล้ว ให้ลบเฉพาะส่วนนี้จาก service `hoppscotch-db`:

```yaml
ports:
  - "5432:5432"
```

ไม่ต้องแก้ `DATABASE_URL` เพราะ containers ยังคุยกันผ่าน `hoppscotch-db:5432` ภายใน Docker network โปรเจกต์ปัจจุบันลบ host mapping นี้แล้ว

## 3. ตั้งค่า Environment

ต้องมีทั้ง `.env.example` และ `.env` โดยให้ copy ไม่ใช่ rename:

Windows:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

ค่าหลักสำหรับ local installation นี้:

```dotenv
DATABASE_URL=postgresql://postgres:testpass@hoppscotch-db:5432/hoppscotch
DATA_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef
WHITELISTED_ORIGINS=http://localhost:3170,http://localhost:3038,http://localhost:3100,app://localhost_3200,app://hoppscotch

VITE_BASE_URL=http://localhost:3038
VITE_SHORTCODE_BASE_URL=http://localhost:3038
VITE_ADMIN_URL=http://localhost:3100
VITE_BACKEND_GQL_URL=http://localhost:3170/graphql
VITE_BACKEND_WS_URL=ws://localhost:3170/graphql
VITE_BACKEND_API_URL=http://localhost:3170/v1
ENABLE_SUBPATH_BASED_ACCESS=false
```

อย่าใส่ช่องว่างรอบ `=` และเก็บ `.env` ออกจาก version control

> `DATA_ENCRYPTION_KEY` ตัวอย่างเหมาะกับ local development เท่านั้น สำหรับ production ต้องใช้ secret แบบสุ่มยาว 32 ตัวอักษร และห้ามเปลี่ยนหลังมีข้อมูลเข้ารหัสแล้ว

สร้าง key:

Windows PowerShell:

```powershell
[guid]::NewGuid().ToString("N")
```

macOS/Linux:

```bash
openssl rand -hex 16
```

นำผลลัพธ์ไปแทน `DATA_ENCRYPTION_KEY` ใน `.env`

## 4. ติดตั้งและรันแบบ Browser

Docker จะติดตั้ง dependencies ภายใน image จึงไม่ต้องรัน `pnpm install` บน host

### Windows PowerShell

```powershell
Set-Location "C:\Projects\Hoppscotch API"
docker compose --profile default up --build -d
```

### macOS/Linux

```bash
cd "/path/to/Hoppscotch API"
docker compose --profile default up --build -d
```

เครื่องนี้ใช้:

```bash
cd "/home/tar-ai-lab/Projects/Hoppscotch API"
docker compose --profile default up --build -d
```

การ build ครั้งแรกอาจใช้หลายนาที ตรวจสถานะด้วย:

```bash
docker compose --profile default ps -a
```

สถานะปกติ:

- `hoppscotch-aio`: `Up ... (healthy)`
- `hoppscotch-db`: `Up ... (healthy)`
- `hoppscotch-migrate`: `Exited (0)` หมายถึง migration สำเร็จ

ดู log:

```bash
docker compose --profile default logs -f hoppscotch-aio
```

กด `Ctrl+C` เพื่อออกจาก log โดย container จะยังทำงาน

เปิด:

- Browser App: [http://localhost:3038](http://localhost:3038)
- Admin: [http://localhost:3100](http://localhost:3100)

ตรวจ HTTP:

Windows:

```powershell
(Invoke-WebRequest http://localhost:3038 -UseBasicParsing).StatusCode
```

macOS/Linux:

```bash
curl -I http://localhost:3038
```

ควรได้ `200`

### ตั้งค่า Admin ครั้งแรก

1. เปิด `http://localhost:3100`
2. ทำ onboarding และสร้างบัญชีผู้ดูแลระบบ
3. เลือกวิธี sign-in เช่น Email, GitHub, Google หรือ Microsoft
4. หากใช้ OAuth ให้ตั้ง callback URL ตามรูปแบบ:

```text
http://localhost:3170/v1/auth/<provider>/callback
```

ตัวอย่าง GitHub:

```text
http://localhost:3170/v1/auth/github/callback
```

Production ควรใช้ domain จริงและ HTTPS เพราะ authentication ใช้ secure cookies

## 5. ติดตั้ง Hoppscotch Desktop

ดาวน์โหลดจาก:

- [Hoppscotch Download](https://hoppscotch.com/download)
- [Desktop documentation](https://docs.hoppscotch.io/documentation/clients/desktop/overview)

### Windows Desktop

ข้อกำหนด: Windows 10 version 1803+ หรือ Windows 11 แบบ x64

ตัวเลือก:

- `.msi` - installer ปกติ
- portable `.exe` - ใช้โดยไม่ติดตั้ง

วิธีติดตั้ง `.msi`:

1. ดาวน์โหลด Windows Installer
2. Double-click ไฟล์
3. ทำตาม Installation Wizard
4. หาก SmartScreen เตือน ให้ตรวจว่าไฟล์มาจากเว็บไซต์ทางการ
5. เปิด Hoppscotch จาก Start menu

Portable:

1. ดาวน์โหลด portable `.exe`
2. เก็บในโฟลเดอร์ที่ user เขียนได้
3. Double-click เพื่อเปิด
4. สำรองข้อมูล app ก่อนย้ายหรือลบไฟล์ portable

### macOS Desktop

ข้อกำหนด: macOS 10.15 Catalina+ รองรับ Intel และ Apple Silicon

1. ใช้ `uname -m` ตรวจ architecture
2. ดาวน์โหลด Apple Silicon `.dmg` สำหรับ `arm64` หรือ Intel `.dmg` สำหรับ `x86_64`
3. เปิด `.dmg`
4. ลาก Hoppscotch ไปที่ Applications
5. หาก macOS เตือน ให้คลิกขวาแอป เลือก Open แล้วกด Open

Homebrew:

```bash
brew install --cask hoppscotch
```

### Linux Desktop

ข้อกำหนดของรุ่นใน source นี้:

- x64
- แนะนำ Ubuntu 24.04 หรือใกล้เคียง
- AppImage ต้องการ GLIBC 2.38+
- ต้องมี WebKitGTK 4.1

ตรวจ GLIBC:

```bash
ldd --version
```

ติดตั้ง `.deb`:

```bash
sudo apt install ./Hoppscotch*.deb
```

หาก dependency ไม่ครบ:

```bash
sudo apt --fix-broken install
```

รัน AppImage:

```bash
chmod +x Hoppscotch*.AppImage
./Hoppscotch*.AppImage
```

หากหน้าต่างว่างบน Wayland/Mesa:

```bash
WEBKIT_DISABLE_COMPOSITING_MODE=1 ./Hoppscotch*.AppImage
```

หรือ:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Hoppscotch*.AppImage
```

## 6. เชื่อม Desktop กับ Self-hosted Server

ตรวจพอร์ต `3200` ก่อน:

Windows:

```powershell
Test-NetConnection localhost -Port 3200
```

macOS/Linux:

```bash
curl -I http://localhost:3200
```

ใน Hoppscotch Desktop:

1. คลิกโลโก้ Hoppscotch มุมซ้ายบน
2. เลือก **Add an instance**
3. ใส่ URL:
   - Desktop อยู่เครื่องเดียวกับ Docker: `http://localhost:3200`
   - Desktop อยู่คนละเครื่อง: `http://<SERVER-IP>:3200`
4. คลิก **Connect**
5. รอให้ Desktop ดาวน์โหลด self-hosted bundle

> `3038` ใช้สำหรับ Browser ส่วน `3200` ใช้สำหรับ Desktop ใน Compose แบบ multi-port นี้

หากใช้ domain เช่น `https://hoppscotch.example.com` ให้เพิ่ม Desktop origins:

```dotenv
WHITELISTED_ORIGINS=https://hoppscotch.example.com,app://hoppscotch_example_com,http://app.hoppscotch_example_com
```

- `app://hoppscotch_example_com` สำหรับ macOS/Linux
- `http://app.hoppscotch_example_com` สำหรับ Windows

หลังแก้ `.env`:

```bash
docker compose --profile default up -d --force-recreate
```

หากเพิ่มชื่อตัวแปรใหม่ ต้องเพิ่มชื่อนั้นใน `.env.example` แล้ว rebuild:

```bash
docker compose --profile default up --build -d
```

## 7. ใช้งานจากเครื่องอื่นใน LAN

หา IP ของ server:

Windows:

```powershell
ipconfig
```

macOS:

```bash
ipconfig getifaddr en0
```

Linux:

```bash
hostname -I
```

แก้ URL ใน `.env` จาก `localhost` เป็น IP/domain ที่ client เข้าถึงได้:

```dotenv
WHITELISTED_ORIGINS=http://192.168.1.50:3170,http://192.168.1.50:3038,http://192.168.1.50:3100,app://192_168_1_50_3200,http://app.192_168_1_50_3200
VITE_BASE_URL=http://192.168.1.50:3038
VITE_SHORTCODE_BASE_URL=http://192.168.1.50:3038
VITE_ADMIN_URL=http://192.168.1.50:3100
VITE_BACKEND_GQL_URL=http://192.168.1.50:3170/graphql
VITE_BACKEND_WS_URL=ws://192.168.1.50:3170/graphql
VITE_BACKEND_API_URL=http://192.168.1.50:3170/v1
```

เปิด firewall เฉพาะ trusted network:

- `3038/tcp` - Browser
- `3100/tcp` - Admin
- `3170/tcp` - Backend
- `3200/tcp` - Desktop bundle server

จาก client:

- Browser: `http://192.168.1.50:3038`
- Desktop: `http://192.168.1.50:3200`

Production ควรใช้ reverse proxy, domain และ HTTPS แทนการเปิดทุกพอร์ตสู่ Internet

## 8. คำสั่งดูแลระบบ

เริ่มของเดิม:

```bash
docker compose --profile default start
```

หยุดชั่วคราว:

```bash
docker compose --profile default stop
```

Restart:

```bash
docker compose --profile default restart
```

ดูสถานะและ log:

```bash
docker compose --profile default ps -a
docker compose --profile default logs -f
```

Rebuild หลังแก้ source หรือ `.env.example`:

```bash
docker compose --profile default up --build -d
```

ลบ containers/network:

```bash
docker compose --profile default down
```

> Compose ปัจจุบันยังไม่ได้ผูก PostgreSQL กับ named volume การใช้ `down` อาจทำให้ข้อมูลใน database container สูญหาย ใช้ `stop` สำหรับการหยุดทั่วไปและสำรองข้อมูลก่อน `down`

สำรองฐานข้อมูลบน macOS/Linux:

```bash
docker exec hoppscotchapi-hoppscotch-db-1 pg_dump -U postgres -d hoppscotch > hoppscotch-backup.sql
```

Windows PowerShell:

```powershell
docker exec hoppscotchapi-hoppscotch-db-1 pg_dump -U postgres -d hoppscotch |
  Set-Content -Encoding utf8 hoppscotch-backup.sql
```

## 9. แก้ปัญหา

### ไม่มี `.env.example`

Error ตัวอย่าง:

```text
failed to load file content from "/usr/src/app/.env.example"
```

ตรวจไฟล์:

```bash
ls -la .env .env.example
```

PowerShell:

```powershell
Get-Item .env, .env.example
```

ห้ามสร้าง `.env.example` เป็นไฟล์ว่าง เพราะ frontend ใช้รายชื่อตัวแปรตอน build

### Port ถูกใช้งานอยู่

Windows:

```powershell
Get-NetTCPConnection -State Listen |
  Where-Object LocalPort -In 3038,3100,3170,3200
```

macOS/Linux:

```bash
lsof -nP -iTCP:3038 -sTCP:LISTEN
lsof -nP -iTCP:3100 -sTCP:LISTEN
lsof -nP -iTCP:3170 -sTCP:LISTEN
lsof -nP -iTCP:3200 -sTCP:LISTEN
```

เปลี่ยนเฉพาะพอร์ตฝั่ง host:

```yaml
ports:
  - "3038:3000"
```

ฝั่งซ้ายคือ host ฝั่งขวาคือ container จากนั้นแก้ `VITE_BASE_URL`, `VITE_SHORTCODE_BASE_URL` และ `WHITELISTED_ORIGINS` ให้ตรงกัน

### PostgreSQL 5432 ชน

AIO ใช้ `hoppscotch-db:5432` ภายใน Docker network จึงไม่ต้อง publish PostgreSQL สู่ host โปรเจกต์ปัจจุบันไม่มี mapping `5432:5432`

### Desktop เชื่อมต่อไม่ได้

1. `hoppscotch-aio` ต้อง healthy
2. ตรวจ `http://localhost:3200`
3. ใช้พอร์ต `3200` ไม่ใช่ `3038`
4. ถ้าอยู่คนละเครื่อง ให้ใช้ IP/domain ไม่ใช่ `localhost`
5. เปิด firewall พอร์ต `3200`
6. ตรวจ `WHITELISTED_ORIGINS`
7. Recreate container หลังแก้ `.env`

### Browser เปิดได้แต่ Sign in ไม่ได้

```bash
curl -I http://localhost:3170
docker compose --profile default logs --tail=200 hoppscotch-aio
```

ตรวจ OAuth callback ให้ตรงทั้ง protocol, domain และ port

### Container ไม่ healthy

```bash
docker compose --profile default ps -a
docker compose --profile default logs --tail=300 hoppscotch-aio
docker compose --profile default logs --tail=300 hoppscotch-db
docker system df
```

## 10. ก่อนใช้งาน Production

1. เปลี่ยน `POSTGRES_PASSWORD=testpass` ใน `docker-compose.yml`
2. เปลี่ยน password เดียวกันใน `DATABASE_URL`
3. สุ่ม `DATA_ENCRYPTION_KEY` 32 ตัวอักษร
4. ใช้ domain และ HTTPS
5. จำกัด firewall โดยเฉพาะ Admin และ Backend
6. ตั้ง OAuth callbacks เป็น domain จริง
7. ตั้ง SMTP หากใช้ invitation หรือ email login
8. เพิ่ม persistent named volume ให้ PostgreSQL
9. สำรองฐานข้อมูลและทดสอบ restore
10. ห้าม commit `.env` หรือเผยแพร่ secrets

## เอกสารอ้างอิง

- [Community Edition prerequisites](https://docs.hoppscotch.io/documentation/self-host/community-edition/prerequisites)
- [Install and build Community Edition](https://docs.hoppscotch.io/documentation/self-host/community-edition/install-and-build)
- [Hoppscotch Desktop](https://docs.hoppscotch.io/documentation/clients/desktop/overview)
- [Connect Desktop](https://docs.hoppscotch.io/documentation/clients/desktop/setup)
- [Docker installation](https://docs.docker.com/engine/install/)
- [Hoppscotch source](https://github.com/hoppscotch/hoppscotch)
