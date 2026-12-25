# ตัดแปะ! — เกมการ์ดกระดาษออนไลน์ 2–4 คน

## เล่นบนเครื่องตัวเอง (ต้องมี Node.js 18+)
    npm install
    npm start
เปิด http://localhost:3000 (ทดสอบคนเดียวได้โดยเปิดหลายแท็บใหม่ อย่าใช้ "ทำสำเนาแท็บ")
เพื่อนที่ใช้ Wi-Fi เดียวกันเข้าได้ที่ http://<IP เครื่องคุณ>:3000

## ให้เพื่อนเล่นผ่านอินเทอร์เน็ต (ตัวอย่าง: Render)
1. อัปโหลดโฟลเดอร์นี้ขึ้น GitHub (ไม่ต้องอัปโหลด node_modules)
2. render.com > New > Web Service > เลือก repo
3. Build Command: npm install · Start Command: npm start · Instance: Free
4. ส่งลิงก์ที่ได้ให้เพื่อน

แผนฟรีจะพักเครื่องเมื่อไม่มีการใช้งาน 15 นาที เปิดครั้งถัดไปรอประมาณ 1 นาที

## ข้อจำกัด
- ห้องเก็บในหน่วยความจำ เซิร์ฟเวอร์รีสตาร์ทแล้วเกมหาย และควรรันแค่ 1 instance
- คนหลุด ระบบเล่นแทนหลัง 30 วินาที กลับเข้ามาด้วยรหัสห้องและชื่อเดิมได้
- ชื่อและลายไพ่ออกแบบใหม่ ไม่ใช่ผลิตภัณฑ์ UNO

## โครงสร้าง
- game.js  กติกาทั้งหมด
- server.js  ห้อง / การเชื่อมต่อ
- public/  หน้าเกม
- test/  npm test (กติกา) · test/e2e.py (เล่นจริง 4 เบราว์เซอร์ ต้องมี Playwright)

## หลายเกมในเว็บเดียว

คนสร้างห้องเป็นคนเลือกเกม และเปลี่ยนเกมได้ในห้องรอโดยไม่ต้องสร้างห้องใหม่
ตอนนี้มี ตัดแปะ! (games/uno.js) และ ประทัดซ่อน! (games/boom.js)

### เพิ่มเกมใหม่
1. `games/<id>.js` export `{ meta, create }` (ดู `games/boom.js`): game ต้องมี `act`, `view`, `drainEvents`, `drainPrivates`, `isOver`, `waitingOn`, `autoAct`, `removePlayer`, `deadline`, `timeout`
2. `public/games/<id>.js` ลงทะเบียน `GAMES.<id> = { rules, mount, render, private }`
3. ใส่ `<script>` ใน `public/index.html`
