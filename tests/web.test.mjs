import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const require = createRequire(import.meta.url);
const engine = require('../public/pinyin-dict.js');

test('dictionary stats cover >= 8000 Hanzi and >= 5000 polyphone phrases', () => {
  const stats = engine.getStats();
  assert.ok(stats.charCount >= 8000, `expected >= 8000 chars, got ${stats.charCount}`);
  assert.ok(stats.phraseCount >= 5000, `expected >= 5000 phrases, got ${stats.phraseCount}`);
  assert.deepEqual(stats.styles, ['TONE', 'TONE2', 'TONE3', 'NORMAL', 'FIRST_LETTER']);
  assert.equal(stats.maxChars, 50000);
});

test('all 5 Pinyin styles convert Mandarin, ü vowels, and polyphones accurately', () => {
  const sample = '中文银行重要绿女你好';
  assert.equal(engine.convertText(sample, 'TONE'), 'zhōng wén yín háng zhòng yào lǜ nǚ nǐ hǎo');
  assert.equal(engine.convertText(sample, 'TONE2'), 'zho1ng we2n yi2n ha2ng zho4ng ya4o lv4 nv3 ni3 ha3o');
  assert.equal(engine.convertText(sample, 'TONE3'), 'zhong1 wen2 yin2 hang2 zhong4 yao4 lv4 nv3 ni3 hao3');
  assert.equal(engine.convertText(sample, 'NORMAL'), 'zhong wen yin hang zhong yao lv nv ni hao');
  assert.equal(engine.convertText(sample, 'FIRST_LETTER'), 'z w y h z y l n n h');
});

test('polyphone disambiguation resolves context-dependent readings', () => {
  assert.equal(engine.convertText('音乐', 'TONE'), 'yīn yuè');
  assert.equal(engine.convertText('长大', 'TONE'), 'zhǎng dà');
  assert.equal(engine.convertText('便宜', 'TONE'), 'pián yi');
  assert.equal(engine.convertText('会计', 'TONE'), 'kuài jì');
  assert.equal(engine.convertText('出差', 'TONE'), 'chū chāi');
});

