# ระบบลงเวลาปฏิบัติงานออนไลน์ (ชุด GitHub Pages)
**หน่วยกู้ชีพ องค์การบริหารส่วนตำบลพลับพลาไชย**

โฟลเดอร์นี้ออกแบบมาเพื่ออัปโหลดขึ้น **GitHub Pages** โดยตรง โดยเชื่อมต่อฐานข้อมูล Google Sheets, Google Drive, Telegram Bot และระบบยืนยัน Admin PIN ผ่าน Google Apps Script Web App API

---

## รายการไฟล์ในชุด GitHub Pages (6 ไฟล์)
- `index.html` — หน้าลงเวลาปฏิบัติงาน + ประวัติวันนี้ + Dashboard ผู้บริหาร (รวมสมบูรณ์ในตัว)
- `report.html` — หน้ารายงานเอกสารราชการ A4 (พิมพ์/PDF, ส่งออก Excel `.CSV` และ Word `.DOC`)
- `admin.html` — ศูนย์ผู้ดูแลระบบ (บุคลากร, เช็กลิสต์ตามตำแหน่ง, ตั้งค่า/Telegram/PIN, ปิดเวรค้าง, บำรุงรักษา)
- `config.js` — ไฟล์เก็บลิงก์ Google Apps Script Web App API (`GAS_API_URL`) จุดเดียว
- `manifest.json` และ `icon.svg` — ไฟล์ตั้งค่า PWA สำหรับติดตั้งลงหน้าจอมือถือ (Add to Home Screen)

---

## ขั้นตอนการติดตั้งและเปิดใช้งาน

### ขั้นตอนที่ 1: อัปเดต `Code.gs` บน Google Apps Script (สำคัญมาก)
1. เปิดโปรเจกต์ Google Apps Script ของคุณ → นำไฟล์ `Code.gs` ฉบับล่าสุด (จากโฟลเดอร์หลักด้านนอก) ไปวางทับไฟล์ `Code.gs` / `รหัส.gs` แล้วกด **Save (`Ctrl+S`)**
2. กดรันฟังก์ชัน **`setupSystem`** 1 ครั้ง (เพื่อสร้างชีต `position_checklists`, ตั้งค่ารหัส PIN ผู้บริหารเริ่มต้น **`495000`** ในชีต `data_list` ช่อง `B3` และติดตั้งโครงสร้างครบทั้งหมด)
   - *การเปลี่ยนรหัส PIN ผู้บริหาร:* เปิดแก้โดยตรงในชีต `data_list` ช่อง `B3` ได้ทันที (มีผลทันทีและรองรับเลข `0` นำหน้า) หรือเปลี่ยนผ่านหน้า Admin → ตั้งค่า → เปลี่ยนรหัส PIN ผู้บริหาร
   - *ความปลอดภัย:* แนะนำจำกัดสิทธิ์แชร์ไฟล์ Google Sheet นี้เฉพาะผู้ดูแลระบบ/ผู้บริหาร และป้องกันหรือซ่อนชีต `data_list`
3. กด **Deploy → Manage deployments → กดรูปดินสอ (Edit)** ที่ Deployment เดิม → เลือก **Version: New version** → ตรวจสอบว่า:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - กด **Deploy** *(URL เดิมจะไม่เปลี่ยน และจะเปิดรับ API จาก GitHub Pages ครบทั้ง 30 คำสั่ง)*

### ขั้นตอนที่ 2: อัปโหลดไฟล์ขึ้น GitHub
1. สมัคร/เข้าสู่ระบบ [github.com](https://github.com) → กด **New repository** (ตั้งชื่อเช่น `ems-plabplachai-checkin`, เลือก **Public** เพื่อใช้ GitHub Pages ฟรี)
2. กด **uploading an existing file** (หรือ **Add file → Upload files**)
3. ลากเฉพาะไฟล์ทั้งหมดในโฟลเดอร์ **`github-pages/`** (`index.html`, `report.html`, `admin.html`, `config.js`, `manifest.json`, `icon.svg`, `README.md`) วางลงไป → กด **Commit changes**
   > **คำเตือนด้านความปลอดภัย:** ห้ามอัปโหลดไฟล์ `.txt` เดิม (เช่น `code.txt`) ขึ้น GitHub เด็ดขาด

### ขั้นตอนที่ 3: เปิด GitHub Pages
1. ใน Repository ของคุณ ไปที่ **Settings → Pages**
2. ช่อง **Source** เลือก **Deploy from a branch**
3. ช่อง **Branch** เลือก **`main`** และโฟลเดอร์ **`/ (root)`** → กด **Save**
4. รอประมาณ 1–2 นาที แล้วรีเฟรชหน้า Settings → Pages จะได้ลิงก์เว็บไซต์ เช่น  
   `https://<ชื่อบัญชี>.github.io/ems-plabplachai-checkin/`

### ลิงก์เข้าใช้งานแต่ละหน้าบน GitHub Pages
- หน้าลงเวลา (หน้าหลัก): `index.html`
- หน้า Dashboard ผู้บริหาร: `index.html?page=dashboard`
- หน้าประวัติวันนี้: `index.html?page=history`
- หน้ารายงานราชการ A4: `report.html`
- ศูนย์ผู้ดูแลระบบ Admin: `admin.html`

---

## การเปลี่ยนลิงก์ Google Apps Script ในอนาคต
เปิดแก้ไขเฉพาะไฟล์ **`config.js`** บรรทัด `GAS_API_URL` เพียงจุดเดียว ทุกหน้าจะเชื่อมต่อ URL ใหม่โดยอัตโนมัติครับ
