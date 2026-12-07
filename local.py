import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


parser = argparse.ArgumentParser(description="Serve Buildplate on the local network.")
parser.add_argument("port", nargs="?", type=int, default=8000)
args = parser.parse_args()
if not 0 <= args.port <= 65535:
    parser.error("port must be between 0 and 65535")

directory = Path(__file__).resolve().parent
handler = partial(SimpleHTTPRequestHandler, directory=str(directory))
server = ThreadingHTTPServer(("0.0.0.0", args.port), handler)
print(f"Serving {directory} at http://0.0.0.0:{server.server_port}/", flush=True)

try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
