"""Capture the actual UI. Requires PostgreSQL 18, built server, Playwright and Edge."""
import argparse
import os, secrets, socket, subprocess as sp, tempfile, time
from pathlib import Path
from urllib.request import urlopen
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PG = Path(os.environ.get("PGBIN", r"C:\Program Files\PostgreSQL\18\bin"))
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true", help="Verify the UI without replacing report screenshots")
args = parser.parse_args()
def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]
with tempfile.TemporaryDirectory(prefix="dsl_report_") as tmp:
    temp = Path(tmp)
    data = str(temp / "data")
    secret = secrets.token_hex(24)
    pw = temp / "pw"
    pw.write_text(secret)
    p = str(port())
    env = dict(os.environ, PGPASSWORD=secret, PORT=str(port()))
    env["DATABASE_URL"] = f"postgresql://dslqa:{secret}@127.0.0.1:{p}/dsl_demo_report"
    def run(args):
        sp.run(args, cwd=ROOT, env=env, check=True, stdout=sp.DEVNULL)
    run([PG/"initdb.exe","-D",data,"-U","dslqa","-A","scram-sha-256","--pwfile="+str(pw),"--encoding=UTF8","--locale=C"])
    pw.unlink()
    run([PG/"pg_ctl.exe","-D",data,"-l",str(temp/"pg.log"),"-o","-h 127.0.0.1 -p "+p,"-w","start"])
    try:
        run([PG/"createdb.exe","-h","127.0.0.1","-p",p,"-U","dslqa","dsl_demo_report"])
        run(["node","node_modules/prisma/build/index.js","migrate","deploy"])
        url="http://127.0.0.1:"+env["PORT"]
        for mode in ("check" if args.check else "capture", "restart"):
            server=sp.Popen(["node","dist/index.js"],cwd=ROOT,env=env,stdout=sp.DEVNULL)
            try:
                for _ in range(80):
                    if server.poll() is not None:
                        raise RuntimeError("The test server exited during startup")
                    try:
                        with urlopen(url+"/health",timeout=1): break
                    except OSError: time.sleep(.25)
                else:
                    raise RuntimeError("The test server did not become ready")
                sp.run(["node",str(HERE/"capture.cjs"),url,mode],cwd=ROOT,env=env,check=True)
            finally:
                server.terminate()
                server.wait()
    finally:
        run([PG/"pg_ctl.exe","-D",data,"-w","stop","-m","fast"])
