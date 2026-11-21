// Offline display-text generator: preserve source structure, comments and functional attributes.
// 用法：cd tools && npm install && node generate-chinese.cjs
// 说明：会把命中 translate.json / appearance-zh-chs.json 的显示文案写入 views/translations/*_zh-chs.handlebars。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const context = { exports: {}, module: {} }; context.module.exports = context.exports;
vm.runInNewContext(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'], context);
const acorn = context.exports;
const translations = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'translate/translate.json'))).strings.filter(e => e.en && e['zh-chs']).map(e => [e.en, e['zh-chs']]));
Object.assign(translations, JSON.parse(fs.readFileSync(path.join(root, 'translate/appearance-zh-chs.json'))));
const report = { templates: [], missing: new Set(), substitutions: 0, placeholderWarnings: [], protectedConstants: new Set() };
// Display labels whose assignments and comparisons are localized together.
const comparedLabels = new Set(['Unknown', 'Zoom-in to extent', 'Zoom-out to extent']);
function translateScript(source, name) {
    if (!source.trim()) return source;
    const ast = acorn.parse(source.replace(/\{\{\{[^{}]+\}\}\}|\{\{[^{}]+\}\}/g, m => 'null'.padEnd(m.length)), { ecmaVersion: 'latest', allowReturnOutsideFunction: true });
    const protectedValues = new Set(['Enter']);
    function visit(node, parent) {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'Literal' && typeof node.value === 'string' && !comparedLabels.has(node.value)) {
            if ((parent?.type === 'BinaryExpression' && parent.operator !== '+') || parent?.type === 'SwitchCase' ||
                (parent?.type === 'Property' && parent.key === node) || parent?.type === 'MemberExpression' ||
                (parent?.type === 'CallExpression' && /send|post|emit|setAttribute|querySelector|getElement|putstore|setItem|JSON/.test(source.slice(parent.callee.start, parent.callee.end)))) protectedValues.add(node.value);
        }
        for (const value of Object.values(node)) {
            if (Array.isArray(value)) value.forEach(child => visit(child, node));
            else if (value && typeof value === 'object') visit(value, node);
        }
    }
    visit(ast);
    const tokens = [...acorn.tokenizer(source, { ecmaVersion: 'latest' })], edits = [];
    for (const token of tokens) {
        if (token.type.label !== 'string' || source[token.start] !== '"') continue;
        const en = source.slice(token.start + 1, token.end - 1), zh = translations[en];
        if (protectedValues.has(token.value)) { if (zh) report.protectedConstants.add(token.value); continue; }
        if (zh && zh !== en) {
            if (JSON.stringify(en.match(/\{\d+\}/g)?.sort()) !== JSON.stringify(zh.match(/\{\d+\}/g)?.sort())) report.placeholderWarnings.push({ name, en, zh });
            edits.push({ start: token.start, end: token.end, value: '"' + zh + '"' });
        } else if (/[a-z]{2,}/i.test(en)) report.missing.add(en);
    }
    let out = source;
    for (const e of edits.slice().reverse()) out = out.slice(0, e.start) + e.value + out.slice(e.end);
    const changed = [...acorn.tokenizer(out, { ecmaVersion: 'latest' })], starts = new Set(edits.map(e => e.start));
    assert.equal(tokens.length, changed.length, name + ': token count');
    tokens.forEach((t, i) => {
        assert.equal(t.type.label, changed[i].type.label, name + ': token type');
        if (!starts.has(t.start)) assert.equal(source.slice(t.start, t.end), out.slice(changed[i].start, changed[i].end), name + ': non-display token');
    });
    report.substitutions += edits.length;
    return out;
}
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
    const page = await browser.newPage(), dest = path.join(root, 'views/translations');
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(path.join(root, 'views')).filter(n => n.endsWith('.handlebars'))) {
        const source = fs.readFileSync(path.join(root, 'views', name), 'utf8');
        const withScripts = source.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi, (_, open, body, close) => open + translateScript(body, name) + close);
        const result = await page.evaluate(({ html, table }) => {
            const decoder = document.createElement('textarea'), missing = [], stack = [];
            const decode = s => { decoder.innerHTML = s; return decoder.value; };
            const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            const translate = s => {
                const decoded = decode(s), text = decoded.trim().split('\\r').join('').split('\\n').join('').trim();
                if (!text || text.length >= 8000 || text.includes('{{')) return s;
                if (table[text]) return s.match(/^\s*/)[0] + escape(table[text]) + s.match(/\s*$/)[0];
                if (/[a-z]{2,}/i.test(text)) missing.push(text);
                return s;
            };
            // Raw script/style blocks, comments and Handlebars tokens are opaque.
            const parts = html.match(/\{\{!--[\s\S]*?--\}\}|<!--[\s\S]*?-->|\{\{\{[\s\S]*?\}\}\}|\{\{[\s\S]*?\}\}|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<(?:[^<>"']|"[^"]*"|'[^']*')+>|[^<{]+|[<{]/gi) || [];
            let output = '';
            for (let part of parts) {
                if (/^(?:\{\{|<!--|<!|<script\b|<style\b)/i.test(part)) { output += part; continue; }
                const closing = part.match(/^<\/([\w:-]+)/);
                if (closing) {
                    const at = stack.map(e => e.tag).lastIndexOf(closing[1].toLowerCase());
                    if (at >= 0) stack.length = at;
                } else if (/^<[a-z]/i.test(part)) {
                    const tag = part.match(/^<([\w:-]+)/)[1].toLowerCase();
                    const attrs = [...part.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
                    const values = Object.fromEntries(attrs.map(m => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
                    const ignore = stack.some(e => e.ignore) || values.notrans === '1' || values.type === 'hidden';
                    if (!ignore) for (const m of attrs.reverse()) {
                        const attr = m[1].toLowerCase();
                        if (!['placeholder', 'title', 'aria-label', 'alt'].includes(attr) && !(attr === 'value' && tag === 'input' && ['button', 'submit', 'reset'].includes(values.type))) continue;
                        const before = m[2] ?? m[3] ?? m[4], after = translate(before);
                        if (after !== before) part = part.slice(0, m.index) + ' ' + m[1] + '="' + after + '"' + part.slice(m.index + m[0].length);
                    }
                    if (tag === 'html') part = /\slang\s*=/.test(part) ? part.replace(/\slang\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/, ' lang="zh-CN"') : part.replace(/>$/, ' lang="zh-CN">');
                    if (!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !/\/>$/.test(part)) stack.push({ tag, ignore });
                } else if (!stack.some(e => e.ignore)) part = translate(part);
                output += part;
            }
            return { html: output, missing };
        }, { html: withScripts, table: translations });
        const comments = text => text.match(/\{\{!--[\s\S]*?--\}\}|<!--[\s\S]*?-->/g) || [];
        const placeholders = text => (text.match(/\{\{\{[^{}]+\}\}\}|\{\{[^{}]+\}\}/g) || []).sort();
        assert.deepEqual(comments(withScripts), comments(result.html), name + ': comments');
        assert.deepEqual(placeholders(withScripts), placeholders(result.html), name + ': placeholders');
        result.missing.forEach(s => report.missing.add(s));
        fs.writeFileSync(path.join(dest, name.replace('.handlebars', '_zh-chs.handlebars')), result.html);
        report.templates.push(name);
    }
    await browser.close();
    report.missing = [...report.missing].sort(); report.protectedConstants = [...report.protectedConstants].sort();
    fs.writeFileSync(path.join(__dirname, 'chinese-generation-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ templates: report.templates.length, substitutions: report.substitutions, warnings: report.placeholderWarnings, protectedConstants: report.protectedConstants, untranslated: report.missing.length }, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; });
