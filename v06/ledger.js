const sessionKey="nuestro-hogar-v06-auth"
const db = supabase.createClient('https://jvwstyprppvqdddhknnr.supabase.co', 'sb_publishable_ub3yyQv3uHY1rw2dZ-S5ww_Tvweqevl', {
  auth: {storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
})
let home, uid, timer, busy=false, generation=0, localKey, simKey, monthlyRows=[]
const unwrap = ({data,error}) => { if(error) throw error; return data }
const author = (id,source) => id==null ? (source?.startsWith('Excel: ') ? 'Excel' : 'Sin identificar') : id===uid ? 'Vos' : 'Otro integrante'
let welcomeName='',welcomePhrase='',paymentGroup='';
const welcomePhrases=['Cada pequeño paso de hoy nos acerca al futuro que queremos construir juntos.','Construir nuestro futuro empieza con las pequeñas decisiones de hoy.','Cada paso cuenta cuando tenemos un objetivo compartido.','Organizar nuestro presente es cuidar nuestro futuro.','Lo importante no es hacerlo perfecto, sino avanzar juntos.','Un día más para construir lo que soñamos.'];
function paymentSelect(g){paymentGroup=g===''?'':String(g);render();scrollTo(0,0)}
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

function prepareWelcome(user){
    const name=String(user.user_metadata?.first_name||user.user_metadata?.full_name||user.email?.split('@')[0]||'').toLowerCase();
    welcomeName=name.includes('laura')||name.startsWith('lau')?'Lau':name.includes('alejandro')||name.startsWith('ale')?'Ale':'';
    welcomePhrase=welcomePhrases[Math.floor(Math.random()*welcomePhrases.length)];

}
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
    prepareWelcome(session.user)
    await openHome(true)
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
    prepareWelcome(user)
    await openHome(true)
  }catch{
    $('error').textContent='No pudimos abrir el hogar. Revisá tu correo, contraseña y conexión.'
  }finally{button.disabled=false}
}


