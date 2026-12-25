"""Read-only post-deploy verifier for Winter 2026 release (zero live business writes)."""
import argparse, json, urllib.error, urllib.request


def fetch(base: str, path: str, token: str = ''):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    req = urllib.request.Request(base.rstrip('/') + path, headers=headers)
    with urllib.request.urlopen(req, timeout=8) as r:
        return r.status, dict(r.headers), r.read()


def fetch_status(base: str, path: str, token: str = ''):
    try:
        st, headers, body = fetch(base, path, token)
        return st, headers, body
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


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

    # Read module open states
    mst, _, mbody = fetch(args.base_url, '/api/site-modules')
    assert mst == 200, f'/api/site-modules returned {mst}'
    modules = json.loads(mbody.decode('utf-8')).get('modules', {})

    # Legacy core routes must stay 200
    for path in ['/', '/draw.html', '/collection.html', '/office.html', '/resident.html', '/admin', '/admin/v2/', '/api/catalog', '/api/assets-manifest']:
        st, _, _ = fetch(args.base_url, path)
        assert st == 200, f'Legacy route failed: {path} -> {st}'

    # Retired fusion page must return 410
    fst, _, _ = fetch_status(args.base_url, '/fusion.html')
    assert fst == 410, f'Expected /fusion.html -> 410, got {fst}'

    # Admin winter routes must reject unauthenticated requests (403)
    for path in ['/api/admin/winter/festival', '/api/admin/winter/catalog', '/api/admin/winter/tickets', '/api/admin/site-modules']:
        st, _, _ = fetch_status(args.base_url, path)
        assert st in (403, 404), f'Unexpected unauth status for {path}: {st}'
        if args.winter_enabled == '1' or path == '/api/admin/site-modules':
            assert st == 403, f'Expected 403 for {path}, got {st}'

    if args.winter_enabled == '1':
        for path, mod_id in [
            ('/winter-checkin.html', 'winter_checkin'),
            ('/winter-gacha.html', 'winter_gacha'),
            ('/winter-shop.html', 'winter_shop'),
            ('/winter-tree.html', 'winter_tree'),
            ('/studio/', 'studio'),
        ]:
            expected = 200 if modules.get(mod_id, {}).get('isOpen', False) else 403
            st, _, _ = fetch_status(args.base_url, path)
            assert st == expected, f'Module route {path} ({mod_id}) expected {expected}, got {st}'

        for path in ['/api/winter/festival', '/api/winter/catalog', '/api/winter/shop/offers']:
            st, _, _ = fetch(args.base_url, path)
            assert st == 200, f'Winter API failed: {path} -> {st}'

        if args.admin_token:
            for path in ['/api/admin/site-modules', '/api/admin/commissions', '/api/admin/winter/festival', '/api/admin/winter/catalog', '/api/admin/winter/tickets', '/api/admin/winter/wishes', '/api/admin/winter/records']:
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
