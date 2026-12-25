'use strict';
// เพิ่มเกมใหม่: วางไฟล์ games/<ชื่อ>.js ที่ export { meta, create } แล้วทำหน้าจอใน public/games/<ชื่อ>.js
const fs = require('fs');

const games = {};
for (const file of fs.readdirSync(__dirname)) {
  if (!file.endsWith('.js') || file === 'index.js') continue;
  const mod = require('./' + file);
  if (mod.meta) games[mod.meta.id] = mod;
}
const list = Object.values(games).map((g) => g.meta).sort((a, b) => a.order - b.order);

module.exports = { games, list };
