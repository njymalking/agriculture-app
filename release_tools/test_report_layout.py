"""Chromium print-layout regression tests using only synthetic data."""
import base64
import json
import shutil
import struct
import tempfile
import time
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = (ROOT/'source/assets/report_template.html').read_text(encoding='utf-8')

# Guard the two-stage template patch chain: the v1.0.4 layout patch must pass
# the sequential number created by the batch-export patch into renderReport.
BATCH_PATCH = (ROOT/'release_tools/apply_batch_exports.py').read_text(encoding='utf-8')
V104_PATCH = (ROOT/'release_tools/apply_v104_fixes.py').read_text(encoding='utf-8')
assert "String(reportNumber)" in BATCH_PATCH
assert "legacyPeople,index+1" in V104_PATCH
assert "frame.append(el('div','report-title','التقرير الفني '+String(reportNumber)))" in V104_PATCH
assert "// Keep the visible heading sequential within the exported selection; never use database IDs.\n    for(let index=0;index<reports.length;index++)" in V104_PATCH
assert "\\n    for(let index=0;index<reports.length;index++)" not in V104_PATCH
assert "reports.length>0&&pagesOk&&imagesOk&&framesOk" in V104_PATCH
assert "const inlineLimit=Math.max(n,600)" in BATCH_PATCH
assert "let activeFrame=null;" in V104_PATCH
assert "Pack small continuations from different fields onto the same A4 page" in V104_PATCH
OUT = ROOT/'report_qa'
OUT.mkdir(exist_ok=True)

# The production patch must retain the existing green/black visual identity while
# tightening only whitespace and keeping Arabic text direction intact.
assert 'gap:1.2mm;direction:rtl' in TEMPLATE
assert 'padding:.6mm;text-align:center' in TEMPLATE
assert 'line-height:1.35' in TEMPLATE
assert 'dir=\"rtl\"' in TEMPLATE or 'direction:rtl' in TEMPLATE

def wait_for_report_ready(page, timeout_ms):
    """Poll readiness without Playwright wait_for_function (blocked by CSP)."""
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        if page.evaluate("() => window.reportReady === true"):
            return
        page.wait_for_timeout(100)
    raise AssertionError(f"Report did not become ready within {timeout_ms} ms")


def png(w,h):
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data)&0xffffffff)
    body = b'\x89PNG\r\n\x1a\n'
    body += chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))
    body += chunk(b'IDAT',zlib.compress((b'\x00'+b'\x70\x95\x64'*w)*h))
    body += chunk(b'IEND',b'')
    return 'data:image/png;base64,'+base64.b64encode(body).decode()

