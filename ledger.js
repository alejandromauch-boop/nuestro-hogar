const sessionKey="nuestro-hogar-v06-auth"
const db = supabase.createClient('https://jvwstyprppvqdddhknnr.supabase.co', 'sb_publishable_ub3yyQv3uHY1rw2dZ-S5ww_Tvweqevl', {
  auth: {storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
})
let home, uid, factor, timer, busy=false, generation=0, localKey, simKey
const unwrap = ({data,error}) => { if(error) throw error; return data }
const author = id => id===uid ? 'Vos' : 'Otro integrante'
let leaving=false
function leave(){
  try{localStorage.removeItem(sessionKey)}catch{}
  location.replace('./index.html')
}
function logout(){
  leaving=true
  clearInterval(timer)
  document.body.replaceChildren()
  const fallback=setTimeout(leave,3000)
  db.auth.signOut({scope:'local'}).finally(()=>{
    clearTimeout(fallback)
    leave()
  })
}
addEventListener('pageshow', e=>{if(e.persisted) location.reload()})
db.auth.onAuthStateChange((event,session)=>{
  if(!leaving && (event==='SIGNED_OUT' || (uid && session && session.user.id!==uid))){
    document.body.replaceChildren()
    location.reload()
  }
})

async function restore(){
  const access=$('access')
  const welcome=access.innerHTML
  access.textContent='Comprobando sesión…'
  try{
    const {session}=unwrap(await db.auth.getSession())
    if(!session || unwrap(await db.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel!=='aal2'){
      access.innerHTML=welcome
      return
    }
    uid=session.user.id
    await openHome()
  }catch{
    access.innerHTML='<p>No se pudo comprobar la sesión. Revisá tu conexión.</p><button onclick="location.reload()">Reintentar</button><button class="muted" onclick="logout()">Cerrar sesión</button>'
  }
}
document.addEventListener('DOMContentLoaded',restore,{once:true})

function login(){
  $('access').innerHTML = `<form onsubmit="authenticate(event)">
    <label>Correo electrónico<input id="email" type="email" autocomplete="username" required></label>
    <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
    <button>Iniciar sesión</button></form><p id="error" role="alert"></p>`
}
async function authenticate(e){
  e.preventDefault()
  const button=e.submitter
  button.disabled=true
  $('error').textContent=''
  try{
    const {user}=unwrap(await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value}))
    $('password').value=''
    uid=user.id
    const {totp,all}=unwrap(await db.auth.mfa.listFactors())
    factor=totp[0]
    if(!factor){
      for(const f of all.filter(f=>f.factor_type==='totp' && f.status==='unverified'))
        unwrap(await db.auth.mfa.unenroll({factorId:f.id}))
      factor=unwrap(await db.auth.mfa.enroll({factorType:'totp',issuer:'Nuestro Hogar'}))
    }
    $('access').innerHTML=`<div id="setup" hidden><p>Escaneá el QR con tu autenticador o ingresá esta clave manualmente. No la compartas.</p>
      <img width="180" alt="QR de configuración"><code style="display:block;overflow-wrap:anywhere"></code></div>
      <form onsubmit="verify(event)"><label>Código de tu autenticador<input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button>Verificar</button></form><p role="alert" id="error"></p><button class="muted" onclick="logout()">Salir</button>`
    if(factor.totp){
      $('setup').hidden=false
      $('setup').querySelector('img').src=factor.totp.qr_code
      $('setup').querySelector('code').textContent=factor.totp.secret
    }
    factor=factor.id
  }catch{
    $('error').textContent='No pudimos iniciar sesión. Revisá tus datos, la conexión y la configuración TOTP.'
  }finally{button.disabled=false}
}
async function verify(e){
  e.preventDefault()
  e.submitter.disabled=true
  try{
    if(!home){
      const aal=unwrap(await db.auth.mfa.getAuthenticatorAssuranceLevel())
      if(aal.currentLevel!=='aal2')
        unwrap(await db.auth.mfa.challengeAndVerify({factorId:factor,code:$('code').value}))
      $('setup').replaceChildren()
      $('code').required=false
      $('code').value=''
      e.submitter.textContent='Reintentar conexión'
    }
    await openHome()
  }catch{
    $('error').textContent= $('code').required?'No se verificó el código. Probá con uno nuevo.':'No se pudo abrir el hogar. Revisá el acceso y la conexión.'
    e.submitter.disabled=false
  }
}

async function openHome(){
  home=unwrap(await db.from('household_members').select('household_id').eq('user_id',uid).single()).household_id
  localKey='hogar-fixed-'+uid
  simKey='hogar-sim-'+uid
  try{data.fixed=JSON.parse(localStorage.getItem(localKey))??data.fixed}catch{persistent=false}
  await refresh()
  go(0)
  timer=setInterval(poll,8000)
  document.addEventListener('visibilitychange',poll)
}

let statusText='Movimientos sincronizados'
function statusMessage(message){
  statusText=message
  if($('sync')) $('sync').textContent=message
}
async function refresh(){
  const version=++generation
  const rows=[]
  for(;;){
    const batch=unwrap(await db.from('movements').select('id,created_by,amount,direction,category,occurred_on,revision')
      .eq('household_id',home).eq('currency','ARS').eq('archived',false)
      .order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+499))
    if(version!==generation) return
    rows.push(...batch)
    if(batch.length<500) break
  }
  const moves=rows.map(r=>({id:r.id,revision:r.revision,person:author(r.created_by),
    amount:Number(r.amount),type:r.direction==='income'?'Ingreso':'Gasto',cat:r.category,date:r.occurred_on}))
  if(JSON.stringify(moves)!==JSON.stringify(data.moves)){
    data.moves=moves
    if(page===1) $('history').innerHTML=historyHTML()
    if(page===0||page===4) render()
  }
  statusMessage('Movimientos sincronizados')
}
let reading=false
async function poll(){
  if(document.hidden||busy||reading) return
  reading=true
  try{await refresh()}catch{statusMessage('Sin conexión o sesión vencida. Últimos datos disponibles.')}
  finally{reading=false}
}
let editingRevision
function startEdit(id){
  edit=id
  editingRevision=data.moves.find(x=>x.id===id).revision
  render()
  scrollTo(0,0)
}
function record(e){
  e.preventDefault()
  kind=$('type').value
  const values={amount:Number($('amount').value),direction:kind==='Ingreso'?'income':'expense',
    category:$('cat').value,occurred_on:$('date').value}
  writeMove(values,edit,editingRevision)
}
function removeMove(id){
  const item=data.moves.find(x=>x.id===id)
  if(item && confirm('¿Eliminar este movimiento del hogar compartido?')) writeMove({archived:true},id,item.revision)
}
async function writeMove(values,id,revision){
  if(busy)return
  busy=true
  generation++
  statusMessage('Guardando…')
  try{
    const table=db.from('movements')
    const request=id ? table.update(values).eq('id',id).eq('revision',revision).eq('archived',false)
      : table.insert({...values,household_id:home,currency:'ARS'})
    const result=unwrap(await request.select('id').maybeSingle())
    if(!result) alert('El movimiento cambió en otro dispositivo. Revisá el historial antes de volver a editar.')
    if(page===1) go(1)
    statusMessage('Actualizando historial…')
  }catch{
    alert('No se pudo confirmar el cambio. Revisá el historial antes de repetirlo.')
  }finally{
    try{await refresh()}catch{statusMessage('Historial pendiente de actualización.')}
    busy=false
  }
}
