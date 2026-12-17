const sessionKey="nuestro-hogar-v06-auth"
const db = supabase.createClient('https://jvwstyprppvqdddhknnr.supabase.co', 'sb_publishable_ub3yyQv3uHY1rw2dZ-S5ww_Tvweqevl', {
  auth: {storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
})
let home, uid, timer, busy=false, generation=0, localKey, simKey, monthlyRows=[]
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
    await openHome()
  }catch{
    $('error').textContent='No pudimos abrir el hogar. Revisá tu correo, contraseña y conexión.'
  }finally{button.disabled=false}
}


const recurringSeed=[
 {name:'Alquiler + cochera',category:'Gastos fijos',currency:'ARS',amount:868284.75,protected:true},
 {name:'Swiss Medical – Plan familiar',category:'Gastos fijos',currency:'ARS',amount:691418.17,protected:true},
 {name:'Helters (antes Maternal Karin)',category:'Gastos fijos',currency:'ARS',amount:730000,protected:true},
 {name:'Expensas departamento',category:'Gastos fijos',currency:'ARS',amount:203216.14},
 {name:'Expensas cochera',category:'Gastos fijos',currency:'ARS',amount:48727.08},
 {name:'Luz',category:'Gastos fijos',currency:'ARS',amount:null},
 {name:'ALSMI',category:'Gastos fijos',currency:'ARS',amount:null},
 {name:'Gas',category:'Gastos fijos',currency:'ARS',amount:null},
 {name:'Mantenimiento Galicia',category:'Gastos fijos',currency:'ARS',amount:75600},
 {name:'Contadora',category:'Gastos fijos',currency:'ARS',amount:80000},
 {name:'Pilates',category:'Gastos fijos',currency:'ARS',amount:55000},
 {name:'SAGVB',category:'Débitos en tarjeta',currency:'ARS',amount:184350,card:true},
 {name:'Movistar',category:'Débitos en tarjeta',currency:'ARS',amount:25912,card:true},
 {name:'SMG Cells',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Cuota Toyota',category:'Débitos en tarjeta',currency:'ARS',amount:563123.46,card:true},
 {name:'Seguro casa',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Seguro Polo – La Segunda',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Telecentro',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Peajes',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Netflix',category:'Débitos en tarjeta',currency:'ARS',amount:19999,card:true},
 {name:'YouTube',category:'Débitos en tarjeta',currency:'USD',amount:9.49,card:true},
 {name:'Spotify',category:'Débitos en tarjeta',currency:'ARS',amount:null,card:true},
 {name:'Rendair',category:'Débitos en tarjeta',currency:'USD',amount:19,card:true},
 {name:'ChatGPT',category:'Débitos en tarjeta',currency:'USD',amount:null,card:true},
 {name:'iCloud',category:'Débitos en tarjeta',currency:'USD',amount:null,card:true},
 {name:'Google One',category:'Débitos en tarjeta',currency:'USD',amount:1.99,card:true},
 {name:'Adobe',category:'Débitos en tarjeta',currency:'ARS',amount:17599.99,card:true}
];
function formatMoveAmount(amount,currency='ARS'){return new Intl.NumberFormat('es-AR',{style:'currency',currency:currency||'ARS',maximumFractionDigits:2}).format(amount)}
async function ensureRecurringTemplates(){
 const existing=unwrap(await db.from('household_recurring_templates').select('id').eq('household_id',home).limit(1));
 if(existing.length)return;
 const rows=recurringSeed.map((x,i)=>({household_id:home,name:x.name,category:x.category,currency:x.currency,default_amount:x.amount,is_protected:!!x.protected,is_card_debit:!!x.card,active:true,start_month:'2027-01-01',display_order:i,created_by:uid}));
 unwrap(await db.from('household_recurring_templates').insert(rows));
}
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
 const groups=[['Gastos protegidos',x=>x.template.is_protected],['Gastos fijos',x=>!x.template.is_protected&&!x.template.is_card_debit],['Débitos en tarjeta',x=>x.template.is_card_debit]];
 const total=monthlyRows.filter(x=>x.status!=='not_applicable'&&x.template.currency==='ARS').reduce((a,x)=>a+Number(x.amount||0),0);
 const pending=monthlyRows.filter(x=>x.status==='pending').length;
 return '<article class="hero"><small>Compromisos previstos en pesos</small><div class="money">'+fmt(total)+'</div><small>'+pending+' pendientes de revisar o pagar</small></article>'+groups.map(([title,test])=>{
 const rows=monthlyRows.filter(test);if(!rows.length)return '';
 return '<h2 class="paymentGroup">'+title+'</h2>'+rows.map(x=>{
 const t=x.template,remaining=Math.max(0,Number(x.amount||0)-Number(x.paid_amount||0)),needs=x.status==='pending'&&!(Number(x.amount)>0);
 const badge=x.status==='not_applicable'?'No aplica':x.status==='paid'?'Pagado':needs?'Actualizar importe':x.paid_amount>0?'Pago parcial':'Pendiente';
 return '<article><div class="paymentRow"><div><strong>'+esc(t.name)+'</strong><div class="paymentMeta">'+(t.currency==='USD'?'Importe en dólares':'Importe en pesos')+(t.is_protected?' · Protegido':'')+'</div></div><span class="paymentStatus">'+badge+'</span></div><div class="paymentRow"><div><label class="paymentMeta">Importe del mes<input type="number" min="0" step="0.01" placeholder="Actualizar importe" value="'+(x.amount??'')+'" onchange="updateMonthlyAmount(\''+x.id+'\',this.value)"></label></div><div class="paymentAmount">'+(x.status==='not_applicable'?'—':formatMoveAmount(Number(x.amount||0),t.currency))+'</div></div><div class="paymentActions">'+(x.status!=='not_applicable'&&x.status!=='paid'&&Number(x.amount)>Number(x.paid_amount)?'<button onclick="registerRecurringPayment(\''+x.id+'\')">Registrar pago</button>':'')+(x.status==='not_applicable'?'<button class="muted" onclick="setMonthlyStatus(\''+x.id+'\',\'pending\')">Reactivar</button>':'<button class="muted" onclick="setMonthlyStatus(\''+x.id+'\',\'not_applicable\')">No aplica este mes</button>')+'</div>'+(x.paid_amount>0?'<div class="paymentMeta">Pagado: '+formatMoveAmount(Number(x.paid_amount),t.currency)+' · Restante: '+formatMoveAmount(remaining,t.currency)+'</div>':'')+'</article>';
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
 const raw=prompt('¿Cuánto pagaron?\nSaldo pendiente: '+formatMoveAmount(left,row.template.currency),String(left));if(raw===null)return;
 const amount=Number(raw.replace(',','.'));if(!Number.isFinite(amount)||amount<=0||amount>left)return alert('El importe debe ser mayor a cero y no superar el saldo pendiente.');
 busy=true;
 try{
  const paidOn=new Date().toLocaleDateString('en-CA');
  const movement=unwrap(await db.from('movements').insert({household_id:home,created_by:uid,direction:'expense',amount,currency:row.template.currency,occurred_on:paidOn,category:row.template.category,description:row.template.name,protected:row.template.is_protected}).select('id').single());
  unwrap(await db.from('household_recurring_payments').insert({household_id:home,monthly_obligation_id:id,amount,paid_on:paidOn,movement_id:movement.id,created_by:uid}));
  const paid=Number(row.paid_amount||0)+amount,status=paid>=Number(row.amount)?'paid':'pending';
  unwrap(await db.from('household_monthly_obligations').update({paid_amount:paid,status,updated_at:new Date().toISOString()}).eq('id',id).eq('household_id',home));
  await refresh();await loadMonthlyObligations();render();
 }catch{alert('No se pudo completar el registro. Revisá Movimientos antes de volver a intentarlo para evitar duplicar el pago.')}
 finally{busy=false}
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
  await ensureRecurringTemplates()
  await loadMonthlyObligations()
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
      .eq('household_id',home).eq('archived',false)
      .order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+499))
    if(version!==generation) return
    rows.push(...batch)
    if(batch.length<500) break
  }
  const moves=rows.map(r=>({id:r.id,protected:!!r.protected,
    label:r.description?.startsWith('Excel: ') ? r.description.split(' · ')[1] : '',
    revision:r.revision,person:author(r.created_by,r.description),
    amount:Number(r.amount),currency:r.currency||'ARS',type:r.direction==='income'?'Ingreso':'Gasto',cat:r.category,date:r.occurred_on}))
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
    protected:kind==='Gasto' && $('protected').checked,category:$('cat').value,occurred_on:$('date').value}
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
