from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json
from openpyxl import load_workbook
out=Path('source/build_evidence/excel_qa')
for kind in ('monthly','individual'):
    parts=json.loads((out/f'{kind}_parts.json').read_text())
    path=out/f'{kind}_sample.xlsx'
    with ZipFile(path,'w',ZIP_DEFLATED) as z:
        for name,value in parts.items(): z.writestr(name,value)
    with ZipFile(path) as z: assert z.testzip() is None
m=load_workbook(out/'monthly_sample.xlsx')
i=load_workbook(out/'individual_sample.xlsx')
assert len(m.sheetnames)==9 and len(i.sheetnames)==2
assert m['مستفيدو الأنشطة الفنية'].max_row==3
assert m['مستفيدو الأنشطة الفنية']['K2'].value=='أول'
assert m['مستفيدو الأنشطة الفنية']['K3'].value=='ثان'
assert m.sheetnames[0]=='التقرير الشهري التفصيلي'
a=m.worksheets[0]; b=i.worksheets[0]
assert (a.max_row,a.max_column)==(52,4)
assert (b.max_row,b.max_column)==(52,3)
assert a.freeze_panes=='C2' and a.sheet_view.rightToLeft
assert a['C6'].value=='0771234567' and a['C6'].data_type=='s'
assert a['C9'].value==0 and a['C9'].data_type=='n'
for row in range(2,53):
    assert a.cell(row,1).value==b.cell(row,1).value
    assert a.cell(row,2).value==b.cell(row,2).value
    assert a.cell(row,3).value==b.cell(row,3).value
assert m.worksheets[1].auto_filter.ref
assert m.worksheets[1].max_row==3
assert m.worksheets[2].max_row==5
assert a['B2'].alignment.wrap_text and a['B2'].border.left.style=='thin'
for p in out.glob('*_parts.json'): p.unlink()
(out/'RESULT.txt').write_text('PASS: XLSX readback, 47 source fields, monthly matrix, matching individual values, types, styles, frozen panes, filters.')
print('Excel readback passed.')
