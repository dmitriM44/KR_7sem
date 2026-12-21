"""Build the report from the original front matter, report.md and the project listings."""
import argparse
import re
import runpy
import subprocess
from pathlib import Path
from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH as A
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
TITLE = "КР_ИП.docx"
def tag(name, **attrs):
    node = OxmlElement("w:"+name)
    for key, value in attrs.items():
        node.set(qn("w:"+key), str(value))
    return node

def field(p, cmd):
    p.add_run()._r.append(tag("fldChar", fldCharType="begin"))
    ins = tag("instrText")
    ins.text = " "+cmd+" "
    p.add_run()._r.append(ins)
    p.add_run()._r.append(tag("fldChar", fldCharType="separate"))
    p.add_run("1")
    p.add_run()._r.append(tag("fldChar", fldCharType="end"))

def build(output_dir):
    runpy.run_path(str(HERE/"figures/diagrams.py"),run_name="__main__")
    doc = Document(ROOT/TITLE)
    for i, section in enumerate(doc.sections):
        section.footer.is_linked_to_previous = False
        section.different_first_page_header_footer = False
        footer = section.footer
        for child in list(footer._element):
            footer._element.remove(child)
        p = footer.add_paragraph()
        p.alignment = A.RIGHT
        p.paragraph_format.first_line_indent = Cm(0)
        if i: field(p,"PAGE")
        pg = section._sectPr.find(qn("w:pgNumType"))
        if pg is not None: section._sectPr.remove(pg)
    sec = doc.sections[-1]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin, sec.right_margin = Cm(3), Cm(1)
    sec.top_margin, sec.bottom_margin = Cm(2), Cm(2)
    def style(name, size=14, bold=False, align=A.JUSTIFY, first=1.25, right=1.25, spacing=1.5):
        st = doc.styles[name] if name in doc.styles else doc.styles.add_style(name,WD_STYLE_TYPE.PARAGRAPH)
        st.font.name, st.font.size, st.font.bold = "Times New Roman",Pt(size),bold
        st.font.color.rgb = RGBColor(0,0,0)
        pf = st.paragraph_format
        pf.alignment, pf.line_spacing, pf.space_after, pf.space_before = align,spacing,Pt(0),Pt(0)
        pf.first_line_indent, pf.right_indent, pf.left_indent = Cm(first),Cm(right),Cm(0)
        return st
    style("Текст записки")
    for level in (1,2):
        st = style("Heading "+str(level),bold=True,align=A.LEFT,first=1.25,right=0)
        st._element.get_or_add_pPr().append(tag("outlineLvl",val=level-1))
        pf = st.paragraph_format
        pf.keep_with_next, pf.keep_together = True, True
        pf.space_before, pf.space_after = Pt(6),Pt(3)
    style("Подпись схемы",align=A.CENTER,first=0,right=0).paragraph_format.keep_together=True
    style("Название таблицы",align=A.RIGHT,first=0,right=0).paragraph_format.keep_with_next=True
    style("Ячейка",align=A.LEFT,first=0,right=0)
    ls=style("Листинг",align=A.LEFT,first=0,right=0)
    ls.paragraph_format.widow_control=False
    style("Команда",align=A.LEFT,first=0,right=0)
    style("Заголовок содержания",bold=True,align=A.CENTER,first=0,right=0)
    for level in (1,2):
        st=style("TOC "+str(level),align=A.LEFT,first=0,right=0)
        st.paragraph_format.left_indent=Cm((level-1)*.55)
    p=doc.paragraphs[-1]
    p.clear()
    p.style=doc.styles["Заголовок содержания"]
    p.text="СОДЕРЖАНИЕ"
    field(doc.add_paragraph(),r'TOC \o "1-2" \h \z \u')
    lines=(HERE/"report.md").read_text("utf-8").splitlines()
    i=0
    appendix=False
    while i<len(lines):
        s=lines[i].strip()
        i+=1
        if not s: continue
        if s.startswith("#"):
            marks,title=s.split(" ",1)
            level=len(marks)
            if title=="ПРИЛОЖЕНИЯ": appendix=True
            p=doc.add_paragraph(title,style="Heading "+str(level))
            if level==1 or appendix and title.startswith(("Приложение Б","Приложение В")):
                p.paragraph_format.page_break_before=True
        elif s.startswith("!["):
            cap, src=re.fullmatch(r"!\[(.*)\]\((.*)\)",s).groups()
            p=doc.add_paragraph(style="Подпись схемы")
            p.paragraph_format.keep_with_next=True
            picture = HERE/src
            with Image.open(picture) as img:
                pixels_wide, pixels_high = img.size
            width = min(16.2, 15.5*pixels_wide/pixels_high)
            p.add_run().add_picture(str(picture),width=Cm(width))
            doc.add_paragraph(cap,style="Подпись схемы")
        elif s.startswith("Таблица ") and i<len(lines) and lines[i].startswith("|"):
            doc.add_paragraph(s,style="Название таблицы")
            rows=[]
            while i<len(lines) and lines[i].startswith("|"):
                row=[x.strip().replace(r"\|", "|") for x in
                     re.split(r"(?<!\\)\|", lines[i].strip("|"))]
                if not all(re.fullmatch(r"[-:]+",x) for x in row): rows.append(row)
                i+=1
            n=len(rows[0])
            if any(len(row) != n for row in rows):
                raise ValueError(f"Число столбцов не совпадает в таблице: {s}")
            t=doc.add_table(rows=0,cols=n)
            t.autofit=False
            tbl=t._tbl.tblPr
            borders=tag("tblBorders")
            for edge in ("top","left","bottom","right","insideH","insideV"):
                borders.append(tag(edge,val="single",sz=4,color="888888"))
            tbl.append(borders)
            weights={2:[.36,.64],3:[.29,.31,.40],4:[.22,.23,.25,.30],5:[.22,.18,.20,.20,.20]}[n]
            for col,w in zip(t.columns,weights): col.width=Cm(16.7*w)
            for j,row in enumerate(rows):
                tr=t.add_row()
                prop=tr._tr.get_or_add_trPr()
                prop.append(tag("cantSplit"))
                if not j: prop.append(tag("tblHeader",val="true"))
                for cell,txt,w in zip(tr.cells,row,weights):
                    cell.width=Cm(16.7*w)
                    p=cell.paragraphs[0]
                    p.style="Ячейка"
                    p.add_run(txt).bold=not j
                    if not j: p.paragraph_format.keep_with_next=True
        elif s.startswith("@include "):
            path=s.split(" ",1)[1]
            p=doc.add_paragraph(path,style="Название таблицы")
            for line in (ROOT/path).read_text(encoding="utf-8-sig").splitlines():
                doc.add_paragraph(line.expandtabs(2),style="Листинг")
        elif s.startswith(chr(96)*3):
            while i<len(lines) and not lines[i].startswith(chr(96)*3):
                doc.add_paragraph(lines[i],style="Команда")
                i+=1
            i+=1
        else:
            doc.add_paragraph(s,style="Текст записки")
    doc.core_properties.title="Разработка платформы для построения и исполнения DSL с поддержкой горячей замены и оптимизации запросов"
    output_dir.mkdir(parents=True, exist_ok=True)
    doc.save(output_dir/TITLE)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--word",action="store_true",help="Update page fields and export PDF using Microsoft Word")
    parser.add_argument("--output-dir",type=Path,default=HERE,help="Directory for the generated DOCX and PDF")
    args=parser.parse_args()
    output_dir=args.output_dir.resolve()
    build(output_dir)
    if args.word:
        subprocess.run(["pwsh","-NoProfile","-File",str(HERE/"export_word.ps1"),
                        "-OutputDirectory",str(output_dir)],check=True)
