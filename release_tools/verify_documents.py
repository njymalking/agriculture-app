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
# Verify the actual OOXML package, not only the python-docx object model.
with ZipFile(out/'batch_sample.docx') as package:
    assert package.testzip() is None, "DOCX ZIP archive is corrupt"
    required={'[Content_Types].xml','_rels/.rels','word/document.xml','word/_rels/document.xml.rels'}
    assert required.issubset(set(package.namelist())), "DOCX package is incomplete"
    document_xml=package.read('word/document.xml')
    assert document_xml.count(b'<w:t') >= 10, "DOCX document.xml has no meaningful text runs"
    assert 'نشاط أول'.encode() in document_xml and 'نشاط ثان'.encode() in document_xml
assert len(doc.inline_shapes)==1
assert len(doc.tables)>=5
assert 'نشاط أول' in doc.tables[1].rows[2].cells[4].text
assert 'نشاط ثان' in doc.tables[-1].rows[2].cells[4].text
assert any('مزارع اختبار' in p.text for p in doc.paragraphs)
# Multiple selected reports intentionally flow continuously in Word; the source test asserts no forced page breaks.
assert not doc.element.xpath('.//w:br[@w:type="page"]')
assert 'word/styles.xml' in parts
backup_repository = Path('source/lib/backup_repository.dart').read_text(encoding='utf-8')
assert 'return bytes == null ? null : Uint8List.fromList(bytes);' in backup_repository
native = Path('source/native/android/MainActivity.kt').read_text(encoding='utf-8')
assert 'val allowed=required+"word/styles.xml"' in native
assert 'it in allowed || it.matches' in native
# Android must read back the saved file and reject an empty or altered DOCX.
assert 'MessageDigest.isEqual' in native
assert 'ZipInputStream' in native
assert 'DOCX has no report text' in native
assert 'Saved DOCX contains no report text' in native
assert 'openInputStream(uri)' in native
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
(out/'RESULT.txt').write_text('PASS: editable Word tables, images, continuous multi-report flow without forced page breaks, two-report PDF and beneficiary appendix.')
