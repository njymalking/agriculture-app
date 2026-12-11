from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,base64,shutil,time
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
assert 'نشاط أول' in doc.tables[0].rows[2].cells[4].text
assert 'نشاط ثان' in doc.tables[-1].rows[2].cells[4].text
assert any('مزارع اختبار' in p.text for p in doc.paragraphs)
assert len(doc.sections)==2
header_refs=doc.element.xpath('.//w:sectPr/w:headerReference')
assert len(header_refs)==2
assert len({ref.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/relationships}id') for ref in header_refs})==2
assert len(doc.element.xpath('.//w:sectPr/w:type[@w:val="nextPage"]'))==1
for index,section in enumerate(doc.sections,start=1):
    assert not section.header.is_linked_to_previous
    header_text=' '.join([p.text for p in section.header.paragraphs]+[cell.text for table in section.header.tables for row in table.rows for cell in row.cells])
    assert f'التقرير الفني — {index}' in header_text
    assert len(section.header._element.xpath('.//w:drawing'))==2
assert 'word/header1.xml' in parts and 'word/header2.xml' in parts
assert 'word/_rels/header1.xml.rels' in parts and 'word/_rels/header2.xml.rels' in parts
assert 'word/styles.xml' in parts
backup_repository = Path('source/lib/backup_repository.dart').read_text(encoding='utf-8')
assert 'return bytes == null ? null : Uint8List.fromList(bytes);' in backup_repository
native = Path('source/native/android/MainActivity.kt').read_text(encoding='utf-8')
assert 'val allowed=required+"word/styles.xml"' in native
assert 'it in allowed ||' in native
assert 'word/header[0-9]+' in native
assert 'word/_rels/header[0-9]+' in native
assert 'parts.size<=3000' in native
assert doc.element.xpath('.//w:sectPr/w:bidi')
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
    assert page.locator('.beneficiary-name').count()==1
    assert page.locator('table.body').nth(0).evaluate("(e)=>e.closest('.page')!==document.querySelectorAll('table.body')[1].closest('.page')")
    count=page.locator('.page').count()
    page.pdf(path=str(out/'batch_sample.pdf'),prefer_css_page_size=True,print_background=True)
    assert len(PdfReader(out/'batch_sample.pdf').pages)==count
    browser.close()
(out/'docx_parts.json').unlink()
(out/'batch_report.html').unlink()
(out/'RESULT.txt').write_text('PASS: editable Word tables, report-specific repeating headers, independent DOCX sections, multi-report PDF and beneficiary appendix.')
