from pathlib import Path
import re, html
import arabic_reshaper
from bidi.algorithm import get_display
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT, TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
ROOT=Path("."); SRC=ROOT/"products"; OUT=ROOT/"downloads"; OUT.mkdir(exist_ok=True)
pdfmetrics.registerFont(TTFont("Nexa","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
def rtl(s):
    try: return get_display(arabic_reshaper.reshape(str(s)))
    except Exception: return str(s)
def clean(s):
    s=re.sub(r'!\[([^\]]*)\]\([^)]+\)',r'\1',s)
    s=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',r'\1 — \2',s)
    tick=chr(96); s=s.replace(tick,"")
    return re.sub(r'\*\*(.*?)\*\*',r'\1',s).replace("*","").strip()
def parse(text):
    out=[]; para=[]; table=[]
    def fp():
        if para: out.append(("p"," ".join(para))); para.clear()
    def ft():
        if table:
            rows=[]
            for ln in table:
                cells=[x.strip() for x in ln.strip("|").split("|")]
                if not all(re.fullmatch(r":?-{3,}:?",x or "-") for x in cells): rows.append(cells)
            if rows: out.append(("t",rows))
            table.clear()
    for ln in text.splitlines():
        s=ln.strip()
        if s.startswith("|") and s.endswith("|"): fp(); table.append(s); continue
        ft()
        if not s: fp()
        elif s.startswith("#"): fp(); n=len(s)-len(s.lstrip("#")); out.append(("h",(n,s[n:].strip())))
        elif s.startswith("---"): fp()
        elif s.startswith(("- ","* ")): fp(); out.append(("b",s[2:]))
        elif re.match(r"^\d+\.\s",s): fp(); out.append(("b",re.sub(r"^\d+\.\s*","",s)))
        else: para.append(s)
    ft(); fp(); return out
styles={}
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
ss=getSampleStyleSheet()
styles["title"]=ParagraphStyle("nt",parent=ss["Title"],fontName="Nexa",fontSize=15,leading=22,alignment=TA_CENTER,textColor=colors.HexColor("#9B762F"),spaceAfter=14)
styles["h"]=ParagraphStyle("nh",parent=ss["Heading2"],fontName="Nexa",fontSize=12,leading=18,alignment=TA_RIGHT,textColor=colors.HexColor("#6C5428"),spaceBefore=10,spaceAfter=6)
styles["p"]=ParagraphStyle("np",parent=ss["BodyText"],fontName="Nexa",fontSize=9,leading=16,alignment=TA_RIGHT,spaceAfter=7)
styles["cell"]=ParagraphStyle("nc",parent=styles["p"],fontSize=7,leading=11,spaceAfter=1)
def make_docx(blocks,path):
    d=Document(); sec=d.sections[0]; sec.top_margin=Inches(.65); sec.bottom_margin=Inches(.65)
    p=d.add_paragraph(); p.alignment=WD_ALIGN_PARAGRAPH.CENTER; r=p.add_run("NEXA DIGITAL | SMART DIGITAL PRODUCTS"); r.bold=True; r.font.size=Pt(13)
    for typ,val in blocks:
        if typ=="h":
            level,title=val; p=d.add_heading(clean(title),level=min(max(level,1),3)); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
        elif typ=="p":
            p=d.add_paragraph(clean(val)); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
        elif typ=="b":
            p=d.add_paragraph(style="List Bullet"); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT; p.add_run(clean(val))
        elif typ=="t":
            n=max(map(len,val)); t=d.add_table(rows=0,cols=n); t.style="Table Grid"; t.alignment=WD_TABLE_ALIGNMENT.CENTER
            for row in val:
                cells=t.add_row().cells
                for i in range(n):
                    cells[i].text=clean(row[i] if i<len(row) else "")
                    for p in cells[i].paragraphs: p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    f=sec.footer.paragraphs[0]; f.alignment=WD_ALIGN_PARAGRAPH.CENTER; f.add_run("© NEXA DIGITAL — SMART DIGITAL PRODUCTS")
    d.save(path)
files=sorted(SRC.glob("NX-*.md"))
if len(files)!=500: raise SystemExit(f"Expected 500 Markdown products; found {len(files)}")
for ix,src in enumerate(files,1):
    blocks=parse(src.read_text(encoding="utf-8")); story=[Paragraph(rtl("NEXA DIGITAL | SMART DIGITAL PRODUCTS"),styles["title"])]
    for typ,val in blocks:
        if typ=="h": story.append(Paragraph(html.escape(rtl(clean(val[1]))),styles["h"]))
        elif typ=="p": story.append(Paragraph(html.escape(rtl(clean(val))),styles["p"]))
        elif typ=="b": story.append(Paragraph("• "+html.escape(rtl(clean(val))),styles["p"]))
        elif typ=="t":
            data=[[Paragraph(html.escape(rtl(clean(c))),styles["cell"]) for c in row] for row in val]
            if data:
                t=Table(data,repeatRows=1,hAlign="RIGHT")
                t.setStyle(TableStyle([("GRID",(0,0),(-1,-1),.35,colors.HexColor("#9AA3AE")),("BACKGROUND",(0,0),(-1,0),colors.HexColor("#E9EEF5")),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("ALIGN",(0,0),(-1,-1),"RIGHT"),("LEFTPADDING",(0,0),(-1,-1),5),("RIGHTPADDING",(0,0),(-1,-1),5),("TOPPADDING",(0,0),(-1,-1),5),("BOTTOMPADDING",(0,0),(-1,-1),5)]))
                story.extend([Spacer(1,5),t,Spacer(1,8)])
    SimpleDocTemplate(str(OUT/(src.stem+".pdf")),pagesize=A4,rightMargin=42,leftMargin=42,topMargin=42,bottomMargin=42,title=src.stem).build(story)
    make_docx(blocks,OUT/(src.stem+".docx"))
    if ix%50==0: print(f"Generated {ix}/500 product pairs")
print("SUCCESS: 500 PDFs and 500 DOCX files generated.")
