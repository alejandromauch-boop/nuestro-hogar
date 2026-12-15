from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':375,'height':800})
 p.set_default_timeout(2500)
 p.on('pageerror',lambda e:print(e))
 p.goto('http://127.0.0.1:8123/')
 print(p.evaluate('typeof db.auth.mfa.challengeAndVerify'))
 p.evaluate("""()=>{
 db.auth.signInWithPassword=async()=>({data:{user:{id:'a'}}})
 Object.assign(db.auth.mfa,{listFactors:async()=>({data:{all:[],totp:[{id:'t'}]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1'}}),challengeAndVerify:async()=>({data:{}})})
 }""")
 rows=[]
 def api(r):
  q=r.request
  if 'household_members' in q.url:return r.fulfill(json={'household_id':'test'})
  if q.method=='POST':rows.append(dict(**q.post_data_json,id='abc',created_by='a',revision=0))
  if q.method=='PATCH':rows[0].update(q.post_data_json)
  r.fulfill(json=[x for x in rows if not x.get('archived')] if q.method=='GET' else [{'id':'abc'}])
 p.route('**/rest/v1/**',api)
 click=lambda t:p.get_by_text(t,exact=True).first.click()
 click('Comenzar')
 p.fill('#email','a@example.org');p.fill('#password','fake');click('Iniciar sesión')
 p.fill('#code','123456');click('Verificar');click('Movimientos')
 p.fill('#amount','123');click('Registrar');click('Editar')
 p.fill('#amount','234');click('Guardar cambios');p.wait_for_function("data.moves[0].amount===234")
 p.on('dialog',lambda d:d.accept())
 click('Eliminar');p.wait_for_function('!data.moves.length')
 for i in range(6):p.evaluate('go('+str(i)+')')
 assert rows[0]['archived'] and rows[0]['amount']==234
 print('OK')