def case(page, folder, count, mode):
    dims = [(800,450)]*count if mode=='wide' else [(80,140) if i%2 else (200,100) for i in range(count)]
    vals = dict(id=1,status='approved',activity_date='2026-01-01',governorate='محافظة اختبار',district='مديرية اختبار',description='نشاط اصطناعي لاختبار الطباعة',indicator='اختبار',unit='هكتار',achieved=3)
    payload = dict(values=vals, images=[dict(src=png(w,h),caption=f'صورة اختبار {i+1}') for i,(w,h) in enumerate(dims)])
    html = folder/f'{mode}-{count}.html'
    people=['مزارع اختبار '+str(i+1) for i in range(23)] if mode=='mixed' and count==3 else []
    html.write_text(TEMPLATE.replace('__BENEFICIARY_NAMES__',json.dumps(people,ensure_ascii=False)).replace('__REPORT_JSON__',json.dumps(payload,ensure_ascii=False)),encoding='utf-8')
    page.goto(html.as_uri(),wait_until='load')
    wait_for_report_ready(page, 20000)
    result = page.evaluate("""() => {
      const rows=[...document.querySelectorAll('.photo-row')];
      return {pages:document.querySelectorAll('.page').length,
        rows:rows.map(r=>({n:r.children.length,mid: r.getBoundingClientRect().x+r.getBoundingClientRect().width/2, boxes:[...r.children].map(c=>({x:c.getBoundingClientRect().x,w:c.getBoundingClientRect().width})), imgs:[...r.querySelectorAll('img')].map(i=>({w:i.getBoundingClientRect().width,h:i.getBoundingClientRect().height,nw:i.naturalWidth,nh:i.naturalHeight}))})),
        footer: [...document.querySelectorAll('.footer')].map(f=>f.textContent)};
    }""")
    assert page.locator('html').get_attribute('dir')=='rtl'
    title_count=page.locator('.report-title').count()
    assert title_count==1, page.evaluate("""() => {
      const p=JSON.parse(document.getElementById('payload').textContent);
      return {title_count:document.querySelectorAll('.report-title').length,
        report_error:window.reportError, ready:window.reportReady,
        payload_keys:Object.keys(p), payload_reports:Array.isArray(p.reports)?p.reports.length:null,
        root_children:document.getElementById('pages').children.length,
        root_html:document.getElementById('pages').innerHTML.slice(0,900),
        resolved_reports:Array.isArray(p.reports)?p.reports.length:1,
        render_report_type:typeof window.renderReport,
        render_has_main_call:typeof window.renderReport==='function'&&window.renderReport.toString().includes('const main=page(true)'),
        render_has_table_call:typeof window.renderReport==='function'&&window.renderReport.toString().includes('table(main)'),
        render_function_length:typeof window.renderReport==='function'?window.renderReport.toString().length:0,
        render_report_source:typeof window.renderReport==='function'?window.renderReport.toString().slice(0,6500):null,
        listener_code:[...document.scripts].map(x=>x.textContent).join('\\n').slice(-1800)};
    }""")
    single_title=page.locator('.report-title').inner_text().strip()
    assert single_title=='التقرير الفني 1', {'actual_title':single_title,'report_error':page.evaluate("() => window.reportError"),'body':page.locator('body').inner_text()[:500]}
    assert page.locator('td.rtl-text').count()>=7
    assert page.locator('.beneficiary-name').count()==len(people)
    if people: assert page.locator('.beneficiary-name').last.inner_text().endswith(people[-1])
    assert sum(r['n'] for r in result['rows']) == count, result
    assert [r['n'] for r in result['rows']] == [2]*(count//2)+([1] if count%2 else []),result
    for row in result['rows']:
        if row['n']==1:
            box=row['boxes'][0]
            assert abs(box['x']+box['w']/2-row['mid'])<2,row
        for img in row['imgs']:
            assert img['h']>0 and abs(img['w']/img['h']-img['nw']/img['nh'])<0.03,img
    assert len(result['footer'])==result['pages'],result
    if mode=='mixed' and count in (1,3,4,7,24):
        name=OUT/f'report-{count}.pdf'
        page.pdf(path=str(name),prefer_css_page_size=True,print_background=True)
        assert len(PdfReader(str(name)).pages)==result['pages'],result
    return dict(count=count,mode=mode,pages=result['pages'])

def reference_single_page_case(page, folder):
    # Regression fixture mirrors the attached one-report PDF/DOCX: the three
    # narrative cells exceed the old 42/60/105 character cutoffs but fit on A4.
    values = dict(
        id=781, status='approved', activity_date='2026-12-11',
        governorate='تعز', district='التعزية', isolation='الاصرار',
        village='العراكم',
        description='تيتيتيتتيويتيتيويتتيتيتيتيتيتتييت يتيتيتتي يتيتيتتي',
        indicator='تااا', unit='اااا', achieved='65.0',
        executor='الللاااالللللاتتتتاا',
        director_role='االللاااللل',
        coordinator_role='الللاااالللا',
        association_role='االلاتااا يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي',
        challenges='االلاتااا يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي االلاتااا يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي',
        outcomes='االلاتااا يتيتيتتي يتيتيتتي االلاتااا يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي يتيتيتتي',
    )
    payload = dict(values=values, images=[
        dict(src=png(800,450), caption=''),
        dict(src=png(800,450), caption=''),
    ], beneficiary_names=[])
    html = folder/'attached-report-one-page.html'
    html.write_text(
        TEMPLATE.replace('__BENEFICIARY_NAMES__','[]').replace('__REPORT_JSON__',json.dumps(payload,ensure_ascii=False)),
        encoding='utf-8',
    )
    page.goto(html.as_uri(),wait_until='load')
    wait_for_report_ready(page,20000)
    assert page.locator('html').get_attribute('dir')=='rtl'
    assert page.locator('.report-title').inner_text().strip()=='التقرير الفني 1'
    assert page.locator('.page').count()==1, {
        'pages':page.locator('.page').count(),
        'continuations':page.locator('.cont-title').all_inner_texts(),
        'report_error':page.evaluate("() => window.reportError"),
    }
    assert page.locator('.table.body').count()==0 or page.locator('table.body').count()==1
    assert page.locator('.photo').count()==2
    assert page.locator('.cont-title').count()==0
    assert page.locator('.continuation').count()==0
    table_text=page.locator('table.body').inner_text()
    for text in [values['association_role'],values['challenges'],values['outcomes']]:
        assert text in table_text, {'missing_text':text,'table':table_text}
    out=OUT/'attached-report-one-page.pdf'
    page.pdf(path=str(out),prefer_css_page_size=True,print_background=True)
    assert len(PdfReader(str(out)).pages)==1
    return dict(count=1,mode='attached-one-page-regression',pages=1)


def batch_case(page, folder):
    reports = []
    long_desc = ' '.join(['وصف تفصيلي للنشاط الميداني الزراعي وتدريب المزارعين وتوزيع البذور المحسنة'] * 45)
    for idx, count in enumerate((2, 3, 2)):
        dims = [(800,450)]*count if idx == 1 else [(160,120)]*count
        vals = dict(
            id=idx + 1,
            status='approved',
            activity_date=f'2026-12-0{idx+1}',
            governorate='محافظة اختبار',
            district='مديرية اختبار',
            description=long_desc if idx == 0 else f'نشاط اصطناعي متعدد التقارير {idx+1}',
            indicator='اختبار',
            unit='هكتار',
            achieved=idx + 1,
            right_logo=png(120, 120),
            left_logo=png(120, 120),
        )
        reports.append(dict(
            values=vals,
            images=[dict(src=png(w, h), caption=f'صورة اختبار {idx+1}-{i+1}') for i, (w, h) in enumerate(dims)],
            beneficiary_names=[f'مزارع متعدد {i+1}' for i in range(12)] if idx == 2 else [],
        ))
    html = folder / 'batch-multi.html'
    html.write_text(
        TEMPLATE.replace('__BENEFICIARY_NAMES__', '[]').replace('__REPORT_JSON__', json.dumps({'reports': reports}, ensure_ascii=False)),
        encoding='utf-8',
    )
    page.goto(html.as_uri(), wait_until='load')
    wait_for_report_ready(page, 30000)
    pages = page.locator('.page').count()
    assert page.locator('table.body').count() == 3
    assert [x.inner_text() for x in page.locator('.report-title').all()] == ['التقرير الفني 1','التقرير الفني 2','التقرير الفني 3']
    assert page.locator('.beneficiary-name').count() == 12
    first_photo_page_index = page.evaluate("() => [...document.querySelectorAll('.page')].findIndex(p => p.querySelector('.photo'))")
    first_text_cont_page_index = page.evaluate("() => [...document.querySelectorAll('.page')].findIndex(p => [...p.querySelectorAll('.cont-title')].some(x => x.textContent.includes('وصف النشاط — تتمة')))")
    assert first_text_cont_page_index >= 0 and first_photo_page_index > first_text_cont_page_index, (first_text_cont_page_index, first_photo_page_index)
    assert pages >= 5, pages
    name = OUT / 'report-batch-3.pdf'
    page.pdf(path=str(name), prefer_css_page_size=True, print_background=True)
    assert len(PdfReader(str(name)).pages) == pages
    return dict(count='batch-3', mode='multi', pages=pages)


def large_batch_case(page, folder):
    reports=[]
    for idx in range(12):
        reports.append(dict(values=dict(
            id=100+idx,status='approved',activity_date=f'2026-12-{(idx%28)+1:02d}',
            description=f'تقرير تجريبي متعدد رقم {idx+1}',indicator='اختبار',
            unit='هكتار',achieved=idx+1,governorate='محافظة اختبار',district='مديرية اختبار'
        ),images=[],beneficiary_names=[]))
    html=folder/'batch-12.html'
    html.write_text(TEMPLATE.replace('__BENEFICIARY_NAMES__','[]').replace('__REPORT_JSON__',json.dumps({'reports':reports},ensure_ascii=False)),encoding='utf-8')
    page.goto(html.as_uri(),wait_until='load')
    wait_for_report_ready(page,30000)
    assert page.locator('table.body').count()==12
    assert [x.inner_text() for x in page.locator('.report-title').all()] == [f'التقرير الفني {i}' for i in range(1,13)]
    out=OUT/'report-batch-12.pdf'
    page.pdf(path=str(out),prefer_css_page_size=True,print_background=True)
    pdf_pages=len(PdfReader(str(out)).pages)
    assert pdf_pages==page.locator('.page').count()
    return dict(count=12,mode='multi',pages=pdf_pages)

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1200,'height':1500})
    page.emulate_media(media='print')
    results=[case(page,Path(tmp),n,m) for m in ('wide','mixed') for n in (0,1,2,3,4,5,6,7,8,24)]
    results.append(reference_single_page_case(page,Path(tmp)))
    results.append(batch_case(page,Path(tmp)))
    results.append(large_batch_case(page,Path(tmp)))
    browser.close()
    (OUT/'report_layout_tests.json').write_text(json.dumps(results,indent=2))
    print(f'{len(results)} Chromium print layout cases passed.')
