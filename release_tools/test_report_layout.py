"""Chromium print-layout regression tests using only synthetic data."""
import base64
import json
import re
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
OUT = ROOT/'report_qa'
OUT.mkdir(exist_ok=True)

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
    vals = dict(status='approved',activity_date='2026-01-01',governorate='محافظة اختبار',district='مديرية اختبار',description='نشاط اصطناعي لاختبار الطباعة',indicator='اختبار',unit='هكتار',achieved=3)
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
    assert page.locator('.beneficiary-name').count() == 12
    first_photo_page_index = page.evaluate("() => [...document.querySelectorAll('.page')].findIndex(p => p.querySelector('.photo'))")
    first_text_cont_page_index = page.evaluate("() => [...document.querySelectorAll('.page')].findIndex(p => [...p.querySelectorAll('.cont-title')].some(x => x.textContent.includes('وصف النشاط — تتمة')))")
    assert first_text_cont_page_index >= 0 and first_photo_page_index > first_text_cont_page_index, (first_text_cont_page_index, first_photo_page_index)
    assert pages >= 5, pages
    name = OUT / 'report-batch-3.pdf'
    page.pdf(path=str(name), prefer_css_page_size=True, print_background=True)
    assert len(PdfReader(str(name)).pages) == pages
    return dict(count='batch-3', mode='multi', pages=pages)


def single_report_activity_number_case(page, folder):
    # The single-report PDF action must preserve the activity's real monthly
    # sequence number instead of using the one-item payload index (always 1).
    vals = dict(
        id=10,
        activity_number=10,
        status='approved',
        activity_date='2026-12-20',
        governorate='تعز',
        district='التعزية',
        description='اختبار تصدير نشاط مفرد رقمه العاشر',
        indicator='اختبار',
        unit='هكتار',
        achieved=10,
    )
    html = folder / 'single-report-activity-10.html'
    html.write_text(
        TEMPLATE.replace('__BENEFICIARY_NAMES__', '[]').replace(
            '__REPORT_JSON__', json.dumps({'values': vals, 'images': []}, ensure_ascii=False)
        ),
        encoding='utf-8',
    )
    page.goto(html.as_uri(), wait_until='load')
    wait_for_report_ready(page, 20000)
    assert page.locator('.page').count() == 1
    page_text = page.locator('.page').first.inner_text()
    assert page_text.count('النشاط: 10') == 1, page_text
    assert not re.search(r'النشاط:\s*1(?!\d)', page_text), page_text
    out = OUT / 'report-single-activity-10.pdf'
    page.pdf(path=str(out), prefer_css_page_size=True, print_background=True)
    pdf_pages = PdfReader(str(out)).pages
    assert len(pdf_pages) == 1
    pdf_text = ''.join(p.extract_text() or '' for p in pdf_pages)
    # Chromium PDF text extraction emits RTL Arabic presentation forms in visual order,
    # so verify exact Arabic text in the DOM above and the rendered page count + activity number here.
    assert '10' in pdf_text and re.search(r'10\s*:', pdf_text), pdf_text
    return dict(count='single-activity-10', mode='single', pages=1)


def populated_reports_case(page, folder):
    role_text = 'يتابع الفريق تنفيذ النشاط الزراعي وينسق العمل الميداني مع المستفيدين بصورة منتظمة'
    reports = []
    for idx, record_id in enumerate((2, 1)):
        vals = dict(
            id=record_id,
            activity_number=record_id,
            status='approved',
            activity_date='2026-12-17' if idx == 0 else '2026-12-15',
            governorate='تعز',
            district='التعزية',
            isolation='شعبانية سفلى',
            village='المبرع' if idx == 0 else 'العراكم',
            description='تنفيذ نشاط زراعي ميداني ومتابعة المستفيدين وتوثيق النتائج.',
            indicator='عدد المستفيدين',
            unit='مزارع',
            achieved=83 if idx == 0 else 65,
            executor=role_text,
            director_role=role_text,
            coordinator_role=role_text,
            association_role=role_text,
            challenges=role_text,
            outcomes=role_text,
        )
        image_count = 3 if idx == 0 else 2
        reports.append(dict(
            values=vals,
            images=[dict(src=png(640, 360), caption='') for _ in range(image_count)],
            beneficiary_names=[],
        ))
    html = folder / 'populated-reports.html'
    html.write_text(
        TEMPLATE.replace('__BENEFICIARY_NAMES__', '[]').replace(
            '__REPORT_JSON__', json.dumps({'reports': reports}, ensure_ascii=False)
        ),
        encoding='utf-8',
    )
    page.goto(html.as_uri(), wait_until='load')
    wait_for_report_ready(page, 30000)
    assert page.locator('.page').count() == 2
    assert page.locator('.cont-title').count() == 0
    assert page.locator('.header').count() == 2
    assert page.locator('.photo').count() == 5
    first_text = page.locator('.page').nth(0).inner_text()
    second_text = page.locator('.page').nth(1).inner_text()
    assert 'بسم الله الرحمن الرحيم' in first_text
    assert 'بسم الله الرحمن الرحيم' in second_text
    assert first_text.count('النشاط: 2') == 1 and 'رقم السجل:' not in first_text
    assert second_text.count('النشاط: 1') == 1 and 'رقم السجل:' not in second_text
    assert role_text in first_text and role_text in second_text
    out = OUT / 'report-populated-multi.pdf'
    page.pdf(path=str(out), prefer_css_page_size=True, print_background=True)
    pdf = PdfReader(str(out))
    assert len(pdf.pages) == 2
    return dict(count='populated-2', mode='multi', pages=2)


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
    results.append(batch_case(page,Path(tmp)))
    results.append(large_batch_case(page,Path(tmp)))
    results.append(populated_reports_case(page,Path(tmp)))
    results.append(single_report_activity_number_case(page,Path(tmp)))
    browser.close()
    (OUT/'report_layout_tests.json').write_text(json.dumps(results,indent=2))
    print(f'{len(results)} Chromium print layout cases passed.')
