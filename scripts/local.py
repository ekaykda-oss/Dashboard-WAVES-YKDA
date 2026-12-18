"""Run a private loopback instance without using any Google credentials."""
import argparse
import sys
from pathlib import Path

import uvicorn

BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE))
from app.config import Config
from app.main import create_app

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("xlsx",type=Path)
    parser.add_argument("--port",type=int,default=8000)
    parser.add_argument("--years",default="{}")
    parser.add_argument("--logframe",type=Path)
    parser.add_argument("--plan",type=Path)
    args=parser.parse_args()
    cfg=Config.from_env(dict(WAVES_MODE="local",WAVES_XLSX=str(args.xlsx),
                             APP_ORIGIN=f"http://127.0.0.1:{args.port}",PROGRAM_YEARS=args.years, WAVES_LOGFRAME_XLSX=str(args.logframe) if args.logframe else "",
                             PROGRAM_PLAN_JSON=str(args.plan) if args.plan else ""))
    uvicorn.run(create_app(cfg),host="127.0.0.1",port=args.port,proxy_headers=False,access_log=False)
