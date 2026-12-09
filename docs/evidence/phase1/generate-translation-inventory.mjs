import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseSync } from 'vite';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/evidence/phase1');

function walkTsFiles(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, list);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      list.push(full);
    }
  }
  return list;
}

const BENGALI_CHAR = /[\u0980-\u09FF]/;
const LATIN_CHAR = /[A-Za-z]/;

function getStringLiteralValue(node) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0]?.value?.cooked ?? null;
  }
  return null;
}

function getLineNumber(content, offset) {
  if (typeof offset !== 'number' || offset <= 0) return 1;
  let line = 1;
  for (let i = 0; i < offset && i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function classifyPair(en, bn, relFile, line) {
  const notes = [`Source: ${relFile}:${line}`];
  if (!bn || !BENGALI_CHAR.test(bn)) {
    notes.push('Needs Bengali translation review (no Bengali script detected)');
  } else if (LATIN_CHAR.test(bn) && !/\b(TIN|NBR|A-Challan|Sonali|e-Return|PDF|CSV|OTP|SMS|ID|BIN|AY|UTC|QR)\b/i.test(bn)) {
    notes.push('Contains mixed Latin acronym/term in Bengali text');
  } else {
    notes.push('Verified EN/BN pair');
  }
  if (
    /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){2,}$/.test(en) &&
    !/^(?:Pay Income Tax|Pay income tax)$/.test(en) &&
    !/National Board of Revenue|Income Tax|Value Added Tax|Travel Tax|Gift Tax|Withholding Tax|Sonali Bank/.test(en)
  ) {
    notes.push('Title-case candidate for sentence-case check');
  }
  return notes.join('; ');
}

const TECHNICAL_NON_COPY_EXACT = new Set([
  'font-bengali',
  'text-taxpay-muted',
  'text-taxpay-text',
  'bg-white',
  'sr-only',
  'en-GB',
  'bn-BD',
  'en-BD',
  'en-US',
  'en',
  'bn',
  'UTC',
  'Asia/Dhaka',
]);

function isNonVisibleTechnicalString(value) {
  if (!value) return false;
  if (TECHNICAL_NON_COPY_EXACT.has(value)) return true;
  if (/^(?:https?:\/\/|mailto:|tel:|data:|\/[a-z0-9/_-]+|\?[a-z0-9_=&-]+)$/i.test(value)) return true;
  if (/^var\(--[a-z0-9-]+\)$/i.test(value) || /^['"][^'"]+['"](?:,\s*['"]?[^'"]+['"]?)+$/.test(value)) return true;
  const tokens = value.split(/\s+/).filter(Boolean);
  if (
    tokens.length >= 1 &&
    tokens.every((tok) => TECHNICAL_NON_COPY_EXACT.has(tok) || (/^[a-z0-9:._\-[\]/]+$/i.test(tok) && /[-:]/.test(tok)))
  ) {
    return true;
  }
  return false;
}

function extractTranslationPairs() {
  const files = walkTsFiles(path.join(ROOT, 'src')).sort();
  const seen = new Map();

  const recordPair = (enRaw, bnRaw, relFile, line) => {
    const en = String(enRaw ?? '').replace(/\s+/g, ' ').trim();
    const bn = String(bnRaw ?? '').replace(/\s+/g, ' ').trim();
    if (!en && !bn) return;
    if (en.length > 260 || bn.length > 260) return;
    if (!LATIN_CHAR.test(en) && !BENGALI_CHAR.test(bn)) return;
    if (/^[0-9\s.,:/-]+$/.test(en)) return;
    if (isNonVisibleTechnicalString(en) && !bn) return;
    if (isNonVisibleTechnicalString(en) && isNonVisibleTechnicalString(bn)) return;
    const key = `${en}|||${bn}`;
    if (!seen.has(key)) {
      seen.set(key, {
        en,
        bn,
        comment: classifyPair(en, bn, relFile, line),
      });
    }
  };

  for (const file of files) {
    const relFile = path.relative(ROOT, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    let program;
    try {
      program = parseSync(relFile, content).program;
    } catch {
      continue;
    }

    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      const line = getLineNumber(content, node.start);

      // 1. Call expressions like tr(en, bn), t(en, bn), pair(en, bn)
      if (node.type === 'CallExpression' && Array.isArray(node.arguments) && node.arguments.length >= 2) {
        const calleeName = node.callee?.type === 'Identifier' ? node.callee.name : '';
        if (/^(tr|t|pair|localize|label)$/.test(calleeName)) {
          const arg0 = getStringLiteralValue(node.arguments[0]);
          const arg1 = getStringLiteralValue(node.arguments[1]);
          if (arg0 !== null && arg1 !== null) {
            if (BENGALI_CHAR.test(arg1) || LATIN_CHAR.test(arg0)) {
              recordPair(arg0, arg1, relFile, line);
            }
          }
        }
      }

      // 2. Conditional expressions: bn ? 'বাংলা' : 'English' or language === 'bn' ? 'বাংলা' : 'English'
      if (node.type === 'ConditionalExpression') {
        const condText = content.slice(node.test?.start ?? 0, node.test?.end ?? 0);
        const whenTrue = getStringLiteralValue(node.consequent);
        const whenFalse = getStringLiteralValue(node.alternate);
        if (whenTrue !== null && whenFalse !== null) {
          if (/\bbn\b|language\s*===\s*['"]bn['"]/.test(condText)) {
            recordPair(whenFalse, whenTrue, relFile, line);
          } else if (/\ben\b|language\s*===\s*['"]en['"]/.test(condText)) {
            recordPair(whenTrue, whenFalse, relFile, line);
          } else if (BENGALI_CHAR.test(whenTrue) && LATIN_CHAR.test(whenFalse)) {
            recordPair(whenFalse, whenTrue, relFile, line);
          } else if (BENGALI_CHAR.test(whenFalse) && LATIN_CHAR.test(whenTrue)) {
            recordPair(whenTrue, whenFalse, relFile, line);
          }
        }
      }

      // 3. Object literals with { en, bn } or { labelEn, labelBn } or { titleEn, titleBn }
      if (node.type === 'ObjectExpression' && Array.isArray(node.properties)) {
        const props = new Map();
        for (const prop of node.properties) {
          if (prop?.type === 'Property') {
            const val = getStringLiteralValue(prop.value);
            if (val !== null) {
              const keyName =
                prop.key?.type === 'Identifier'
                  ? prop.key.name
                  : prop.key?.type === 'Literal'
                    ? String(prop.key.value)
                    : '';
              if (keyName) props.set(keyName, val);
            }
          }
        }
        const pairs = [
          ['en', 'bn'],
          ['labelEn', 'labelBn'],
          ['titleEn', 'titleBn'],
          ['nameEn', 'nameBn'],
          ['descriptionEn', 'descriptionBn'],
          ['paymentServiceEn', 'paymentServiceBn'],
          ['headNameEn', 'headNameBn'],
        ];
        for (const [enKey, bnKey] of pairs) {
          if (props.has(enKey) && props.has(bnKey)) {
            recordPair(props.get(enKey), props.get(bnKey), relFile, line);
          }
        }
      }

      for (const key of Object.keys(node)) {
        if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const item of child) visit(item);
        } else if (child && typeof child === 'object' && typeof child.type === 'string') {
          visit(child);
        }
      }
    };

    visit(program);
  }

  return [...seen.values()];
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compressed = zlib.deflateRawSync(uncompressed);
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildXlsxBuffer(rows) {
  const allRows = [
    ['Existing English text', 'Existing Bengali translation', 'Comments'],
    ...rows.map((r) => [r.en, r.bn, r.comment]),
  ];

  const sheetRowsXml = allRows
    .map((cols, idx) => {
      const rowNum = idx + 1;
      const cellsXml = cols
        .map((val, colIdx) => {
          const colLetter = String.fromCharCode(65 + colIdx);
          const styleAttr = rowNum === 1 ? ' s="1"' : '';
          return `<c r="${colLetter}${rowNum}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Translation Inventory" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="48" customWidth="1"/>
    <col min="2" max="2" width="48" customWidth="1"/>
    <col min="3" max="3" width="60" customWidth="1"/>
  </cols>
  <sheetData>${sheetRowsXml}</sheetData>
</worksheet>`;

  return createZipBuffer([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1 },
  ]);
}

const rows = extractTranslationPairs();
fs.mkdirSync(OUT_DIR, { recursive: true });

const csvLines = [
  ['Existing English text', 'Existing Bengali translation', 'Comments'].map(escapeCsvCell).join(','),
  ...rows.map((r) => [r.en, r.bn, r.comment].map(escapeCsvCell).join(',')),
];
const csvPath = path.join(OUT_DIR, 'phase1-translation-inventory.csv');
fs.writeFileSync(csvPath, '\uFEFF' + csvLines.join('\n') + '\n', 'utf8');

const xlsxPath = path.join(OUT_DIR, 'phase1-translation-inventory.xlsx');
fs.writeFileSync(xlsxPath, buildXlsxBuffer(rows));

console.log(`Generated ${rows.length} translation pairs:`);
console.log(` - ${csvPath} (${fs.statSync(csvPath).size} bytes)`);
console.log(` - ${xlsxPath} (${fs.statSync(xlsxPath).size} bytes)`);
