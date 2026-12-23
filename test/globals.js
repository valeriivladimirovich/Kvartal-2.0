'use strict';
// Файлы делят одну область видимости: повтор имени ломает игру целиком.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['det', 'map', 'sim', 'ai', 'net', 'models', 'gfx', 'audio', 'overlay', 'ui', 'lobby'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n');
new vm.Script(src); console.log('ок: синтаксис и имена');
