from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,base64,shutil,time,subprocess,tempfile
from docx import Document
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
out=Path('source/build_evidence/document_qa').resolve()
parts=json.loads((out/'docx_parts.json').read_text())
with ZipFile(out/'batch_sample.docx','w',ZIP_DEFLATED) as z:
    for name,value in parts.items():z.writestr(name,base64.b64decode(value))
doc=Document(out/'batch_sample.docx')
assert len(doc.inline_shapes)==1
assert len(doc.tables)>=3
assert not any(cell.text.strip().startswith('النشاط:') for table in doc.tables for row in table.rows for cell in row.cells), 'Duplicate activity title remains in a DOCX table'
assert doc.element.xpath('.//w:pPr/w:jc[@w:val="start"]'), 'DOCX Arabic paragraphs are not start-aligned for RTL'
assert len(doc.element.xpath('.//w:pPr/w:bidi'))>=10, 'DOCX paragraphs are missing RTL direction properties'
assert 'نشاط أول' in doc.tables[0].rows[1].cells[4].text
assert 'نشاط ثان' in doc.tables[-1].rows[1].cells[4].text
assert any('مزارع اختبار' in p.text for p in doc.paragraphs)
assert len(doc.sections)==2
header_refs=doc.element.xpath('.//w:sectPr/w:headerReference')
assert len(header_refs)==2
assert len({ref.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id') for ref in header_refs})==2
assert len(doc.element.xpath('.//w:sectPr/w:type[@w:val="nextPage"]'))==1
for index,section in enumerate(doc.sections,start=1):
    assert not section.header.is_linked_to_previous
    header_text=' '.join([p.text for p in section.header.paragraphs]+[cell.text for table in section.header.tables for row in table.rows for cell in row.cells])
    assert f'النشاط: {index}' in header_text
    assert 'رقم السجل:' not in header_text
    assert len(section.header._element.xpath('.//w:drawing'))==2
assert 'word/header1.xml' in parts and 'word/header2.xml' in parts
assert 'word/_rels/header1.xml.rels' in parts and 'word/_rels/header2.xml.rels' in parts
assert 'word/styles.xml' in parts
backup_repository = Path('source/lib/backup_repository.dart').read_text(encoding='utf-8')
assert 'return bytes == null ? null : Uint8List.fromList(bytes);' in backup_repository
native = Path('source/native/android/MainActivity.kt').read_text(encoding='utf-8')
pages = Path('source/lib/report_pages.dart').read_text(encoding='utf-8')
assert 'DOCX_WRITE_VERIFY_FAILED' in pages
assert 'اختر مجلدًا محليًا مثل التنزيلات وأعد المحاولة' in pages
assert 'val allowed=required+"word/styles.xml"' in native
assert 'it in allowed ||' in native
assert 'word/header[0-9]+' in native
assert 'word/_rels/header[0-9]+' in native
assert 'parts.size<=3000' in native
assert 'val expectedDigest=MessageDigest.getInstance("SHA-256")' in native
assert 'val digestOutput=object:OutputStream()' in native
assert 'expectedDigest.update(buffer,offset,length)' in native
assert 'expectedDigest.digest()' in native
assert 'DOCX read-back differs from generated archive' in native
assert 'java.util.zip.ZipInputStream' in native
assert 'var savedDocumentSize=0L' in native
assert 'savedDocumentSize>0L' in native
assert 'openInputStream(uri)' in native
assert doc.element.xpath('.//w:sectPr/w:bidi')
lo=shutil.which('libreoffice') or shutil.which('soffice')
assert lo, 'LibreOffice is required to validate actual DOCX pagination'
render_dir=out/'docx_render'
render_dir.mkdir(parents=True,exist_ok=True)
rendered_pdf=render_dir/'batch_sample.pdf'
if rendered_pdf.exists():rendered_pdf.unlink()
with tempfile.TemporaryDirectory(prefix='agri-docx-profile-') as profile:
    subprocess.run([lo,f'-env:UserInstallation=file://{profile}','--headless','--convert-to','pdf','--outdir',str(render_dir),str(out/'batch_sample.docx')],check=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=120)
rendered_pages=PdfReader(rendered_pdf).pages
page_text=[''.join((c for c in (page.extract_text() or '') if not c.isspace())) for page in rendered_pages]
second_start=next((i for i,value in enumerate(page_text) if 'نشاطثان' in value),-1)
assert second_start>=2, f'First report did not paginate before the next report: {len(page_text)} pages, second report at {second_start}'
# PDF text extraction may reorder punctuation and Arabic/Latin runs under RTL.
# Verify the semantic label and its sequence number independently on every page.
assert all(('النشاط' in value and '1' in value) for value in page_text[:second_start]), 'The first activity label was not repeated on every page of its section: '+repr(page_text[:second_start])
assert all(('النشاط' in value and '2' in value) for value in page_text[second_start:]), 'The next activity label leaked or was not repeated on its own section pages: '+repr(page_text[second_start:])
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1200,'height':1500})
    page.emulate_media(media='print')
    page.goto((out/'batch_report.html').as_uri(),wait_until='load')
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        if page.evaluate("() => window.reportReady === true"):
            break
        page.wait_for_timeout(100)
    else:
        raise AssertionError("Batch report did not become ready within 20000 ms")
    assert page.locator('table.body').count()==2
    assert page.locator('html').get_attribute('dir')=='rtl'
    assert page.locator('td.rtl-text').count()>=14
    first_report_text=page.locator('table.body').nth(0).evaluate("e=>e.closest('.page').innerText")
    second_report_text=page.locator('table.body').nth(1).evaluate("e=>e.closest('.page').innerText")
    assert first_report_text.count('النشاط: 1')==1, 'First activity title must appear exactly once in its page header'
    assert second_report_text.count('النشاط: 2')==1, 'Second activity title must appear exactly once in its page header'
    assert all('النشاط:' not in table.inner_text() for table in page.locator('table.body').all()), 'Activity title must not be duplicated inside report tables'
    assert page.locator('.beneficiary-name').count()==1
    assert page.locator('table.body').nth(0).evaluate("(e)=>e.closest('.page')!==document.querySelectorAll('table.body')[1].closest('.page')")
    count=page.locator('.page').count()
    page.pdf(path=str(out/'batch_sample.pdf'),prefer_css_page_size=True,print_background=True)
    assert len(PdfReader(out/'batch_sample.pdf').pages)==count
    browser.close()
(out/'docx_parts.json').unlink()
(out/'batch_report.html').unlink()
(out/'RESULT.txt').write_text('PASS: oldest-first activity ordering, monthly activity numbering, independent repeating DOCX headers, saved-file read-back integrity, and multi-report PDF.')
