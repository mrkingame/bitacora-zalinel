/* Estado derivado de lectura. Sin almacenamiento ni rutas de escritura. */
((g)=>{
 const keys=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
 const scope=c=>keys.map(k=>c?.[k]);
 const exact=(a,b)=>scope(a).every((v,i)=>typeof v==='string'&&v&&v===scope(b)[i]);
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
 function project(context,orders,actual,verified=()=>false,receipt=()=>null){
   const groups=new Map(),ids=new Map(),bad=new Set();
   const key=(date,type)=>JSON.stringify([date,type]);
   for(const r of orders){
     if(r.estado==='cancelado')continue;
     const k=key(r.fecha,r.formato);
     if(!r.pedido_id||ids.has(r.pedido_id)||r.estado!=='programado'||!Number.isSafeInteger(r.cantidad)||r.cantidad<1||
        !/^QTP\d{2,4}$/.test(r.formato)||!/^\d{4}-\d\d-\d\d$/.test(r.fecha)||!Number.isFinite(Date.parse(r.fecha))||new Date(r.fecha).toISOString().slice(0,10)!==r.fecha){
       bad.add(k);if(ids.has(r.pedido_id))bad.add(ids.get(r.pedido_id));continue;
     }
     ids.set(r.pedido_id,k);
     const row=groups.get(k)||{fecha:r.fecha,formato:r.formato,total:0,changed:false,n:0};
     row.total+=r.cantidad;row.changed||=!!r.reprogramaciones?.length;row.n++;groups.set(k,row);
   }
   const sums=new Map(),day=today();
   if(actual?.available===true&&!actual.errors?.length&&Array.isArray(actual.rows)){
     for(const t of g.ZalinelProgramCompliance.dedupe(actual.rows.filter(t=>exact(context,t.contexto)))){
       for(const part of t.types){
         const k=key(t.fecha,g.ZalinelProgramCompliance.format(part.tipo));
         if(!Number.isSafeInteger(part.mangas)||part.mangas<0)bad.add(k);
         else sums.set(k,(sums.get(k)||0)+part.mangas);
       }
     }
   }
   return (date,type)=>{
     const k=key(date,type),r=groups.get(k);
     if(!r||bad.has(k)||!exact(context,context)||!Number.isSafeInteger(r.total))return {status:'unknown',label:'No confirmado'};
     const ready=date<=day&&verified(date)&&Number.isSafeInteger(sums.get(k));
     const good=ready?sums.get(k):null;
     const ref=JSON.stringify([scope(context),date,type]);
     // El integrador de laboratorio entrega proyecciones ya verificadas. Sin adaptador en ambos clientes.
     const closed=ready&&receipt(ref);
     const match=closed&&closed.ref===ref&&closed.good===good&&closed.total===r.total;
     const status=match?(good>=r.total?'full':'partial'):r.changed?'changed':'pending';
     const name={changed:'Reprogramado',pending:'Pendiente',full:'Cerrado',partial:'Cerrado'}[status];
     const ratio=ready?(good<r.total?Math.min(99,Math.round(100*good/r.total)):Math.round(100*good/r.total))+'%':'No confirmado';
     return {...r,status,good,ratio,ref,label:name+' · '+ratio,comment:match?closed.comment:null};
   };
 }
 function markup(r,compact=false,units){
   const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
   const title=r.n>1?'Total '+r.formato+' · ':'';
   const counts=r.good==null?'':(units?r.good+' de '+r.total+' '+units:r.n>1?r.good+' / '+r.total+' unidades':r.good+' fabricadas')+' · ';
   const extra=units&&r.good>=r.total?' · Meta cumplida'+(r.good>r.total?' · '+(r.good-r.total)+' sobre lo pedido':''):'';
   const note=r.comment&&!compact?' · '+r.comment.text+' — '+r.comment.author+' · '+r.comment.at:'';
   return '<span class="zs15 '+r.status+'">'+esc(title+(compact||r.good==null?r.label:counts+r.ratio+' · '+r.label.split(' · ')[0])+extra+note)+'</span>';
 }
 g.ProgramStatus={colors:{unknown:"#c4ced9",changed:"#8dc4ff",pending:"#c4ced9",full:"#85e7b3",partial:"#ffdd74"},project,markup,today};
})(globalThis);
