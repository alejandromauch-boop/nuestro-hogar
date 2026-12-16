const sessionKey="nuestro-hogar-v06-auth"
const db = supabase.createClient('https://jvwstyprppvqdddhknnr.supabase.co', 'sb_publishable_ub3yyQv3uHY1rw2dZ-S5ww_Tvweqevl', {
  auth: {storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
})
let home, uid, timer, busy=false, generation=0, localKey, simKey
const unwrap = ({data,error}) => { if(error) throw error; return data }
const author = (id,source) => id==null ? (source?.startsWith('Excel: ') ? 'Excel' : 'Sin identificar') : id===uid ? 'Vos' : 'Otro integrante'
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
    if(!session){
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
    <button>Iniciar sesión</button></form><button class="muted" onclick="register()">Crear usuario</button><p id="error" role="alert"></p>`
}
function register(){
  $('access').innerHTML = `<form onsubmit="createAccount(event)">
    <label>Correo electrónico<input id="email" type="email" autocomplete="email" required></label>
    <label>Contraseña (mínimo 8 caracteres)<input id="password" type="password" minlength="8" autocomplete="new-password" required></label>
    <button>Crear cuenta</button></form><button class="muted" onclick="login()">Ya tengo usuario</button><p id="error" role="alert"></p>`
}
async function createAccount(e){
  e.preventDefault();const button=e.submitter;button.disabled=true;$('error').textContent=''
  try{
    const {data,error}=await db.auth.signUp({email:$('email').value.trim(),password:$('password').value})
    if(error) throw error
    $('password').value=''
    $('error').textContent=data.session?'Cuenta creada. Abriendo el hogar…':'Cuenta creada. Revisá tu correo para confirmar la dirección y luego iniciá sesión.'
    if(data.session){uid=data.user.id;await openHome()}
  }catch(err){$('error').textContent='No se pudo crear la cuenta. Puede que el correo ya esté registrado o que haya un problema de conexión.'}
  finally{button.disabled=false}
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
    await openHome()
  }catch{
    $('error').textContent='No pudimos abrir el hogar. Revisá tu correo, contraseña y conexión.'
  }finally{button.disabled=false}
}

async function openHome(){
  home=unwrap(await db.from('household_members').select('household_id').eq('user_id',uid).single()).household_id
  localKey='hogar-fixed-'+uid
  simKey='hogar-sim-'+uid
  try{
    const fixed=JSON.parse(localStorage.getItem(localKey))??[]
    data.fixed=fixed.filter(x=>!(x.id===3 && x.name==='Alquiler' && x.amount===30000)
      && !(x.id===4 && x.name==='Servicios' && x.amount===10000))
  }catch{persistent=false}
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
    const batch=unwrap(await db.from('movements').select('id,created_by,description,protected,amount,direction,category,occurred_on,revision')
      .eq('household_id',home).eq('currency','ARS').eq('archived',false)
      .order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+499))
    if(version!==generation) return
    rows.push(...batch)
    if(batch.length<500) break
  }
  const moves=rows.map(r=>({id:r.id,protected:!!r.protected,
    label:r.description?.startsWith('Excel: ') ? r.description.split(' · ')[1] : '',
    revision:r.revision,person:author(r.created_by,r.description),
    amount:Number(r.amount),type:r.direction==='income'?'Ingreso':'Gasto',cat:r.category,date:r.occurred_on}))
  if(JSON.stringify(moves)!==JSON.stringify(data.moves)){
    data.moves=moves
    if($('paidList')) $('paidList').innerHTML=paidHTML()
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
    protected:kind==='Gasto' && $('protected').checked,category:$('cat').value,occurred_on:$('date').value}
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
    if($('paidList')) $('paidList').innerHTML=paidHTML()
    if(page===1) go(1)
    statusMessage('Actualizando historial…')
  }catch{
    alert('No se pudo confirmar el cambio. Revisá el historial antes de repetirlo.')
  }finally{
    try{await refresh()}catch{statusMessage('Historial pendiente de actualización.')}
    busy=false
  }
}

function paidHTML(){
  const paid=data.moves.filter(x=>x.protected && x.type==='Gasto')
  if(!paid.length) return ''
  const months=[...new Set(paid.map(x=>x.date.slice(0,7)))].sort().reverse()
  return months.map(month=>{
    const rows=paid.filter(x=>x.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date))
    const title=new Date(month+'-01T12:00:00').toLocaleDateString('es-AR',{month:'long',year:'numeric'})
    return `<article><strong>Protegidos pagados · ${esc(title)}</strong>
      <h2>${fmt(rows.reduce((s,x)=>s+x.amount,0))}</h2>
      ${rows.map(x=>`<p class="line"><span>${esc(x.label||x.cat)}<br><small>Pagado · ${esc(x.date.split('-').reverse().join('/'))}</small></span><strong>${fmt(x.amount)}</strong></p>`).join('')}
      <small>Ya incluidos en los egresos del hogar.</small></article>`
  }).join('')
}