test('Ruby HTML output generates valid <ruby> tags and escapes XSS payloads', () => {
  const { tokens } = engine.tokenize('你好<script>alert(1)</script>', 'TONE');
  const html = engine.toRubyHtml(tokens);
  assert.match(html, /<ruby class="tone-3" data-tone="3">你<rp>\(<\/rp><rt>nǐ<\/rt><rp>\)<\/rp><\/ruby>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('Markdown table and Anki TSV export produce clean study artifacts', () => {
  const { tokens } = engine.tokenize('你好世界！\n学习中文很有意思。', 'TONE');
  const md = engine.toMarkdownTable(tokens);
  assert.match(md, /^\| 汉字 \/ Chinese \| 拼音 \/ Pinyin \| 声调序列 \/ Tones \|/m);
  assert.match(md, /\| 你好世界！ \| nǐ hǎo shì jiè ！ \| 3-3-4-4 \|/);

  const tsv = engine.toAnkiTsv(tokens);
  const rows = tsv.split('\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].split('\t'), ['你好世界！', 'nǐ hǎo shì jiè ！', '3-3-4-4', 'pinyin-tool']);
  assert.deepEqual(rows[1].split('\t'), ['学习中文很有意思。', 'xué xí zhōng wén hěn yǒu yì si 。', '2-2-1-2-3-3-4-5', 'pinyin-tool']);
});

test('partial detection flags unmapped rare CJK and mixed EN+CJK without false alarms on punctuation', () => {
  const clean = engine.tokenize('学习中文，你好世界！', 'TONE');
  assert.equal(clean.stats.isPartial, false);
  assert.equal(clean.stats.unknownCjkCount, 0);

  const partial = engine.tokenize('Hello 世界 𠮷', 'TONE');
  assert.equal(partial.stats.isPartial, true);
  assert.equal(partial.stats.hasUnknownCjk, true);
  assert.deepEqual(partial.stats.unknownChars, ['𠮷']);
  assert.equal(partial.stats.hasMixedAlnum, true);
  assert.equal(partial.stats.convertedCount, 2);
});

test('offline Traditional <-> Simplified conversion works accurately', () => {
  assert.equal(engine.toSimplified('學習漢語拼音標註練習'), '学习汉语拼音标注练习');
  assert.equal(engine.toTraditional('学习中文'), '學習中文');
});

test('frontend JS has zero unsafe DOM HTML sinks and enforces CJK IME guard', () => {
  const appJs = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');
  const dictJs = fs.readFileSync(path.join(PUBLIC_DIR, 'pinyin-dict.js'), 'utf8');

  for (const [name, src] of [['app.js', appJs], ['pinyin-dict.js', dictJs]]) {
    assert.doesNotMatch(src, /\.innerHTML\b/, `${name} must not use .innerHTML`);
    assert.doesNotMatch(src, /\.outerHTML\b/, `${name} must not use .outerHTML`);
    assert.doesNotMatch(src, /\bdocument\.write\b/, `${name} must not use document.write`);
  }

  assert.match(appJs, /isComposing/);
  assert.match(appJs, /keyCode\s*===\s*229/);
  assert.match(appJs, /compositionstart/);
  assert.match(appJs, /compositionend/);
  assert.match(appJs, /AbortController/);
});

test('SEO/GEO artifacts, zero-CDN, zturnsgo.com UTM links, and zero China-city literals', () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const llms = fs.readFileSync(path.join(PUBLIC_DIR, 'llms.txt'), 'utf8');
  const robots = fs.readFileSync(path.join(PUBLIC_DIR, 'robots.txt'), 'utf8');
  const sitemap = fs.readFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), 'utf8');
  const css = fs.readFileSync(path.join(PUBLIC_DIR, 'styles.css'), 'utf8');
  const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');

  const canonical = 'https://shengdabai.github.io/Pinyin-Tool/';
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`));
  assert.ok(llms.includes(canonical));
  assert.ok(robots.includes(`Sitemap: ${canonical}sitemap.xml`));
  assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));

  // JSON-LD & SEO tags
  assert.ok(html.includes('"@type": "WebApplication"'));
  assert.ok(html.includes('"@type": "FAQPage"'));
  assert.ok(html.includes('property="og:title"'));
  assert.ok(html.includes('name="twitter:card"'));
  assert.ok(html.includes('class="skip-link"'));
  assert.ok(html.includes('<main id="main-content"'));

  // Zero CDN scripts/stylesheets
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:\/\//i);
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:\/\//i);

  // Authentic zturnsgo.com UTM funnel & zero fake pricing
  assert.doesNotMatch(html, /pinyin-tool\.com|教师版|¥49/);
  assert.ok(html.includes('utm_source=pinyin-tool&amp;utm_medium=tool&amp;utm_campaign=study-cta'));
  assert.ok(html.includes('$119'));
  assert.ok(html.includes('$490'));
  assert.ok(html.includes('$79'));
  assert.ok(html.includes('Waffo Mandarin Digital Study Packs'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('tony@zturnsgo.com'));

  // CSS craft checks
  assert.ok(css.includes(':focus-visible'));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('overflow-wrap: anywhere'));

  // Zero banned China-city literals in public/
  const cityRe = /\u5317\u4eac|\u4e0a\u6d77|\u6df1\u5733|\u676d\u5dde|\u5e7f\u5dde/;
  for (const fname of ['index.html', 'styles.css', 'app.js', 'pinyin-dict.js', 'llms.txt', 'robots.txt', 'sitemap.xml']) {
    const content = fs.readFileSync(path.join(PUBLIC_DIR, fname), 'utf8');
    assert.doesNotMatch(content, cityRe, `public/${fname} must not contain China-city literals`);
  }

  // Dockerfile serves public/ on 7860
  assert.ok(dockerfile.includes('EXPOSE 7860'));
  assert.ok(dockerfile.includes('http.server'));
  assert.ok(dockerfile.includes('public'));
});
