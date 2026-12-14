"""python -m ksl_assistant.api [--host 0.0.0.0] [--port 8000]: starts the chatbot service (one worker: the models
are loaded once). Libraries: argparse (built in), uvicorn."""
import argparse

import uvicorn


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    a = ap.parse_args()
    uvicorn.run("ksl_assistant.api.app:app", host=a.host, port=a.port, workers=1, proxy_headers=False)


if __name__ == "__main__":
    main()
