'use strict';
// Файлы делят одну область видимости: повтор имени ломает игру целиком.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['det', 'map', 'sim', 'ai', 'net', 'art', 'gfx', 'audio', 'overlay', 'ui', 'setup', 'lobby'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n');
new vm.Script(src); console.log('ок: синтаксис и имена');
// две функции с одним именем не дают ошибки синтаксиса: вторая молча заменяет первую
const seen = {}, dup = []; for (const m of src.matchAll(/^(?:async )?function (\w+)/gm)) seen[m[1]] ? dup.push(m[1]) : seen[m[1]] = 1;
if (dup.length) { console.log('ОШИБКА: повторные функции ' + dup); process.exit(1); } console.log('ок: функции не повторяются');
