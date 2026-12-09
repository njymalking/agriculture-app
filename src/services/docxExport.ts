import JSZip from 'jszip';
import type { ReportFullData } from '../types/agri';
import { bytesToBase64, decodeBeneficiaries, getImageDimensions, imageMime } from '../data/fieldSpec';
import { xmlEscape, triggerBlobDownload } from './excelExport';

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

function para(value: unknown, opts?: { bold?: boolean; size?: number; align?: 'right' | 'center' | 'left' }): string {
  const bold = opts?.bold ?? false;
  const size = opts?.size ?? 22;
  const align = opts?.align ?? 'right';
  const parts = (value == null ? '' : String(value)).split('\n');
  return `<w:p><w:pPr><w:bidi/><w:spacing w:after="40" w:before="40"/><w:jc w:val="${align}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${bold ? '<w:b/><w:bCs/>' : ''}</w:rPr>${parts.map((t) => `<w:t xml:space="preserve">${xmlEscape(t)}</w:t>`).join('<w:br/>')}</w:r></w:p>`;
}

function cell(
  body: string,
  width: number,
  opts?: { green?: boolean; span?: number; merge?: 'restart' | 'continue' | '' },
): string {
  const span = opts?.span ?? 1;
  const merge = opts?.merge ?? '';
  const green = opts?.green ?? false;
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${merge ? `<w:vMerge${merge === 'restart' ? ' w:val="restart"' : ''}/>` : ''}${green ? '<w:shd w:fill="96CE57"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`;
}

function row(cells: string[]): string {
  return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join('')}</w:tr>`;
}

function table(widths: number[], rows: string[], borders = true): string {
  const total = widths.reduce((a, b) => a + b, 0);
  const borderXml = borders
    ? `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="222222"/>`).join('')}</w:tblBorders>`
    : '';
  return `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/>${borderXml}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
}

export async function exportReportsDocx(reports: ReportFullData[]): Promise<void> {
  if (reports.length === 0 || reports.length > 10) {
    throw new Error('اختر من تقرير واحد إلى 10 تقارير');
  }

  const zip = new JSZip();
  const relationships: string[] = [];
  const mediaCache = new Map<string, { rel: string; name: string; w: number; h: number }>();
  let mediaId = 0;
  let drawingId = 0;
  let uniqueMediaBytes = 0;

  async function addPicture(bytes: Uint8Array, alt: string, maxW: number, maxH: number): Promise<string> {
    const mime = imageMime(bytes);
    if (!mime) throw new Error('صيغة الصورة غير صالحة');
    const key = `${bytes.length}:${bytesToBase64(bytes)}`;
    let entry = mediaCache.get(key);
    if (!entry) {
      uniqueMediaBytes += bytes.length;
      if (uniqueMediaBytes > 15_000_000) {
        throw new Error('الصور تتجاوز حد التصدير؛ اختر تقارير أقل');
      }
      const dims = await getImageDimensions(bytes);
      if (dims.width <= 0 || dims.height <= 0) throw new Error('أبعاد الصورة غير صالحة');
      const id = ++mediaId;
      const name = `image${id}${mime === 'image/png' ? '.png' : '.jpg'}`;
      const rel = `rId${id}`;
      zip.file(`word/media/${name}`, bytes);
      relationships.push(`<Relationship Id="${rel}" Type="${NS_R}/image" Target="media/${name}"/>`);
      entry = { rel, name, w: dims.width, h: dims.height };
      mediaCache.set(key, entry);
    }

    const ratio = entry.w / entry.h;
    const width = Math.max(1, Math.min(maxW, Math.round(maxH * ratio < maxW ? maxH * ratio : maxW)));
    const height = Math.max(1, Math.min(maxH, Math.round(width / ratio)));
    const cx = width * 635;
    const cy = height * 635;
    const n = ++drawingId;

    return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Image ${n}" descr="${xmlEscape(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${entry.name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${entry.rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }

  const widths = [2300, 1200, 1200, 1900, 3400];
  const headerRow = (labels: string[], ws: number[]) =>
    row(labels.map((lbl, j) => cell(para(lbl, { bold: true, align: 'center', size: 20 }), ws[j], { green: true })));

  let body = '';
  for (let i = 0; i < reports.length; i++) {
    const r = reports[i];
    const v = r.values;
    if (i > 0) body += '<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';

    const headCells: string[] = [];
    for (const k of ['right', 'center', 'left'] as const) {
      const logoBytes = v[`${k}_logo`];
      const picXml =
        logoBytes && logoBytes.length > 0 ? await addPicture(logoBytes, `شعار ${k}`, 3000, 1200) : '';
      const hdrText = k === 'center' ? 'بسم الله الرحمن الرحيم' : v[`${k}_header`];
      headCells.push(cell(picXml + para(hdrText, { bold: true, align: 'center' }), 3333));
    }
    body += table([3333, 3333, 3333], [row(headCells)], false);
    body += para(`التقرير الفني — ${r.id}`, { bold: true, size: 26, align: 'center' });
    if (v.status !== 'approved') {
      body += para('مسودة — غير معتمدة', { bold: true, align: 'center' });
    }

    const dates = [v.display_hijri_date, v.activity_date].filter(Boolean).join('\n');
    const place = [v.isolation, v.village].filter(Boolean).join(' / ');

    body += table(widths, [
      row([cell(para('النشاط:', { bold: true, align: 'center' }), 10000, { green: true, span: 5 })]),
      headerRow(['التاريخ', 'المحافظة', 'المديرية', 'العزلة / قرية', 'وصف النشاط'], widths),
      row([
        ...[dates, v.governorate, v.district, place].map((val, idx) => cell(para(val), widths[idx])),
        cell(para(v.description), 3400, { merge: 'restart' }),
      ]),
      row([
        ...['المؤشر', 'وحدة القياس', 'المنجز', 'منفذ النشاط'].map((lbl, idx) =>
          cell(para(lbl, { bold: true, align: 'center', size: 20 }), widths[idx], { green: true }),
        ),
        cell(para(''), 3400, { merge: 'continue' }),
      ]),
      row([
        ...[v.indicator, v.unit, v.achieved, v.executor].map((val, idx) => cell(para(val), widths[idx])),
        cell(para(''), 3400, { merge: 'continue' }),
      ]),
      headerRow(['دور مدير المديرية', 'دور المنسق', 'دور الجمعية', 'المشاكل والمعوقات', 'المخرج والنتائج من النشاط المنفذ'], widths),
      row([
        ...[v.director_role, v.coordinator_role, v.association_role, v.challenges, v.outcomes].map((val, idx) =>
          cell(para(val), widths[idx]),
        ),
      ]),
    ]);

    body += para('المؤيدات المستندية (صور – مخرجات ومرفقات)', { bold: true, align: 'center' });
    if (r.images.length === 0) {
      body += para('لا توجد صور مرفقة', { align: 'center' });
    }
    for (let j = 0; j < r.images.length; j += 2) {
      const pair = r.images.slice(j, j + 2);
      const maxW = pair.length === 1 && r.images.length === 1 ? 9700 : 4700;
      const cells: string[] = [];
      for (const img of pair) {
        const pic = await addPicture(img.bytes, 'صورة ميدانية', maxW, 4200);
        cells.push(cell(pic + para(img.caption, { align: 'center', size: 18 }), maxW + 200));
      }
      body += table(Array(pair.length).fill(maxW + 200), [row(cells)]);
      body += para('');
    }

    const beneficiaries = decodeBeneficiaries(v.beneficiaries_json);
    const namesList = Object.values(beneficiaries);
    if (namesList.length > 0) {
      body += para(`المزارعون المستفيدون من النشاط — العدد: ${namesList.length}`, { bold: true, align: 'center' });
      namesList.forEach((name, idx) => {
        body += para(`${idx + 1} — ${name}`, { align: 'right' });
      });
    }
  }

  const pageBorders = ['top', 'left', 'bottom', 'right']
    .map((s) => `<w:${s} w:val="double" w:sz="6" w:space="16" w:color="222222"/>`)
    .join('');

  const stylesRelId = `rId${mediaId + 1}`;
  relationships.push(`<Relationship Id="${stylesRelId}" Type="${NS_R}/styles" Target="styles.xml"/>`);

  zip.file(
    'word/styles.xml',
    `${XML_DECL}<w:styles xmlns:w="${NS_W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`,
  );
  zip.file(
    'word/document.xml',
    `${XML_DECL}<w:document xmlns:w="${NS_W}" xmlns:r="${NS_R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:bidi/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="950" w:right="950" w:bottom="950" w:left="950" w:header="400" w:footer="400"/><w:pgBorders w:offsetFrom="page">${pageBorders}</w:pgBorders></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    '[Content_Types].xml',
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `${XML_DECL}<Relationships xmlns="${NS_PKG}"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `${XML_DECL}<Relationships xmlns="${NS_PKG}">${relationships.join('')}</Relationships>`,
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  triggerBlobDownload(blob, `agriculture_reports_${Date.now()}.docx`);
}