function formatMoveAmount(amount,currency='ARS'){return new Intl.NumberFormat('es-AR',{style:'currency',currency:currency||'ARS',maximumFractionDigits:2}).format(amount)}
async function ensureRecurringTemplates(){}
async function loadMonthlyObligations(){
 const monthStart=selectedMonth+'-01';
 let templates=unwrap(await db.from('household_recurring_templates').select('*').eq('household_id',home).eq('active',true).lte('start_month',monthStart).order('display_order'));
 templates=templates.filter(x=>!x.end_month||x.end_month>=monthStart);
 if(!templates.length){monthlyRows=[];return}
 const inserts=templates.map(t=>({household_id:home,template_id:t.id,month_start:monthStart,amount:t.default_amount,paid_amount:0,status:'pending',created_by:uid}));
 unwrap(await db.from('household_monthly_obligations').upsert(inserts,{onConflict:'template_id,month_start',ignoreDuplicates:true}));
 monthlyRows=unwrap(await db.from('household_monthly_obligations').select('*,template:household_recurring_templates!inner(id,name,category,currency,is_protected,is_card_debit,default_amount,display_order)').eq('household_id',home).eq('month_start',monthStart).order('created_at'));
}
function monthlyPaymentsHTML(){
 if(!monthlyRows.length)return '<article>No hay compromisos recurrentes configurados para este mes.</article>';
 const groups=[['Protegidos',x=>x.template.is_protected],['Servicios',x=>x.template.category==='Servicios'],['Débitos en tarjeta',x=>x.template.is_card_debit],['Impuestos y gastos fijos',x=>x.template.category==='Impuestos y gastos fijos'],['Resúmenes de tarjetas',x=>x.template.category==='Resúmenes de tarjetas']];
 const total=monthlyRows.filter(x=>x.status!=='not_applicable'&&x.template.currency==='ARS').reduce((a,x)=>a+Number(x.amount||0),0);
 const pending=monthlyRows.filter(x=>x.status==='pending').length;
 const sums=rows=>['ARS','USD'].map(c=>{const n=rows.filter(x=>x.status!=='not_applicable'&&x.template.currency===c).reduce((a,x)=>a+Number(x.amount||0),0);return c==='ARS'||n?formatMoveAmount(n,c):''}).filter(Boolean).join(' · ');
 if(!paymentGroup)return '<article class="hero"><small>Compromisos previstos del mes</small><div class="money">'+esc(sums(monthlyRows))+'</div><small>'+pending+' pendientes de revisar o pagar</small></article><div class="historyGroups">'+groups.map(([title,test],i)=>{const rows=monthlyRows.filter(test);return '<button class="historyGroup" onclick="paymentSelect('+i+')"><span><strong>'+esc(title)+'</strong><small>'+rows.length+' compromisos · '+rows.filter(x=>x.status==='pending').length+' pendientes</small></span><span><strong>'+esc(sums(rows))+'</strong> ›</span></button>'}).join('')+'</div>';
 return '<button class="muted" onclick="paymentSelect(\'\')">‹ Todas las categorías</button>'+groups.filter((_,i)=>String(i)===paymentGroup).map(([title,test])=>{
 const rows=monthlyRows.filter(test);if(!rows.length)return '';
 return '<h2 class="paymentGroup">'+title+'</h2>'+rows.map(x=>{
 const t=x.template,monthName=new Date(x.month_start+'T12:00:00').toLocaleDateString('es-AR',{month:'long'}),displayName=t.name+' '+monthName,remaining=Math.max(0,Number(x.amount||0)-Number(x.paid_amount||0)),needs=x.status==='pending'&&!(Number(x.amount)>0);
 const badge=x.status==='not_applicable'?'No aplica':x.status==='paid'?'Pagado':needs?'Actualizar importe':x.paid_amount>0?'Pago parcial':'Pendiente';
 return '<article><div class="paymentRow"><div><strong>'+esc(displayName)+'</strong><div class="paymentMeta">'+(t.currency==='USD'?'Importe en dólares':'Importe en pesos')+(t.is_protected?' · Protegido':'')+'</div></div><span class="paymentStatus">'+badge+'</span></div><div class="paymentRow"><div><label class="paymentMeta">Importe del mes<input type="number" min="0" step="0.01" placeholder="Actualizar importe" value="'+(x.amount??'')+'" onchange="updateMonthlyAmount(\''+x.id+'\',this.value)"></label></div><div class="paymentAmount">'+(x.status==='not_applicable'?'—':formatMoveAmount(Number(x.amount||0),t.currency))+'</div></div><div class="paymentActions">'+(x.status!=='not_applicable'&&x.status!=='paid'&&Number(x.amount)>Number(x.paid_amount)?'<button onclick="registerRecurringPayment(\''+x.id+'\')">Registrar pago</button>':'')+(x.status==='not_applicable'?'<button class="muted" onclick="setMonthlyStatus(\''+x.id+'\',\'pending\')">Reactivar</button>':'<button class="muted" onclick="setMonthlyStatus(\''+x.id+'\',\'not_applicable\')">No aplica este mes</button>')+'</div>'+(x.paid_amount>0?'<div class="paymentMeta">Pagado: '+formatMoveAmount(Number(x.paid_amount),t.currency)+' · Restante: '+formatMoveAmount(remaining,t.currency)+'</div>':'')+'</article>';
 }).join('');
 }).join('')+'<p class="sub">Los importes se trasladan al mes siguiente. Si un servicio no corresponde, elegí “No aplica este mes”. Los débitos en tarjeta se registran como consumo; el pago del resumen no debe cargarse otra vez como gasto.</p>';
}
async function updateMonthlyAmount(id,value){
 const row=monthlyRows.find(x=>x.id===id);if(!row)return;
 const amount=value===''?null:Number(value);if(amount!==null&&(!Number.isFinite(amount)||amount<0))return alert('Ingresá un importe válido.');
 try{
  unwrap(await db.from('household_monthly_obligations').update({amount}).eq('id',id).eq('household_id',home));
  unwrap(await db.from('household_recurring_templates').update({default_amount:amount}).eq('id',row.template_id).eq('household_id',home));
  await loadMonthlyObligations();render();
 }catch{alert('No se pudo actualizar el importe. Intentá nuevamente.')}
}
async function setMonthlyStatus(id,status){
 try{unwrap(await db.from('household_monthly_obligations').update({status,updated_at:new Date().toISOString()}).eq('id',id).eq('household_id',home));await loadMonthlyObligations();render()}
 catch{alert('No se pudo actualizar el estado.')}
}
async function registerRecurringPayment(id){
 if(busy)return;const row=monthlyRows.find(x=>x.id===id);if(!row)return;
 const left=Number(row.amount||0)-Number(row.paid_amount||0);if(left<=0)return;
 const raw=prompt('¿Cuánto pagaron?\\nSaldo pendiente: '+formatMoveAmount(left,row.template.currency),String(left));if(raw===null)return;
 const amount=Number(raw.replace(',','.'));if(!Number.isFinite(amount)||amount<=0||amount>left)return alert('El importe debe ser mayor a cero y no superar el saldo pendiente.');
 busy=true;
 try{
  const paidOn=new Date().toLocaleDateString('en-CA');
  unwrap(await db.rpc('register_household_recurring_payment',{p_monthly_obligation_id:id,p_amount:amount,p_paid_on:paidOn}));
  await refresh();await loadMonthlyObligations();render();
 }catch{alert('No se pudo registrar el pago. No se guardó parcialmente; revisá el estado antes de volver a intentarlo.')}
 finally{busy=false}
}
async function openHome(greet=false){
  home=unwrap(await db.from('household_members').select('household_id').eq('user_id',uid).single()).household_id
  localKey='hogar-fixed-'+uid
  simKey='hogar-sim-'+uid
  try{
    const fixed=JSON.parse(localStorage.getItem(localKey))??[]
    data.fixed=fixed.filter(x=>!(x.id===3 && x.name==='Alquiler' && x.amount===30000)
      && !(x.id===4 && x.name==='Servicios' && x.amount===10000))
  }catch{persistent=false}
  await refresh()
  await ensureRecurringTemplates()
  await loadMonthlyObligations()
  go(greet?-2:0)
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
    const batch=unwrap(await db.from('movements').select('id,created_by,description,client,protected,amount,direction,category,occurred_on,revision')
      .eq('household_id',home).eq('currency','ARS').eq('archived',false)
      .order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+499))
    if(version!==generation) return
    rows.push(...batch)
    if(batch.length<500) break
  }
  const moves=rows.map(r=>({id:r.id,client:r.client||'',protected:!!r.protected,
    label:r.description?.startsWith('Excel: ') ? r.description.split(' · ')[1] : '',
    revision:r.revision,person:author(r.created_by,r.description),
    amount:Number(r.amount),currency:'ARS',type:r.direction==='income'?'Ingreso':'Gasto',cat:r.category,date:r.occurred_on}))
  if(JSON.stringify(moves)!==JSON.stringify(data.moves)){
    data.moves=moves
    if($('paidList')) $('paidList').innerHTML=paidHTML()
    if(page===1&&$('history')) $('history').innerHTML=historyHTML()
    if(page===0||page===4) render()
  }
  statusMessage('Movimientos sincronizados')
}
let reading=false
async function poll(){
  if(document.hidden||busy||reading) return
  reading=true
  try{await refresh()}catch{statusMessage('Sin conexión o sesión vencida. Últimos datos disponibles.')}
  finally{if(page===3){try{await loadMonthlyObligations();if($('monthlyPayments'))$('monthlyPayments').innerHTML=monthlyPaymentsHTML()}catch{}}reading=false}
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
  if(!home||!uid)return;const values={amount:Number($('amount').value),direction:kind==='Ingreso'?'income':'expense',
    protected:kind==='Gasto' && $('protected').checked,category:$('cat').value,occurred_on:$('date').value,client:kind==='Ingreso'?($('client')?.value.trim()||null):null}
  if(!Number.isFinite(values.amount)||values.amount<=0||!values.category||!values.occurred_on)return;writeMove(values,edit,editingRevision)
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
    if(result && (page===1||page===6)){const target=page===6?0:1;await refresh();go(target)}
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
      <h2>${fmt(rows.filter(x=>x.currency==='ARS').reduce((s,x)=>s+x.amount,0))}</h2>
      ${rows.map(x=>`<p class="line"><span>${esc(x.label||x.cat)}<br><small>Pagado · ${esc(x.date.split('-').reverse().join('/'))}</small></span><strong>${formatMoveAmount(x.amount,x.currency)}</strong></p>`).join('')}
      <small>Ya incluidos en los egresos del hogar.</small></article>`
  }).join('')
}
