from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,base64,shutil
from docx import Document
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
out=Path('source/build_evidence/document_qa').resolve()
parts=json.loads((out/'docx_parts.json').read_text())
with ZipFile(out/'batch_sample.docx','w',ZIP_DEFLATED) as z:
    for name,value in parts.items():z.writestr(name,base64.b64decode(value))
doc=Document(out/'batch_sample.docx')
assert len(doc.inline_shapes)==1
assert len(doc.tables)>=5
assert 'نشاط أول' in doc.tables[1].rows[2].cells[4].text
assert 'نشاط ثان' in doc.tables[-1].rows[2].cells[4].text
assert any('مزارع اختبار' in p.text for p in doc.paragraphs)
assert doc.element.xpath('.//w:br[@w:type="page"]')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1200,'height':1500})
    page.emulate_media(media='print')
    page.goto((out/'batch_report.html').as_uri(),wait_until='load')
    page.wait_for_function('window.reportReady === true',timeout=20000)
    assert page.locator('table.body').count()==2
    assert page.locator('.beneficiary-name').count()==1
    assert page.locator('table.body').nth(0).evaluate("(e)=>e.closest('.page')!==document.querySelectorAll('table.body')[1].closest('.page')")
    count=page.locator('.page').count()
    page.pdf(path=str(out/'batch_sample.pdf'),prefer_css_page_size=True,print_background=True)
    assert len(PdfReader(out/'batch_sample.pdf').pages)==count
    browser.close()
(out/'docx_parts.json').unlink()
(out/'batch_report.html').unlink()
(out/'RESULT.txt').write_text('PASS: editable Word tables, images, page break, two-report PDF and beneficiary appendix.')
