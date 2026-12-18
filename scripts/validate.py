"""Validate a real private tracker without copying its contents to the repository."""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.workbook import parse

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("xlsx",type=Path)
    p.add_argument("--folder-template",action="store_true")
    args=p.parse_args()
    book=parse(args.xlsx.read_bytes())
    if args.folder_template:
        output={str(g["id"]):{"title":g["title"],"id":"","required":[]} for g in book["groups"]}
    else:
        output={**book["summary"],"tasks":len(book["tasks"]),
                "reported":sum(t["value"] is not None for t in book["tasks"]),
                "deadlines":sum(bool(t["end"]) for t in book["tasks"]),
                "partners":Counter(g["partner"] for g in book["groups"] for _ in g["refs"]),
                "sha256":book["digest"]}
    print(json.dumps(output,ensure_ascii=False))
