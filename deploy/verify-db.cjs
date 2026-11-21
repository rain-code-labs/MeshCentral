// 对比 NeDB 备份库与当前库的去重记录，确认数据是否完整
const fs = require('fs');

function load(p) {
    const out = {};
    if (!fs.existsSync(p)) return out;
    const txt = fs.readFileSync(p, 'utf8');
    for (const line of txt.split('\n')) {
        if (!line.trim()) continue;
        let d;
        try { d = JSON.parse(line); } catch (e) { continue; }
        if (d && d._id) { out[d._id] = d; }
    }
    return out;
}

function stat(o) {
    const c = {};
    for (const id in o) { const t = o[id].type || '(default)'; c[t] = (c[t] || 0) + 1; }
    return c;
}

const backupPath = process.argv[2];
const livePath = process.argv[3];
const b = load(backupPath);
const l = load(livePath);

const sb = stat(b), sl = stat(l);
console.log('备份库记录: ' + Object.keys(b).length + '  当前库记录: ' + Object.keys(l).length);
console.log('备份 type 统计: ' + JSON.stringify(sb));
console.log('当前 type 统计: ' + JSON.stringify(sl));
console.log('');

const types = new Set([...Object.keys(sb), ...Object.keys(sl)]);
let problem = 0;
for (const t of types) {
    const idsB = Object.keys(b).filter(id => (b[id].type || '(default)') === t);
    const idsL = Object.keys(l).filter(id => (l[id].type || '(default)') === t);
    const missing = idsB.filter(id => !l[id]);
    const added = idsL.filter(id => !b[id]);
    const status = missing.length === 0 ? 'OK' : '!! 缺失 ' + missing.length;
    console.log('  ' + t.padEnd(14) + ' 备份 ' + String(idsB.length).padStart(4) +
        '  当前 ' + String(idsL.length).padStart(4) + '   ' + status +
        (added.length ? '  (新增 ' + added.length + ')' : ''));
    if (missing.length) {
        problem++;
        console.log('     缺失 _id 示例: ' + missing.slice(0, 5).join(', '));
        for (const id of missing.slice(0, 3)) {
            console.log('       ' + id + ' => ' + JSON.stringify(b[id]).slice(0, 200));
        }
    }
}

console.log('');
// 设备名对比
const namesB = Object.values(b).filter(d => d.type === 'node').map(d => d.name).sort();
const namesL = Object.values(l).filter(d => d.type === 'node').map(d => d.name).sort();
const nameMissing = namesB.filter(n => !namesL.includes(n));
console.log('设备名: 备份 ' + namesB.length + ' 个, 当前 ' + namesL.length + ' 个, 缺失 ' + nameMissing.length + ' 个');
if (nameMissing.length) console.log('  缺失设备: ' + nameMissing.slice(0, 20).join(' / '));

const usersB = Object.values(b).filter(d => d.type === 'user').map(d => d.name).sort();
const usersL = Object.values(l).filter(d => d.type === 'user').map(d => d.name).sort();
console.log('用户: 备份 [' + usersB.join(', ') + ']');
console.log('      当前 [' + usersL.join(', ') + ']');

console.log('');
console.log(problem === 0 ? '结论: 备份库中的所有记录在当前库中均存在（文件变小是 NeDB 压缩所致）' : '结论: 发现记录缺失，需要回滚排查！');
process.exit(problem === 0 ? 0 : 2);
