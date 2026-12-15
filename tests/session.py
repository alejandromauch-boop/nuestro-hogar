"""Run from repo root. All HTTP responses are local fixtures."""
import base64, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright

def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

def fixture(route):
    url = route.request.url
    if url.startswith('https://home.test/'):
        return route.fulfill(path=Path(url[18:] or 'index.html'))
    if 'household_members' in url:
        return route.fulfill(json={'household_id':'test'})
    if 'movements' in url:
        return route.fulfill(json=[])
    if 'logout' in url:
        return route.fulfill(json={})
    route.abort()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    ctx=browser.new_context(service_workers='block')
    ctx.route('**/*',fixture)
    ctx.set_default_timeout(4000)
    page=ctx.new_page()
    page.goto('https://home.test/')
    page.get_by_text('Comenzar').wait_for()
    exp=int(time.time())+3600
    for level in ['aal1','aal2']:
        token=encode({'alg':'HS256'})+'.'+encode({'aal':level,'exp':exp})+'.YWJj'
        session=dict(access_token=token,refresh_token='fixture',expires_at=exp,user={'id':'a','factors':[]})
        page.evaluate("s=>localStorage.setItem(sessionKey,JSON.stringify(s))",session)
        page.reload()
        page.get_by_text('Comenzar' if level=='aal1' else 'Bienvenidos').wait_for()
    page.close()
    page=ctx.new_page()
    page.goto('https://home.test/')
    page.get_by_text('Bienvenidos').wait_for()
    page.get_by_label('Configuración').click()
    page.get_by_text('Cerrar sesión').click()
    page.get_by_text('Comenzar').wait_for()
    assert page.evaluate('localStorage.getItem(sessionKey)') is None
    print('OK')
