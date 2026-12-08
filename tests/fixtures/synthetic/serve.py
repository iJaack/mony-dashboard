#!/usr/bin/env python3
"""Serve the real site with synthetic-only JSON, without fetching providers."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
import argparse

FIXTURES = Path(__file__).resolve().parent
SITE = FIXTURES.parents[2] / 'site'
VARIANTS = ('p24-within', 'p24-over')


class SyntheticHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, fixture_dir=FIXTURES, **kwargs):
        self.fixture_dir = fixture_dir
        super().__init__(*args, directory=str(SITE), **kwargs)

    def translate_path(self, path):
        # Normalize through the same URL handling as the static file server
        # before checking the boundary, including escaped and dotted paths.
        translated = Path(super().translate_path(path))
        parts = translated.relative_to(SITE).parts
        if parts and parts[0].lower() == 'data':
            if len(parts) == 2 and parts[1] in {file.name for file in FIXTURES.glob('*.json')}:
                candidate = self.fixture_dir / parts[1]
                return str(candidate if candidate.is_file() else FIXTURES / parts[1])
            return str(FIXTURES / '.unavailable')
        return str(translated)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--variant', choices=VARIANTS)
    args = parser.parse_args()
    fixture_dir = FIXTURES / 'variants' / args.variant if args.variant else FIXTURES
    handler = partial(SyntheticHandler, fixture_dir=fixture_dir)
    print(f'Synthetic fixtures only ({args.variant or "base"}): http://127.0.0.1:{args.port}', flush=True)
    ThreadingHTTPServer.request_queue_size = 64
    ThreadingHTTPServer(('127.0.0.1', args.port), handler).serve_forever()
