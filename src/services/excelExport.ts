import JSZip from 'jszip';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { StatisticsSnapshot, SurveyFieldSpec } from '../types/agri';
import { REFERENCE_SURVEY_FIELDS } from '../data/fieldSpec';
import {
  getMonthlyBeneficiaryRows,
  getSurveyRowsForExport,
  periodBounds,
} from '../db/agriDb';

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

type CellVal = string | number | null | undefined;

export function xmlEscape(input: unknown): string {
  const raw = input == null ? '' : String(input);
  let clean = '';
  for (const ch of raw) {
    const cp = ch.codePointAt(0)!;
    if (
      cp === 9 ||
      cp === 10 ||
      cp === 13 ||
      (cp >= 32 && cp <= 0xd7ff) ||
      (cp >= 0xe000 && cp <= 0xfffd) ||
      (cp >= 0x10000 && cp <= 0x10ffff)
    ) {
      clean += ch;
    }
  }
  return clean
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function colName(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    n--;
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
}

function basicSheetXml(rows: CellVal[][]): string {
  const cols = rows[0]?.length ?? 0;
  let out = `${XML_DECL}<worksheet xmlns="${NS_MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="30"/><cols><col min="1" max="${Math.max(1, cols)}" width="25" customWidth="1"/></cols><sheetData>`;
  for (let i = 0; i < rows.length; i++) {
    out += `<row r="${i + 1}">`;
    for (let j = 0; j < rows[i].length; j++) {
      const v = rows[i][j];
      if (v == null) continue;
      const ref = `${colName(j)}${i + 1}`;
      const style = i === 0 ? ' s="1"' : '';
      if (typeof v === 'number' && Number.isFinite(v)) {
        out += `<c r="${ref}"${style}><v>${v}</v></c>`;
      } else {
        const str = String(v).slice(0, 32767);
        out += `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(str)}</t></is></c>`;
      }
    }
    out += '</row>';
  }
  out += '</sheetData>';
  if (cols > 0) out += `<autoFilter ref="A1:${colName(cols - 1)}${rows.length}"/>`;
  out += '</worksheet>';
  return out;
}

function formattedSurveySheetXml(rows: CellVal[][], matrix: boolean): string {
  const cols = Math.max(1, rows[0]?.length ?? 1);
  const freeze = Math.max(1, Math.min(cols, matrix ? 2 : 4));
  const widths = Array.from({ length: cols }, (_, j) => {
    if (matrix) return j === 0 ? 12 : j === 1 ? 54 : 30;
    if (j === 0) return 13;
    if (j === 3) return 30;
    const h = String(rows[0]?.[j] ?? '');
    return h.length > 36 ? 36 : h.length > 22 ? 28 : 20;
  });

  let out = `${XML_DECL}<worksheet xmlns="${NS_MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane xSplit="${freeze}" ySplit="1" topLeftCell="${colName(freeze)}2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>`;
  for (let j = 0; j < cols; j++) {
    out += `<col min="${j + 1}" max="${j + 1}" width="${widths[j]}" customWidth="1"/>`;
  }
  out += '</cols><sheetData>';

  for (let i = 0; i < rows.length; i++) {
    let lines = 1;
    for (let j = 0; j < cols; j++) {
      const str = String(rows[i]?.[j] ?? '');
      const avail = Math.max(1, Math.floor(widths[j] * 0.85));
      let n = 0;
      for (const line of str.split('\n')) {
        n += line.length === 0 ? 1 : Math.ceil(Array.from(line).length / avail);
      }
      if (n > lines) lines = n;
    }
    const minH = i === 0 ? 42 : 24;
    const height = Math.max(minH, Math.min(409, lines * 17 + 8));
    out += `<row r="${i + 1}" ht="${height}" customHeight="1">`;
    for (let j = 0; j < cols; j++) {
      const v = rows[i]?.[j];
      const ref = `${colName(j)}${i + 1}`;
      const style = i === 0 ? 1 : matrix && j < 2 ? 4 : i % 2 === 0 ? 3 : 2;
      const prefix = `<c r="${ref}" s="${style}"`;
      if (v == null) {
        out += `${prefix}/>`;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        out += `${prefix}><v>${v}</v></c>`;
      } else {
        const str = String(v).slice(0, 32767);
        out += `${prefix} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(str)}</t></is></c>`;
      }
    }
    out += '</row>';
  }
  out += '</sheetData>';
  if (!matrix) out += `<autoFilter ref="A1:${colName(cols - 1)}${rows.length}"/>`;
  out += `<pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${matrix && cols <= 3 ? 'portrait' : 'landscape'}"/></worksheet>`;
  return out;
}

async function buildWorkbookBlob(sheets: Record<string, CellVal[][]>): Promise<Blob> {
  const names = Object.keys(sheets);
  const rowsList = Object.values(sheets);
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `${XML_DECL}<Relationships xmlns="${NS_PKG}"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    'xl/workbook.xml',
    `${XML_DECL}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><bookViews><workbookView/></bookViews><sheets>${names.map((name, i) => `<sheet name="${xmlEscape(name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `${XML_DECL}<Relationships xmlns="${NS_PKG}">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    'xl/styles.xml',
    `${XML_DECL}<styleSheet xmlns="${NS_MAIN}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Arial"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF245B3D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F6EF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCEBDD"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0DBD2"/></left><right style="thin"><color rgb="FFD0DBD2"/></right><top style="thin"><color rgb="FFD0DBD2"/></top><bottom style="thin"><color rgb="FFD0DBD2"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  );

  for (let i = 0; i < rowsList.length; i++) {
    const name = names[i];
    const matrix = name === 'التقرير الشهري التفصيلي' || name === 'بيانات المزارع';
    const detail =
      matrix ||
      ['بيانات مزارعي الشهر', 'استمارات الشهر', 'سجل الاستمارات', 'مستفيدو الأنشطة الفنية'].includes(name);
    zip.file(
      `xl/worksheets/sheet${i + 1}.xml`,
      detail ? formattedSurveySheetXml(rowsList[i], matrix) : basicSheetXml(rowsList[i]),
    );
  }

  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function buildSurveyTableRows(fields: SurveyFieldSpec[], data: Array<Record<string, unknown>>): CellVal[][] {
  return [
    [
      ...fields.map((f) => `${f.k === 'irrigation' ? '' : `${f.k} - `}${f.label}`),
      'عدد الثروة الحيوانية الأخرى (إضافي)',
      'معرف المزارع',
      'حالة الاستمارة',
      'تاريخ التسجيل (UTC)',
    ],
    ...data.map((r) => [
      ...fields.map((f) => (r[`v_${f.k}`] as CellVal) ?? null),
      (r.other_count as CellVal) ?? null,
      (r.farmer_id as CellVal) ?? null,
      r.status === 'approved' ? 'معتمدة' : 'مسودة',
      (r.created_at as CellVal) ?? null,
    ]),
  ];
}

function deduplicateFarmers(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const seen = new Set<unknown>();
  return rows.filter((r) => r.farmer_id != null && !seen.has(r.farmer_id) && seen.add(r.farmer_id));
}

function buildReferenceMatrix(fields: SurveyFieldSpec[], data: Array<Record<string, unknown>>): CellVal[][] {
  return [
    [
      'رقم البند',
      'البيان',
      ...data.map((r) => `${r.v_4 ?? 'مزارع'} — ${r.farmer_id ?? r.v_1 ?? ''}`),
    ],
    ...fields.map((f) => [
      f.k === 'irrigation' ? null : Number.parseInt(f.k, 10),
      f.label,
      ...data.map((r) => (r[`v_${f.k}`] as CellVal) ?? null),
    ]),
    [null, 'عدد الثروة الحيوانية الأخرى (إضافي)', ...data.map((r) => (r.other_count as CellVal) ?? null)],
    [null, 'معرف المزارع', ...data.map((r) => (r.farmer_id as CellVal) ?? null)],
    [null, 'حالة الاستمارة', ...data.map((r) => (r.status === 'approved' ? 'معتمدة' : 'مسودة'))],
    [null, 'تاريخ التسجيل (UTC)', ...data.map((r) => (r.created_at as CellVal) ?? null)],
  ];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة الملف للتصدير'));
    reader.readAsDataURL(blob);
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (Capacitor.isNativePlatform()) {
    void (async () => {
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const data = await blobToBase64(blob);
      const written = await Filesystem.writeFile({
        path: safeName,
        data,
        directory: Directory.Cache,
        recursive: true,
      });
      await Share.share({
        title: filename,
        url: written.uri,
        dialogTitle: 'حفظ أو مشاركة الملف',
      });
    })().catch((err) => {
      console.error('Native file share failed:', err);
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportMonthlyExcel(snapshot: StatisticsSnapshot): Promise<void> {
  const { period, start, end } = periodBounds(snapshot.filter.year, snapshot.filter.month);
  const rows = await getSurveyRowsForExport({ periodStart: start, periodEnd: end });
  const farmers = deduplicateFarmers(rows);
  const beneficiariesSheet = await getMonthlyBeneficiaryRows(start, end);

  const sheets: Record<string, CellVal[][]> = {
    'التقرير الشهري التفصيلي': buildReferenceMatrix(REFERENCE_SURVEY_FIELDS, farmers),
    'بيانات مزارعي الشهر': buildSurveyTableRows(REFERENCE_SURVEY_FIELDS, farmers),
    'استمارات الشهر': buildSurveyTableRows(REFERENCE_SURVEY_FIELDS, rows),
    'نطاق بيانات المزارعين': [
      ['البيان', 'القيمة'],
      ['الشهر المحلي', period],
      ['عدد المزارعين ذوي استمارة خلال الشهر', farmers.length],
      ['عدد الاستمارات خلال الشهر', rows.length],
      ['آلية الاختيار', 'صف لكل مزارع: أحدث استمارة معتمدة داخل الشهر، وإلا أحدث مسودة. جميع الاستمارات بما فيها المسودات في الورقة الثانية.'],
      ['النطاق', 'جميع المحافظات والمديريات؛ مرشحات الإحصائيات لا تؤثر على أوراق بيانات المزارعين.'],
      ['تنسيق التقرير', 'الورقة الأولى: البنود الأصلية في الصفوف ولكل مزارع عمود مستقل. الورقة الثانية: صف لكل مزارع للفرز والتصفية.'],
      ['الخصوصية', 'يتضمن الملف أسماء وأرقام هواتف؛ Excel غير مشفر. احفظه في مكان موثوق.'],
    ],
    'مستفيدو الأنشطة الفنية': beneficiariesSheet,
    'ملخص': [
      ['البيان', 'القيمة'],
      ['الشهر الميلادي', period],
      ['المحافظة', snapshot.filter.governorate || 'الكل'],
      ['المديرية', snapshot.filter.district || 'الكل'],
      ['المؤشر (للتقارير فقط)', snapshot.filter.indicator || 'الكل'],
      ['التقارير المعتمدة خلال الشهر', snapshot.reportCount],
      ['المزارعون حتى نهاية الشهر', snapshot.farmers],
      ['المزارعون بمساحة مسجلة', snapshot.holdingCount],
      ['تاريخ إنشاء الملف', snapshot.generatedAt.toISOString()],
      ['المنهجية', 'أحدث استمارة معتمدة لكل مزارع حسب وقت التسجيل؛ نتائج حية؛ لا تحويل بين الوحدات'],
    ],
    'الإنجازات الفنية': [
      ['المحافظة', 'المديرية', 'العزلة', 'القرية', 'المؤشر', 'وحدة القياس', 'عدد التقارير', 'إجمالي المنجز'],
      ...snapshot.reports.map((r) => [r.governorate, r.district, r.isolation, r.village, r.indicator, r.unit, r.report_count, r.total]),
    ],
    'إحصائيات المسح': [
      ['المقياس', 'الفئة', 'وحدة القياس', 'الإجمالي', 'عدد القيم المسجلة', 'عدد المزارعين'],
      ...snapshot.metrics.map((m) => [m.metric, m.category, m.unit, m.total, m.value_count, m.farmer_count]),
    ],
    'المعوقات': [
      ['القطاع', 'عدد المزارعين ذوي معوقات مسجلة'],
      ...snapshot.challenges.map((c) => [c.category, c.farmer_count]),
    ],
  };

  const blob = await buildWorkbookBlob(sheets);
  triggerBlobDownload(blob, `agriculture_${period}.xlsx`);
}

export async function exportIndividualExcel(opts: { farmerId?: number; surveyId?: number }): Promise<void> {
  const rows = await getSurveyRowsForExport(opts);
  if (rows.length === 0) {
    throw new Error('لا توجد استمارة محفوظة لهذا السجل.');
  }
  const latest = rows[0];
  const sheets: Record<string, CellVal[][]> = {
    'بيانات المزارع': [
      ['رقم البند', 'البيان', 'القيمة'],
      ...REFERENCE_SURVEY_FIELDS.map((f) => [
        f.k === 'irrigation' ? null : Number.parseInt(f.k, 10),
        f.label,
        (latest[`v_${f.k}`] as CellVal) ?? null,
      ]),
      [null, 'عدد الثروة الحيوانية الأخرى (إضافي)', (latest.other_count as CellVal) ?? null],
      [null, 'معرف المزارع', (latest.farmer_id as CellVal) ?? null],
      [null, 'حالة الاستمارة', latest.status === 'approved' ? 'معتمدة' : 'مسودة'],
      [null, 'تاريخ التسجيل (UTC)', (latest.created_at as CellVal) ?? null],
    ],
    'سجل الاستمارات': buildSurveyTableRows(REFERENCE_SURVEY_FIELDS, rows),
  };

  const blob = await buildWorkbookBlob(sheets);
  const name =
    opts.farmerId !== undefined
      ? `agriculture_farmer_${opts.farmerId}.xlsx`
      : `agriculture_survey_${opts.surveyId}.xlsx`;
  triggerBlobDownload(blob, name);
}
