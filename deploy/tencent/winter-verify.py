"""Read-only post-deploy verifier for Winter 2026 release (zero live business writes)."""
import argparse, json, urllib.error, urllib.request


def fetch(base: str, path: str, token: str = ''):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    req = urllib.request.Request(base.rstrip('/') + path, headers=headers)
    with urllib.request.urlopen(req, timeout=8) as r:
        return r.status, dict(r.headers), r.read()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://127.0.0.1:14179')
    parser.add_argument('--revision', default='')
    parser.add_argument('--admin-token', default='')
    parser.add_argument('--winter-enabled', choices=['1', '0'], default='1')
    args = parser.parse_args()

    status, headers, body = fetch(args.base_url, '/health')
    assert status == 200, f'/health returned {status}'
    if args.revision:
        actual = headers.get('X-Buzhi-Revision') or headers.get('x-buzhi-revision')
        assert actual == args.revision, f'Revision mismatch: expected {args.revision}, got {actual}'

    # Legacy core routes must stay 200
    for path in ['/', '/draw.html', '/collection.html', '/office.html', '/resident.html', '/admin', '/admin/v2/', '/api/catalog', '/api/assets-manifest']:
        st, _, _ = fetch(args.base_url, path)
        assert st == 200, f'Legacy route failed: {path} -> {st}'

    # Admin winter routes must reject unauthenticated requests (403)
    for path in ['/api/admin/winter/festival', '/api/admin/winter/catalog', '/api/admin/winter/tickets']:
        try:
            fetch(args.base_url, path)
            raise AssertionError(f'Unauthenticated admin route succeeded: {path}')
        except urllib.error.HTTPError as e:
            assert e.code in (403, 404), f'Unexpected unauth status for {path}: {e.code}'
            if args.winter_enabled == '1':
                assert e.code == 403, f'Expected 403 for {path}, got {e.code}'

    if args.winter_enabled == '1':
        for path in ['/winter-checkin.html', '/winter-gacha.html', '/winter-shop.html', '/winter-tree.html', '/api/winter/festival', '/api/winter/catalog', '/api/winter/shop/offers']:
            st, _, _ = fetch(args.base_url, path)
            assert st == 200, f'Winter route failed: {path} -> {st}'
        if args.admin_token:
            for path in ['/api/admin/winter/festival', '/api/admin/winter/catalog', '/api/admin/winter/tickets', '/api/admin/winter/wishes', '/api/admin/winter/records']:
                st, _, _ = fetch(args.base_url, path, args.admin_token)
                assert st == 200, f'Authenticated admin route failed: {path} -> {st}'

    print(json.dumps({
        'readOnlyVerification': 'PASS',
        'baseUrl': args.base_url,
        'revision': args.revision or (headers.get('X-Buzhi-Revision') or headers.get('x-buzhi-revision')),
        'winterEnabled': args.winter_enabled == '1',
        'liveBusinessWrites': 0,
    }))


if __name__ == '__main__':
    main()
