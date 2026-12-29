const sessionKey="nuestro-hogar-v06-auth"
const db = supabase.createClient('https://jvwstyprppvqdddhknnr.supabase.co', 'sb_publishable_ub3yyQv3uHY1rw2dZ-S5ww_Tvweqevl', {
  auth: {storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}
})
let home, uid, timer, busy=false, generation=0, localKey, simKey, monthlyRows=[]
const unwrap = ({data,error}) => { if(error) throw error; return data }
const author = (id,source) => id==null ? (source?.startsWith('Excel: ') ? 'Excel' : 'Sin identificar') : id===uid ? 'Vos' : 'Otro integrante'
let welcomeName='',welcomePhrase='',paymentGroup='';
let pendingCardDoc=null,cardDocuments=[],cardReadStatus='';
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
 await loadCardDocuments();
 let templates=unwrap(await db.from('household_recurring_templates').select('*').eq('household_id',home).eq('active',true).lte('start_month',monthStart).order('display_order'));
 templates=templates.filter(x=>!x.end_month||x.end_month>=monthStart);
 if(!templates.length){monthlyRows=[];return}
 const inserts=templates.map(t=>({household_id:home,template_id:t.id,month_start:monthStart,amount:t.default_amount,paid_amount:0,status:'pending',created_by:uid}));
 unwrap(await db.from('household_monthly_obligations').upsert(inserts,{onConflict:'template_id,month_start',ignoreDuplicates:true}));
 monthlyRows=unwrap(await db.from('household_monthly_obligations').select('*,template:household_recurring_templates!inner(id,name,category,currency,is_protected,is_card_debit,default_amount,display_order)').eq('household_id',home).eq('month_start',monthStart).order('created_at'));
}
function cleanCardName(name){return String(name||'').replace(/((?:Visa|Mastercard|Amex|American Express)\s+Galicia\s+(?:ALE|LAU))\s*\([^)]*\)/gi,'$1')}
function docKeyForRow(x){return x.template.category==='Resúmenes de tarjetas'?cardOptions.find(([k,n])=>x.template.name.toLowerCase().startsWith(n.toLowerCase()))?.[0]:/^expensas departamento/i.test(x.template.name)?'expensas_departamento':/^expensas cochera/i.test(x.template.name)?'expensas_cochera':null}
function docForRow(x){return cardDocuments.find(d=>d.card_key===docKeyForRow(x)&&d.period_start===x.month_start)}
function openDocumentFor(id){const x=monthlyRows.find(r=>r.id===id);if(!x)return;documentTarget=docKeyForRow(x);pendingCardDoc=null;cardReadStatus='';go(2)}
let documentTarget=null;
let paymentQuery='',paymentFilter='Todos';
function paymentSearch(v){paymentQuery=v;document.getElementById('paymentResults').innerHTML=monthlyPaymentResults();}
function paymentFilterSet(v){paymentFilter=v;document.getElementById('paymentResults').innerHTML=monthlyPaymentResults();}
function monthlyPaymentsHTML(){return '<label>Buscar un pago<input type="search" placeholder="Ej. Visa Galicia, Terapia" value="'+esc(paymentQuery)+'" oninput="paymentSearch(this.value)"></label><label>Estado<select onchange="paymentFilterSet(this.value)">'+['Todos','Pendientes','Pagados'].map(v=>'<option '+(v===paymentFilter?'selected':'')+'>'+v+'</option>').join('')+'</select></label><div id="paymentResults">'+monthlyPaymentResults()+'</div>';}
function monthlyPaymentResults(){
 if(!monthlyRows.length)return '<article>No hay compromisos recurrentes configurados para este mes.</article>';
 const groups=[['Protegidos',x=>x.template.is_protected],['Servicios',x=>x.template.category==='Servicios'],['Débitos en tarjeta',x=>x.template.is_card_debit],['Impuestos y gastos fijos',x=>x.template.category==='Impuestos y gastos fijos'],['Resúmenes de tarjetas',x=>x.template.category==='Resúmenes de tarjetas']];
 const total=monthlyRows.filter(x=>x.status!=='not_applicable'&&x.template.currency==='ARS').reduce((a,x)=>a+Number(x.amount||0),0);
 const pending=monthlyRows.filter(x=>x.status==='pending').length;
 const sums=rows=>['ARS','USD'].map(c=>{const n=rows.filter(x=>x.status!=='not_applicable'&&x.template.currency===c).reduce((a,x)=>a+Number(x.amount||0),0);return c==='ARS'||n?formatMoveAmount(n,c):''}).filter(Boolean).join(' · ');
 if(!paymentGroup&&!paymentQuery.trim()&&paymentFilter==='Todos')return '<article class="hero"><small>'+pending+' pendientes de revisar o pagar</small></article><div class="historyGroups">'+groups.map(([title,test],i)=>{const rows=monthlyRows.filter(test);return '<button class="historyGroup" onclick="paymentSelect('+i+')"><span><strong>'+esc(title)+'</strong><small>'+rows.length+' compromisos · '+rows.filter(x=>x.status==='pending').length+' pendientes</small></span><span><strong>'+esc(sums(rows))+'</strong> ›</span></button>'}).join('')+'</div>';
 return '<button class="muted" onclick="paymentSelect(\'\')">‹ Todas las categorías</button>'+groups.filter((_,i)=>paymentQuery.trim()||paymentFilter!=='Todos'||String(i)===paymentGroup).map(([title,test])=>{
 const norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const rows=monthlyRows.filter(x=>test(x)&&(paymentFilter==='Todos'||(paymentFilter==='Pagados'?x.status==='paid':x.status==='pending'))&&norm(paymentQuery).trim().split(/\s+/).every(w=>norm(x.template.name+' '+x.template.category+' '+(x.template.category==='Resúmenes de tarjetas'?'tarjeta':'')).includes(w)));if(!rows.length)return '';
 return '<h2 class="paymentGroup">'+title+'</h2>'+rows.map(x=>{
 const t=x.template,monthName=new Date(x.month_start+'T12:00:00').toLocaleDateString('es-AR',{month:'long'}),displayName=cleanCardName(t.name)+' '+monthName,remaining=Math.max(0,Number(x.amount||0)-Number(x.paid_amount||0)),needs=x.status==='pending'&&!(Number(x.amount)>0);
 const key=docKeyForRow(x),doc=key?docForRow(x):null;
 if(key&&!doc&&x.status!=='not_applicable')return '<article><div class="line"><strong>'+esc(displayName)+'</strong><button onclick="openDocumentFor(\''+x.id+'\')">Cargar info</button></div><p class="sub">Documento mensual pendiente'+(x.amount!=null?' · Importe previsto: '+formatMoveAmount(Number(x.amount),t.currency):'')+'</p>'+(x.paid_amount>0?'<small>Pagado: '+formatMoveAmount(Number(x.paid_amount),t.currency)+'</small>':'')+'</article>';
 const statementInfo=doc&&doc.document_type==='card_statement'?'<p class="sub">Saldo del resumen: '+formatMoveAmount(Number(doc.amount),'ARS')+(doc.amount_usd?' · '+formatMoveAmount(Number(doc.amount_usd),'USD'):'')+'</p>':'';
 const badge=x.status==='not_applicable'?'No aplica':x.status==='paid'?'Pagado':needs?'Actualizar importe':x.paid_amount>0?'Pago parcial':'Pendiente';
 const paid=Number(x.paid_amount||0), complete=x.status==='paid';
 const button=(label,action,muted=true)=>'<button '+(muted?'class="muted" ':'')+'onclick="'+action+'">'+label+'</button>';
 const id="'"+x.id+"'";
 return '<article><details><summary><strong>'+esc(displayName)+'</strong> · '+badge+(paid>0?' · '+formatMoveAmount(paid,t.currency):'')+'</summary>'+statementInfo+(paid>0?'<p class="paymentMeta">Total pagado este mes</p><h2>'+formatMoveAmount(paid,t.currency)+'</h2>':'')+(!complete&&x.status!=='not_applicable'?'<label class="paymentMeta">Importe previsto<input type="number" min="0" step="0.01" value="'+(x.amount??'')+'" id="monthlyAmount-'+x.id+'" oninput="this.dataset.dirty=1"></label>'+button('Guardar importe','updateMonthlyAmount('+id+',document.getElementById(\'monthlyAmount-'+x.id+'\').value)')+(paid>0?'<p>Saldo pendiente: '+formatMoveAmount(remaining,t.currency)+'</p>':''):'')+'<div class="paymentActions">'+(x.status!=='not_applicable'?button(paid>0?'Registrar otro pago':'Registrar pago','registerRecurringPayment('+id+')',false):button('Reactivar','setMonthlyStatus('+id+',\'pending\')'))+(paid>0?button('Ver y editar pagos','editPaidItem('+id+')'):'')+(!paid&&x.status!=='not_applicable'?button('No aplica este mes','setMonthlyStatus('+id+',\'not_applicable\')'):'')+'</div></details></article>';
 }).join('');
 }).join('')+'<p class="sub">Los importes se trasladan al mes siguiente. Si un servicio no corresponde, elegí “No aplica este mes”. Los débitos en tarjeta se registran como consumo; el pago del resumen no debe cargarse otra vez como gasto.</p>';
}
async function updateMonthlyAmount(id,value){
 const row=monthlyRows.find(x=>x.id===id);if(!row)return;
 const amount=value===''?null:Number(value);if(amount!==null&&(!Number.isFinite(amount)||amount<0))return alert('Ingresá un importe válido.');
 if(busy)return;busy=true;
 try{
  unwrap(await db.from('household_monthly_obligations').update({amount,status:row.status==='not_applicable'?'not_applicable':Number(row.paid_amount||0)>0&&Number(row.paid_amount)>=Number(amount||0)?'paid':'pending'}).eq('id',id).eq('household_id',home));
  unwrap(await db.from('household_recurring_templates').update({default_amount:amount}).eq('id',row.template_id).eq('household_id',home));
  await loadMonthlyObligations();render();
 }catch{alert('No se pudo actualizar el importe. Intentá nuevamente.')}finally{busy=false}
}
async function setMonthlyStatus(id,status){
 try{unwrap(await db.from('household_monthly_obligations').update({status,updated_at:new Date().toISOString()}).eq('id',id).eq('household_id',home));await loadMonthlyObligations();render()}
 catch{alert('No se pudo actualizar el estado.')}
}
function registerRecurringPayment(id){
 if(busy)return;const row=monthlyRows.find(x=>x.id===id);if(!row)return;
 const left=Math.max(0,Number(row.amount||0)-Number(row.paid_amount||0));
 if(document.getElementById('paymentDateDialog'))return;
 const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 const dialog=document.createElement('dialog');dialog.id='paymentDateDialog';dialog.className='documentCard';
 dialog.innerHTML='<form id="paymentDateForm"><h2>Registrar pago</h2><p class="sub">'+esc(cleanCardName(row.template.name))+' · Saldo pendiente: '+esc(formatMoveAmount(left,row.template.currency))+'</p><label>Importe pagado<input id="paymentDateAmount" type="number" min="0.01" step="0.01" required value="'+(left||'')+'"></label><label>Fecha de pago<input id="paymentActualDate" type="date" required value="'+today+'"></label><div class="paymentActions"><button type="submit">Confirmar pago</button><button type="button" class="muted" id="cancelPaymentDate">Cancelar</button></div></form>';
 document.body.appendChild(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelector('#cancelPaymentDate').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const amount=Number(dialog.querySelector('#paymentDateAmount').value),paidOn=dialog.querySelector('#paymentActualDate').value;if(!Number.isFinite(amount)||amount<=0||!paidOn)return;
 busy=true;const button=dialog.querySelector('[type=submit]');button.disabled=true;
 try{unwrap(await db.rpc('register_household_recurring_payment',{p_monthly_obligation_id:id,p_amount:amount,p_paid_on:paidOn}));dialog.close();await refresh();await loadMonthlyObligations();render();}
 catch{alert('No se pudo completar la operación. Revisá el estado del pago antes de reintentar.');button.disabled=false;}finally{busy=false}
 };dialog.showModal();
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
    const batch=unwrap(await db.from('movements').select('id,created_by,description,client,protected,amount,currency,direction,category,occurred_on,revision')
      .eq('household_id',home).eq('archived',false)
      .order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+499))
    if(version!==generation) return
    rows.push(...batch)
    if(batch.length<500) break
  }
  const moves=rows.map(r=>({id:r.id,client:r.client||'',protected:!!r.protected,
    label:r.description?.startsWith('Excel: ') ? cleanCardName(r.description.split(' · ')[1]) : (r.description||''),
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
function paymentEditing(){return !!document.activeElement?.closest('#monthlyPayments input, #monthlyPayments select, #monthlyPayments textarea')||!!document.querySelector('#monthlyPayments input[data-dirty="1"]')}
async function poll(){
  if(document.hidden||busy||reading||paymentEditing()||document.getElementById('paymentDateDialog')) return
  reading=true
  try{await refresh()}catch{statusMessage('Sin conexión o sesión vencida. Últimos datos disponibles.')}
  finally{if(page===3&&!busy&&!paymentEditing()){try{await loadMonthlyObligations();if(page===3&&!busy&&!paymentEditing()&&$('monthlyPayments'))$('monthlyPayments').innerHTML=monthlyPaymentsHTML()}catch{}}reading=false}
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
    protected:kind==='Gasto' && $('protected').checked,category:$('cat').value,currency:kind==='Gasto'&&$('cat').value==='Débitos en tarjeta'?($('currency')?.value||'ARS'):'ARS',occurred_on:$('date').value,client:kind==='Ingreso'?($('client')?.value.trim()||null):null}
  if(kind==='Gasto'&&edit)delete values.client;
  if(kind==='Gasto'&&$('expenseDescription')&&!$('descriptionField').hidden){const existing=data.moves.find(x=>x.id===edit);const description=$('expenseDescription').value.trim();if(!existing||description!==(existing.label||''))values.description=description||null;}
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
      : table.insert({...values,household_id:home,currency:values.currency||'ARS'})
    const result=unwrap(await request.select('id').maybeSingle())
    if(!result) alert('El movimiento cambió en otro dispositivo. Revisá el historial antes de volver a editar.')
    if($('paidList')) $('paidList').innerHTML=paidHTML()
    if(result && (page===1||page===6)){const target=page===6?0:1;await refresh();go(target)}
    statusMessage('Actualizando historial…')
  }catch(err){
    alert('No se pudo confirmar el cambio: '+(err.message||'Revisá el historial antes de repetirlo.'))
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

const cardOptions=[
 ['visa_galicia_ale','Visa Galicia ALE'],
 ['mastercard_galicia_ale','Mastercard Galicia ALE'],
 ['visa_galicia_lau','Visa Galicia LAU'],
 ['amex_galicia_lau','Amex Galicia LAU']
];
function cardReaderHTML(){
 const opts='<option value="">Elegí la tarjeta</option>'+cardOptions.map(([v,n])=>'<option value="'+v+'" '+(pendingCardDoc?.card_key===v?'selected':'')+'>'+n+'</option>').join('');
 let out=expenseReaderHTML()+'<article class="documentCard"><h2>Leer resumen de tarjeta</h2><p class="sub">Elegí un PDF. La lectura se realiza en el navegador; el archivo original no se guarda.</p><div class="filePickerArea"><label for="cardPdf">Seleccionar archivo PDF</label><input id="cardPdf" name="cardPdf" type="file" accept=".pdf,application/pdf" aria-label="Seleccionar resumen PDF" onchange="handleCardFileChange(this)" oninput="handleCardFileChange(this)"></div><p id="cardReadStatus" class="sub" role="status">'+esc(cardReadStatus)+'</p>';
 out+='<button class="muted" onclick="startManualCard()">Cargar resumen manualmente</button>';
 if(pendingCardDoc){
  const d=pendingCardDoc;
  out+='<div class="documentNotice">Revisá los datos detectados antes de confirmar. No se importarán consumos individuales.</div><label>Tarjeta identificada<select id="cardKey">'+opts+'</select></label><div class="documentGrid">'+fieldDoc('Período (AAAA-MM)','cardPeriod',d.period)+' '+fieldDoc('Cierre','cardClosing',d.closing)+' '+fieldDoc('Vencimiento','cardDue',d.due)+' '+fieldDoc('Saldo actual ARS','cardAmount',d.amount)+' '+fieldDoc('Saldo actual USD','cardAmountUsd',d.amountUsd)+' '+fieldDoc('Pago mínimo ARS','cardMinimum',d.minimum)+' '+fieldDoc('Pago mínimo USD','cardMinimumUsd',d.minimumUsd)+' '+fieldDoc('Saldo anterior ARS','cardPrevious',d.previous)+' '+fieldDoc('Saldo anterior USD','cardPreviousUsd',d.previousUsd)+' '+fieldDoc('Intereses de financiación ARS','cardInterest',d.interest)+' '+fieldDoc('Próximo cierre','cardNextClosing',d.nextClosing)+' '+fieldDoc('Próximo vencimiento','cardNextDue',d.nextDue)+'</div><button onclick="saveCardStatement()">Confirmar y actualizar tarjeta</button> <button class="muted" onclick="pendingCardDoc=null;render()">Cancelar</button><p class="sub">Documento: '+esc(d.filename)+'</p>';
 }
 out+='</article><h2>Resúmenes procesados</h2>';
 out+=cardDocuments.some(d=>d.document_type==='card_statement')?cardDocuments.filter(d=>d.document_type==='card_statement').map(d=>'<article><div class="line"><strong>'+esc(d.card_label||d.card_key||'Tarjeta')+'</strong><small>'+esc(d.period_start||'')+'</small></div><h2>'+formatMoveAmount(Number(d.amount||0),'ARS')+(d.amount_usd?' · USD '+Number(d.amount_usd).toLocaleString('es-AR'):'')+'</h2><small>Vencimiento: '+esc(d.due_on||'No informado')+' · Pago mínimo: '+formatMoveAmount(Number(d.minimum_payment||0),'ARS')+'</small><p class="sub">Intereses: '+formatMoveAmount(Number(d.interest_amount||0),'ARS')+' · Sin consumos importados.</p></article>').join(''):'<article>Todavía no hay resúmenes procesados.</article>';
 return out;
}
function fieldDoc(label,id,value){return '<label>'+label+'<input id="'+id+'" value="'+esc(value??'')+'" placeholder="No detectado"></label>'}
function amountFromText(s){if(!s)return null;const v=String(s).replace(/\./g,'').replace(',','.').replace(/[^\d.-]/g,'');const n=Number(v);return Number.isFinite(n)?n:null}
function matchAmount(text,re){const m=text.match(re);return m?amountFromText(m[1]):null}
function dateParts(raw){
 if(!raw)return null;const m=raw.trim().match(/(\d{1,2})\s+([A-Za-zÁÉÍÓÚáéíóú]{3,})\s+(\d{2,4})/);if(!m)return null;
 const months={ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,oct:10,nov:11,dic:12};
 const key=m[2].toLowerCase().slice(0,3),mo=months[key],yr=Number(m[3])<100?2000+Number(m[3]):Number(m[3]);
 return mo?yr+'-'+String(mo).padStart(2,'0')+'-'+String(Number(m[1])).padStart(2,'0'):null;
}
function cardKeyFromText(text){
 const t=text.toLowerCase();
 if(t.includes('visa')&&/ma[uú]ch\/alejandro|alejandro daniel/.test(t))return 'visa_galicia_ale';
 if(t.includes('mastercard')&&/ma[uú]ch\/alejandro|alejandro daniel/.test(t))return 'mastercard_galicia_ale';
 if(t.includes('visa')&&/laura|lau/.test(t))return 'visa_galicia_lau';
 if((t.includes('amex')||t.includes('american express'))&&/laura|lau/.test(t))return 'amex_galicia_lau';
 return '';
}
let lastCardFile=null;
function handleCardFileChange(input){const file=input?.files?.[0];if(!file){cardReadStatus='No se recibió ningún archivo. Probá elegirlo desde la app Archivos del iPhone.';if($('cardReadStatus'))$('cardReadStatus').textContent=cardReadStatus;return;}if(file===lastCardFile)return;lastCardFile=file;readCardStatement(file)}
async function readCardStatement(file){
 if(!file)return;
 cardReadStatus='Archivo seleccionado: '+file.name+'. Preparando lectura…';
 if($('cardReadStatus'))$('cardReadStatus').textContent=cardReadStatus;
 if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))return alert('Seleccioná un archivo PDF.');
 if(!window.pdfjsLib){cardReadStatus='No se pudo cargar el motor PDF. Comprobá la conexión e intentá nuevamente.';if($('cardReadStatus'))$('cardReadStatus').textContent=cardReadStatus;return;}
 try{
  cardReadStatus='Leyendo el archivo PDF…';if($('cardReadStatus'))$('cardReadStatus').textContent=cardReadStatus;
  const bytes=await file.arrayBuffer();
  let hash='';try{const hashBuffer=await crypto.subtle.digest('SHA-256',bytes);hash=[...new Uint8Array(hashBuffer)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch{hash=file.name+'-'+file.size+'-'+file.lastModified}
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  let pdf;try{pdf=await pdfjsLib.getDocument({isEvalSupported:false,data:new Uint8Array(bytes)}).promise}catch(workerError){pdf=await pdfjsLib.getDocument({isEvalSupported:false,data:new Uint8Array(bytes),disableWorker:true}).promise}let text='';
  for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent();text+=content.items.map(x=>x.str).join(' ')+'\n'}
  const flat=text.replace(/\s+/g,' ').trim();
  const key=cardKeyFromText(text);
  const totalMatch=flat.match(/TOTAL A PAGAR\s*\$?\s*([\d.]+,\d{2})\s*(?:U\$S|\$)?\s*([\d.]+,\d{2})/i);
  const saldoMatch=flat.match(/SALDO ACTUAL\s*\$?\s*([\d.]+,\d{2})\s*U\$S\s*([\d.]+,\d{2})/i);
  const prev=flat.match(/SALDO ANTERIOR\s*([\d.]+,\d{2})\s*([\d.]+,\d{2})/i);
  const minimum=matchAmount(flat,/PAGO MINIMO[\s\S]{0,250}?\$\s*([\d.]+,\d{2})/i);
  const dateTokens=[...flat.matchAll(/\b(\d{1,2})-([A-Za-z]{3})-(\d{2,4})\b/g)].slice(0,6);
  const tokenDate=m=>m?dateParts(m[1]+' '+m[2]+' '+m[3]):null;
  const closing=tokenDate(dateTokens[2]),due=tokenDate(dateTokens[3]);
  const nextClosing=tokenDate(dateTokens[4]),nextDue=tokenDate(dateTokens[5]);
  const previous=prev?amountFromText(prev[1]):null;
  const previousUsd=prev?amountFromText(prev[2]):null;
  const total=totalMatch||saldoMatch;
  if(!key||!total||!due||minimum===null)throw new Error('No pudimos identificar con seguridad tarjeta, total, vencimiento y pago mínimo.');
  pendingCardDoc={filename:file.name,sha256:hash,card_key:key,period:due.slice(0,7),closing,due,amount:amountFromText(total[1]),amountUsd:amountFromText(total[2]),minimum,minimumUsd:null,previous,previousUsd,interest:matchAmount(flat,/INTERESES FINANCIACION\s*\$?\s*([\d.]+,\d{2})/i),nextClosing,nextDue,issuer:/GALICIA/i.test(text)?'Galicia':'No identificado'};
  cardReadStatus='Lectura completada. Revisá los datos detectados.';render();
 }catch(e){console.error(e);cardReadStatus='No se pudo leer el PDF: '+(e?.message||'error desconocido')+'. Si es un PDF escaneado como imagen, esta versión todavía no puede extraer su texto.';if($('cardReadStatus'))$('cardReadStatus').textContent=cardReadStatus;}
}
async function loadCardDocuments(){
 if(!home)return;
 const {data,error}=await db.from('document_records').select('*').eq('household_id',home).in('document_type',['card_statement','expense_statement']).order('created_at',{ascending:false}).limit(500);
 if(error)throw error;cardDocuments=data||[];
}
async function saveCardStatement(){
 if(!pendingCardDoc||busy)return;const d=pendingCardDoc;
 const val=id=>$(id)?.value.trim()||null,number=id=>val(id)===null?null:Number(val(id));
 const card=cardOptions.find(x=>x[0]===val('cardKey'));const period=val('cardPeriod'),amount=number('cardAmount');
 if(!card||!period||!/^\d{4}-\d{2}$/.test(period)||amount===null||!Number.isFinite(amount)||amount<0)return alert('Completá tarjeta, período y saldo actual en pesos.');
 busy=true;
 try{
  const duplicate=unwrap(await db.from('document_records').select('id').eq('household_id',home).eq('sha256',d.sha256).maybeSingle());
  if(duplicate)return alert('Este mismo PDF ya fue procesado. No se creó un registro duplicado.');
  const record={household_id:home,created_by:uid,sha256:d.sha256,issuer:d.issuer,document_type:'card_statement',period_start:period+'-01',due_on:val('cardDue'),amount,currency:'ARS',card_key:card[0],card_label:card[1],closing_on:val('cardClosing'),amount_usd:number('cardAmountUsd'),minimum_payment:number('cardMinimum'),minimum_payment_usd:number('cardMinimumUsd'),previous_balance:number('cardPrevious'),previous_balance_usd:number('cardPreviousUsd'),interest_amount:number('cardInterest'),next_closing_on:val('cardNextClosing'),next_due_on:val('cardNextDue'),extracted_data:{filename:d.filename,transactions_imported:false}};
  const inserted=unwrap(await db.from('document_records').insert(record).select('id').single());
  const templateName=card[1].replace('Galicia','GALICIA').replace(' ALE',' ALE').replace(' LAU',' LAU');
  const templates=unwrap(await db.from('household_recurring_templates').select('id,name').eq('household_id',home).eq('active',true).eq('category','Resúmenes de tarjetas'));
  const target=templates.find(t=>t.name.toLowerCase().startsWith(templateName.toLowerCase()));
  if(target){

   const monthStart=period+'-01';
   const existing=unwrap(await db.from('household_monthly_obligations').select('id,paid_amount').eq('template_id',target.id).eq('month_start',monthStart).maybeSingle());
   if(existing)unwrap(await db.from('household_monthly_obligations').update({due_on:val('cardDue')}).eq('id',existing.id).eq('household_id',home));
   else unwrap(await db.from('household_monthly_obligations').insert({household_id:home,template_id:target.id,month_start:monthStart,amount:null,paid_amount:0,status:'pending',due_on:val('cardDue'),created_by:uid}));
  }
  pendingCardDoc=null;await loadCardDocuments();await loadMonthlyObligations();render();alert('Resumen guardado. Se actualizó la obligación del mes cuando se encontró la tarjeta correspondiente. No se importaron consumos.');
 }catch(e){console.error(e);alert('No se pudo guardar el resumen. Revisá la conexión y los datos antes de volver a intentarlo.')}
 finally{busy=false}
}

function expenseReaderHTML(){
 const items=[['expensas_departamento','Departamento'],['expensas_cochera','Cochera']];
 const loaded=items.map(([key,label])=>({key,label,doc:cardDocuments.find(d=>d.document_type==='expense_statement'&&d.card_key===key&&d.period_start===selectedMonth+'-01')}));
 const missing=loaded.filter(x=>!x.doc);
 const summary='<article class="documentCard"><h2>Liquidaciones de expensas</h2><p class="sub">'+esc(new Date(selectedMonth+'-01T12:00:00').toLocaleDateString('es-AR',{month:'long',year:'numeric'}))+' · '+(2-missing.length)+' de 2 cargadas</p>'+loaded.map(x=>'<div class="line"><strong>'+x.label+'</strong><span class="paymentStatus">'+(x.doc?'Cargada':'Pendiente de carga')+'</span></div>'+(x.doc?'<p class="sub">'+formatMoveAmount(Number(x.doc.amount),'ARS')+(x.doc.due_on?' · Vence '+esc(x.doc.due_on):'')+'</p>':'')).join('')+(missing.length?'':'<p class="sub">Las dos liquidaciones del mes ya fueron cargadas.</p>')+'</article>';
 if(!missing.length)return summary;
 const key=missing.some(x=>x.key===documentTarget)?documentTarget:missing[0].key;
 const options=missing.map(x=>'<option value="'+x.key+'" '+(x.key===key?'selected':'')+'>'+x.label+'</option>').join('');
 return summary+'<article class="documentCard"><h2>Cargar liquidación pendiente</h2><label>Concepto<select id="expenseKey">'+options+'</select></label><label>PDF<input type="file" accept=".pdf,application/pdf" onchange="readExpensePDF(this.files[0])"></label><p id="expenseStatus" role="status"></p><label>Mes de pago<input id="expensePeriod" type="month" value="'+selectedMonth+'"></label><label>Importe total<input id="expenseAmount" type="number" min="0" step="0.01"></label><label>Fondo de reserva<input id="expenseReserve" type="number" min="0" step="0.01"></label><label>Vencimiento<input id="expenseDue" type="date"></label><button onclick="saveExpenseInfo()">Confirmar liquidación</button><p class="sub">Revisá los datos antes de confirmar. El fondo de reserva se registra sin descontarlo automáticamente del alquiler.</p></article>';
}
let expenseHash=null;
async function readExpensePDF(file){
 if(!file)return;const status=$('expenseStatus');status.textContent='Leyendo PDF…';expenseHash=null;
 try{const bytes=await file.arrayBuffer();expenseHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const pdf=await pdfjsLib.getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;let txt='';for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i);txt+=(await p.getTextContent()).items.map(x=>x.str).join(' ')+' ';}await pdf.destroy();const m=txt.match(/Total\s+1[º°o]?\s*vto\.?\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*\$?\s*([\d.]+,\d{2})/i);if(m){$('expenseDue').value=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');$('expensePeriod').value=$('expenseDue').value.slice(0,7);$('expenseAmount').value=amountFromText(m[4]);}const reserve=matchAmount(txt,/Fondos?\s+de\s+Reserva\s*\$?\s*([\d.]+,\d{2})/i);if(reserve!==null)$('expenseReserve').value=reserve;status.textContent='Revisá y completá los campos detectados.';}catch(e){status.textContent='No se pudo leer el PDF. Podés completar los datos manualmente.';}
}
async function saveExpenseInfo(){
 if(busy)return;const key=$('expenseKey').value,period=$('expensePeriod').value,raw=$('expenseAmount').value,amount=Number(raw),due=$('expenseDue').value||null,reserve=$('expenseReserve').value;
 if(!period||!raw||!Number.isFinite(amount)||amount<0)return alert('Completá mes e importe.');
 busy=true;try{const existing=cardDocuments.find(d=>d.card_key===key&&d.period_start===period+'-01');if(existing)return alert('Ya hay una liquidación para este concepto y mes.');const target=monthlyRows.find(x=>docKeyForRow(x)===key&&x.month_start===period+'-01');if(!target)return alert('Seleccioná primero el mes correspondiente en Pagos.');const label=key==='expensas_cochera'?'Expensas cochera':'Expensas departamento';unwrap(await db.from('document_records').insert({household_id:home,created_by:uid,sha256:expenseHash||crypto.randomUUID(),issuer:'Expensas',document_type:'expense_statement',period_start:period+'-01',due_on:due,amount,currency:'ARS',card_key:key,card_label:label,extracted_data:{reserve_fund:reserve===''?null:Number(reserve)}}));unwrap(await db.from('household_monthly_obligations').update({amount,due_on:due,status:Number(target.paid_amount)>=amount?'paid':'pending'}).eq('id',target.id).eq('household_id',home));expenseHash=null;await loadMonthlyObligations();go(3);}catch(e){alert('No se pudo completar la carga. Revisá si quedó guardado el documento antes de reintentar.');}finally{busy=false;}
}

function startManualCard(){pendingCardDoc={filename:'Carga manual',sha256:crypto.randomUUID(),card_key:documentTarget,period:selectedMonth,issuer:'Galicia'};render()}

async function editPaidItem(id){
 const row=monthlyRows.find(x=>x.id===id);if(!row||busy)return;
 await refresh();
 const links=unwrap(await db.from('household_recurring_payments').select('movement_id').eq('monthly_obligation_id',id).eq('household_id',home));
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const candidates=data.moves.filter(m=>m.type==='Gasto'&&m.date.slice(0,7)===row.month_start.slice(0,7)&&norm(m.label)===norm(row.template.name));
 const ids=links.map(l=>l.movement_id).filter(Boolean);
 const matches=ids.length?data.moves.filter(m=>ids.includes(m.id)):candidates;
 if(!matches.length){alert('No se encontró un movimiento asociado.');return;}
 const choice=matches.length===1?1:Number(prompt('Seleccioná el pago por número:\n'+matches.map((m,i)=>(i+1)+'. '+m.date+' · '+formatMoveAmount(m.amount,m.currency)).join('\n')));if(!Number.isInteger(choice)||choice<1||choice>matches.length)return;const m=matches[choice-1];const d=document.createElement('dialog');d.id='paymentDateDialog';d.innerHTML='<form><h2>Editar registro</h2><p>'+esc(row.template.name)+'</p><label>Importe<input type="number" min="0.01" step="0.01" required value="'+m.amount+'"></label><label>Moneda<select><option value="ARS">ARS</option><option value="USD">USD</option></select></label><label>Fecha<input type="date" required value="'+m.date+'"></label><button>Guardar cambios</button><button type="button" class="muted">Cancelar</button></form>';document.body.appendChild(d);d.querySelector('select').value=m.currency;d.querySelector('[type=button]').onclick=()=>d.close();d.onclose=()=>d.remove();d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const amount=Number(d.querySelector('[type=number]').value),currency=d.querySelector('select').value,occurred_on=d.querySelector('[type=date]').value;if(ids.includes(m.id)){if(currency!==m.currency){alert('Por ahora, la moneda de un pago vinculado no se puede cambiar.');return;}busy=true;try{unwrap(await db.rpc('edit_household_recurring_payment',{p_obligation:id,p_movement:m.id,p_revision:m.revision,p_amount:amount,p_date:occurred_on}));d.close();await refresh();await loadMonthlyObligations();render();}catch(err){alert('No se pudo guardar el pago: '+(err.message||'Intentá nuevamente.'));}finally{busy=false}return;}if(amount!==m.amount||occurred_on!==m.date){alert('Este pago anterior no tiene un vínculo verificable.');return;}if(currency!==m.currency&&confirm('¿Corregir la moneda de este movimiento?')){await writeMove({currency},m.id,m.revision);d.close();await loadMonthlyObligations();render();}};d.showModal();
}
