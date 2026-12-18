import io
import unittest
from openpyxl import Workbook
from app.logframe import parse_logframe
from app.program import choices, year_index
from unittest.mock import AsyncMock, patch

def fixture():
    w=Workbook(); s=w.active; s.title="Logframe (EU format)"
    s.append(["Draft"]);s.append([]);s.append([]);s.append(["Level","Results chain","Code","Indicator","Baseline","Target","Current value","Source","Assumptions"])
    s.append(["Impact","Impact example","IMP-1","First",0,"30",None,"Source","Draft"])
    s.append(["Outcome 1","Outcome example","OC1","Second",0,"30%"])
    s.append(["Output 1.1","Output example","OP1.1","Third",0,"10 ha",0,"Source"])
    s=w.create_sheet("Activity matrix")
    s.append(["Draft"]);s.append([]);s.append([]);s.append(["Output","Code","Activity","Indicators"])
    s.append(["Output 1.1: Example","A1.1.1","Activity example","OP1.1"])
    s.append([None,"A1.1.2","Another activity"])
    s=w.create_sheet("Annual targets")
    s.append(["Draft"]);s.append([]);s.append(["Code","Indicator","Baseline","Year 1","Year 2","Year 3","End"])
    s.append(["OP1.1","Third",0,"0 ha","2 ha","5 ha","10 ha"])
    s.append(["OC1","Second",0,"0%","10%","20%","30%"])
    s=w.create_sheet("Annual actuals");s.append(["Code","Year","Actual","Unit","Note"]);s.append(["OP1.1",2,1,"ha","verified"])
    s.append(["OC1",2,0,"%"])
    b=io.BytesIO();w.save(b);return b.getvalue()

class LogframeTests(unittest.TestCase):
    def test_source(self):
        lf=parse_logframe(fixture())
        self.assertEqual(len(lf["levels"]),3)
        self.assertEqual(lf["activities"][1]["indicators"],["OP1.1"])
        by={i["code"]:i for i in lf["indicators"]}
        self.assertIsNone(by["IMP-1"]["current"])
        self.assertEqual(by["IMP-1"]["annual"],{})
        self.assertEqual(by["OP1.1"]["current"],"0")
        self.assertEqual(by["OP1.1"]["annual"]["2"]["metric"],{"value":2,"unit":"ha"})
        self.assertEqual(by["OC1"]["actuals"]["2"]["value"],0)
    def test_future(self):
        lf=parse_logframe(fixture())
        self.assertEqual(len(choices({"years":{}},lf,"3")),2)
        self.assertTrue(all(a["optional"] for a in choices({"years":{}},lf,"4")))

class FolderTests(unittest.IsolatedAsyncioTestCase):
    async def test_exact_name_and_duplicates(self):
        plan={"roots":{"1":"root123"},"years":{"1":[{"key":"a","name":"Existing"},{"key":"b","name":"New"},{"key":"c","name":"Duplicate"}]}}
        folders=[{"id":"folder1","name":"Existing"},{"id":"folder2","name":"Duplicate"},{"id":"folder3","name":"Duplicate"},{"id":"folder4","name":"Other"}]
        with patch("app.program.list_folder",AsyncMock(return_value={"folders":folders,"url":"url","canUpload":True})):
            index=await year_index(None,{"Authorization":"fake"},plan,None,"1",True)
        self.assertEqual([e["state"] for e in index["entries"]],["ready","missing","duplicate","ready"])
        self.assertEqual(index["entries"][-1]["key"],"existing-folder4")
        empty=await year_index(None,None,plan,None,"1",False)
        self.assertFalse(empty["canCreate"])
        self.assertTrue(all(e["state"]=="unmapped" for e in empty["entries"]))
