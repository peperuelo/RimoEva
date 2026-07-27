const STORAGE_KEY = 'performanceReviewSystemMVP_v3';
    const $ = id => document.getElementById(id);
    const clone = value => JSON.parse(JSON.stringify(value));

    let state;
    let session = { role:null, userId:null };
    let adminView = 'dashboard';
    let currentTemplateId = null;
    let currentCycleId = null;
    let currentAssignmentId = null;
    let autosaveTimer = null;

    function uid(prefix='id'){
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
    }

    function seedState(){
      const template = {
        id:'tpl-standard',
        name:'Autoevaluación semestral estándar',
        description:'Evalúa resultados, comportamientos y necesidades de desarrollo durante el periodo.',
        status:'published',
        version:1,
        createdAt:'2026-06-15T13:00:00.000Z',
        updatedAt:'2026-06-15T13:00:00.000Z',
        sections:[
          {
            id:'sec-results', title:'Resultados y objetivos', description:'Reflexiona sobre compromisos, resultados y evidencias del periodo.', weight:45,
            questions:[
              {id:'q-results-rating',type:'rating',text:'¿En qué medida cumpliste los objetivos acordados para este periodo?',required:true,commentRequired:true,scale:5,naAllowed:false},
              {id:'q-main-achievement',type:'open',text:'Describe tu logro más relevante e incluye resultados o evidencias concretas.',required:true},
              {id:'q-unmet-goal',type:'open',text:'¿Qué objetivo no se cumplió completamente y qué factores influyeron?',required:false}
            ]
          },
          {
            id:'sec-competencies', title:'Competencias y comportamientos', description:'Valora cómo trabajaste, no solo qué entregaste.', weight:35,
            questions:[
              {id:'q-teamwork',type:'rating',text:'Colaboré de forma efectiva y respetuosa con otras personas del equipo.',required:true,commentRequired:false,scale:5,naAllowed:false},
              {id:'q-communication',type:'rating',text:'Comuniqué avances, riesgos y necesidades de manera clara y oportuna.',required:true,commentRequired:true,scale:5,naAllowed:false}
            ]
          },
          {
            id:'sec-development', title:'Desarrollo y siguiente periodo', description:'Define apoyos y prioridades para continuar mejorando.', weight:20,
            questions:[
              {id:'q-support',type:'open',text:'¿Qué apoyo necesitas de tu jefe o de la organización para mejorar tu desempeño?',required:true},
              {id:'q-priority',type:'open',text:'¿Cuál debería ser tu principal prioridad de desarrollo para el siguiente periodo?',required:true}
            ]
          }
        ]
      };

      const employees = [
        {id:'emp-ana',name:'Ana Torres',email:'empleado@empresa.com',jobTitle:'Analista de soporte',department:'Soporte',active:true},
        {id:'emp-carlos',name:'Carlos Ruiz',email:'carlos@empresa.com',jobTitle:'Desarrollador frontend',department:'Tecnología',active:true},
        {id:'emp-laura',name:'Laura Díaz',email:'laura@empresa.com',jobTitle:'Especialista de talento',department:'Talento Humano',active:true},
        {id:'emp-mateo',name:'Mateo Gómez',email:'mateo@empresa.com',jobTitle:'Analista financiero',department:'Finanzas',active:true}
      ];

      const cycle = {
        id:'cycle-2026-h1',
        name:'Evaluación primer semestre 2026',
        templateId:template.id,
        templateVersion:template.version,
        templateSnapshot:clone(template),
        periodStart:'2026-01-01',
        periodEnd:'2026-06-30',
        opensAt:'2026-07-01',
        dueDate:'2026-08-15',
        status:'active',
        employeeIds:['emp-ana','emp-carlos'],
        createdAt:'2026-06-25T15:00:00.000Z',
        activatedAt:'2026-07-01T12:00:00.000Z'
      };

      return {
        templates:[template],
        employees,
        cycles:[cycle],
        assignments:[
          {
            id:'asg-ana-h1',cycleId:cycle.id,employeeId:'emp-ana',status:'in_progress',startedAt:'2026-07-20T14:30:00.000Z',lastSavedAt:'2026-07-26T16:15:00.000Z',submittedAt:null,
            answers:{
              'q-results-rating':{rating:4,comment:'Cumplí los objetivos principales y reduje el tiempo de resolución de los casos asignados.',na:false},
              'q-main-achievement':{text:'Documenté un flujo de diagnóstico que redujo escalaciones innecesarias.'}
            }
          },
          {id:'asg-carlos-h1',cycleId:cycle.id,employeeId:'emp-carlos',status:'not_started',startedAt:null,lastSavedAt:null,submittedAt:null,answers:{}}
        ]
      };
    }

    function loadState(){
      const saved = localStorage.getItem(STORAGE_KEY);
      state = saved ? JSON.parse(saved) : seedState();
      saveState();
    }
    function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}
    function resetDemo(){
      if(!confirm('Esto eliminará los cambios locales y restaurará los datos de demostración.')) return;
      state=seedState();saveState();showToast('Datos de demostración restaurados');renderCurrentView();
    }

    function escapeHtml(value=''){
      return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'})[c]);
    }
    function escAttr(value=''){return escapeHtml(value)}
    function formatDate(value){
      if(!value) return 'Sin definir';
      return new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(`${value}T12:00:00`));
    }
    function formatDateTime(value){
      if(!value) return '—';
      return new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value));
    }
    function initials(name=''){return name.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()}
    function typeLabel(type){return ({rating:'Escala de valoración',open:'Pregunta abierta'})[type]||type}
    function templateStatusLabel(s){return s==='published'?'Publicada':'Borrador'}
    function cycleStatusLabel(s){return ({draft:'Borrador',active:'Activo',closed:'Cerrado'})[s]||s}
    function assignmentStatusLabel(s){return ({not_started:'No iniciada',in_progress:'En progreso',submitted:'Enviada',overdue:'Vencida',reopened:'Reabierta'})[s]||s}
    function statusBadge(status,kind='assignment'){
      let klass='badge-draft';
      if(['active','submitted'].includes(status)) klass='badge-active';
      else if(['published','in_progress','reopened'].includes(status)) klass='badge-published';
      else if(['closed','not_started'].includes(status)) klass='badge-closed';
      else if(status==='overdue') klass='badge-overdue';
      const label=kind==='template'?templateStatusLabel(status):kind==='cycle'?cycleStatusLabel(status):assignmentStatusLabel(status);
      return `<span class="badge ${klass}">${label}</span>`;
    }

    function showToast(message){
      $('toast').textContent=message;$('toast').classList.remove('hidden');
      clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>$('toast').classList.add('hidden'),2300);
    }
    function openModal(html){$('modal').innerHTML=html;$('modalBackdrop').classList.remove('hidden')}
    function closeModal(){$('modalBackdrop').classList.add('hidden');$('modal').innerHTML=''}
    function backdropClose(event){if(event.target===$('modalBackdrop')) closeModal()}

    function loginAs(role){
      $('loginEmail').value=role==='admin'?'admin@empresa.com':'empleado@empresa.com';
      $('loginPassword').value='123456';
      performLogin();
    }
    function performLogin(){
      const email=$('loginEmail').value.trim().toLowerCase();
      const password=$('loginPassword').value;
      if(password.length<6){alert('La contraseña de demostración debe tener al menos 6 caracteres.');return}
      if(email==='admin@empresa.com') session={role:'admin',userId:'admin'};
      else {
        const employee=state.employees.find(e=>e.email.toLowerCase()===email);
        if(!employee){alert('Usa admin@empresa.com o empleado@empresa.com para esta demostración.');return}
        session={role:'employee',userId:employee.id};
      }
      $('loginScreen').classList.add('hidden');$('app').classList.remove('hidden');
      renderSession();
    }
    function logout(){
      session={role:null,userId:null};currentAssignmentId=null;
      $('app').classList.add('hidden');$('loginScreen').classList.remove('hidden');
    }
    function renderSession(){
      const isAdmin=session.role==='admin';
      $('roleBadge').textContent=isAdmin?'Administrador':'Empleado';
      $('userChip').textContent=isAdmin?'admin@empresa.com':state.employees.find(e=>e.id===session.userId)?.email||'';
      $('adminShell').classList.toggle('hidden',!isAdmin);
      $('employeeShell').classList.toggle('hidden',isAdmin);
      if(isAdmin){adminView='dashboard';renderAdmin()} else renderEmployeeHome();
    }
    function renderCurrentView(){session.role==='admin'?renderAdmin():renderEmployeeHome()}

    function navigateAdmin(view){adminView=view;currentTemplateId=null;currentCycleId=null;renderAdmin()}
    function setActiveNav(){
      ['Dashboard','Templates','Cycles','Employees','Tracking'].forEach(name=>{
        const el=$(`nav${name}`);if(el)el.classList.toggle('active',adminView===name.toLowerCase());
      });
    }
    function renderAdmin(){
      setActiveNav();
      if(adminView==='dashboard') renderAdminDashboard();
      if(adminView==='templates') renderTemplates();
      if(adminView==='template-editor') renderTemplateEditor();
      if(adminView==='cycles') renderCycles();
      if(adminView==='cycle-editor') renderCycleEditor();
      if(adminView==='employees') renderEmployees();
      if(adminView==='tracking') renderTracking();
    }

    function renderAdminDashboard(){
      const activeCycles=state.cycles.filter(c=>c.status==='active').length;
      const submitted=state.assignments.filter(a=>a.status==='submitted').length;
      const inProgress=state.assignments.filter(a=>['in_progress','reopened'].includes(a.status)).length;
      const completion=state.assignments.length?Math.round(submitted/state.assignments.length*100):0;
      const recent=state.assignments.slice().sort((a,b)=>new Date(b.lastSavedAt||0)-new Date(a.lastSavedAt||0)).slice(0,5);

      $('adminContent').innerHTML=`
        <div class="page-head">
          <div><h1>Resumen</h1><p>Visibilidad general del proceso de autoevaluación.</p></div>
          <div class="page-actions"><button class="btn btn-secondary" onclick="resetDemo()">Restaurar demo</button><button class="btn btn-primary" onclick="newCycle()">+ Crear ciclo</button></div>
        </div>
        <section class="stats-grid">
          <div class="stat-card"><div class="stat-label">Plantillas</div><div class="stat-number">${state.templates.length}</div><div class="stat-detail">${state.templates.filter(t=>t.status==='published').length} publicadas</div></div>
          <div class="stat-card"><div class="stat-label">Ciclos activos</div><div class="stat-number">${activeCycles}</div><div class="stat-detail">${state.cycles.length} ciclos totales</div></div>
          <div class="stat-card"><div class="stat-label">En progreso</div><div class="stat-number">${inProgress}</div><div class="stat-detail">de ${state.assignments.length} asignaciones</div></div>
          <div class="stat-card"><div class="stat-label">Completitud</div><div class="stat-number">${completion}%</div><div class="stat-detail">${submitted} enviadas</div></div>
        </section>
        <section class="panel">
          <div class="panel-head"><div><h2>Actividad reciente</h2><p>Últimos movimientos registrados en las autoevaluaciones.</p></div><button class="btn btn-secondary btn-small" onclick="navigateAdmin('tracking')">Ver seguimiento</button></div>
          ${recent.length?trackingTable(recent):'<div class="empty-state"><strong>No hay actividad</strong>Activa un ciclo y asigna empleados.</div>'}
        </section>
        <section class="card-grid">
          <article class="item-card"><div class="item-top"><div><h3>Diseña la evaluación</h3><p>Las plantillas contienen las secciones y preguntas reutilizables.</p></div><span class="badge badge-published">Paso 1</span></div><div class="card-actions" style="margin-top:16px"><button class="btn btn-secondary btn-small" onclick="navigateAdmin('templates')">Abrir plantillas</button></div></article>
          <article class="item-card"><div class="item-top"><div><h3>Abre un periodo</h3><p>El ciclo congela la plantilla, define fechas y genera asignaciones.</p></div><span class="badge badge-active">Paso 2</span></div><div class="card-actions" style="margin-top:16px"><button class="btn btn-secondary btn-small" onclick="navigateAdmin('cycles')">Abrir ciclos</button></div></article>
        </section>`;
    }

    function renderTemplates(){
      $('adminContent').innerHTML=`
        <div class="page-head"><div><h1>Plantillas</h1><p>Define las preguntas que podrán reutilizarse en distintos ciclos.</p></div><button class="btn btn-primary" onclick="newTemplate()">+ Crear plantilla</button></div>
        <div class="toolbar"><input id="templateSearch" class="input" placeholder="Buscar plantilla..." oninput="filterTemplateCards()"><select id="templateFilter" class="input" onchange="filterTemplateCards()"><option value="all">Todos los estados</option><option value="draft">Borradores</option><option value="published">Publicadas</option></select></div>
        <div id="templateCards" class="card-grid">${state.templates.map(templateCard).join('')}</div>`;
    }
    function templateCard(t){
      const questionCount=t.sections.reduce((sum,s)=>sum+s.questions.length,0);
      return `<article class="item-card template-card" data-name="${escAttr(t.name.toLowerCase())}" data-status="${t.status}">
        <div class="item-top"><div><h3>${escapeHtml(t.name)}</h3><p>${escapeHtml(t.description||'Sin descripción')}</p></div>${statusBadge(t.status,'template')}</div>
        <div class="meta-grid"><div class="meta-item"><strong>Versión</strong>${t.version}</div><div class="meta-item"><strong>Secciones</strong>${t.sections.length}</div><div class="meta-item"><strong>Preguntas</strong>${questionCount}</div><div class="meta-item"><strong>Actualizada</strong>${formatDateTime(t.updatedAt)}</div></div>
        <div class="card-actions"><button class="btn btn-secondary btn-small" onclick="editTemplate('${t.id}')">Editar</button><button class="btn btn-secondary btn-small" onclick="previewTemplate('${t.id}')">Vista previa</button><button class="btn btn-secondary btn-small" onclick="duplicateTemplate('${t.id}')">Duplicar</button>${t.status==='draft'?`<button class="btn btn-danger btn-small" onclick="deleteTemplate('${t.id}')">Eliminar</button>`:''}</div>
      </article>`;
    }
    function filterTemplateCards(){
      const search=$('templateSearch').value.toLowerCase();const filter=$('templateFilter').value;
      document.querySelectorAll('.template-card').forEach(card=>card.classList.toggle('hidden',!card.dataset.name.includes(search)||(filter!=='all'&&card.dataset.status!==filter)));
    }
    function newTemplate(){currentTemplateId=null;adminView='template-editor';renderAdmin()}
    function editTemplate(id){currentTemplateId=id;adminView='template-editor';renderAdmin()}
    function duplicateTemplate(id){
      const source=state.templates.find(t=>t.id===id);if(!source)return;
      const copy=clone(source);copy.id=uid('tpl');copy.name=`${copy.name} - Copia`;copy.status='draft';copy.version=1;copy.createdAt=new Date().toISOString();copy.updatedAt=copy.createdAt;
      copy.sections.forEach(s=>{s.id=uid('sec');s.questions.forEach(q=>q.id=uid('q'))});state.templates.unshift(copy);saveState();renderTemplates();showToast('Plantilla duplicada');
    }
    function deleteTemplate(id){
      if(state.cycles.some(c=>c.templateId===id)){alert('No puedes eliminar una plantilla utilizada por un ciclo. Archívala en una versión futura.');return}
      if(!confirm('¿Eliminar esta plantilla en borrador?'))return;state.templates=state.templates.filter(t=>t.id!==id);saveState();renderTemplates();
    }
    function previewTemplate(id){
      const t=state.templates.find(x=>x.id===id);if(!t)return;
      openModal(`<div class="modal-head"><div><h2>${escapeHtml(t.name)}</h2><p class="muted">Vista previa de la versión ${t.version}</p></div><button class="btn btn-ghost btn-small" onclick="closeModal()">✕</button></div>${t.sections.map((s,i)=>`<div class="review-section"><h2>${i+1}. ${escapeHtml(s.title)}</h2><p class="muted">Peso: ${s.weight}%</p>${s.questions.map((q,j)=>`<div class="response-question"><div class="response-question-title"><span class="question-number">${j+1}</span><strong>${escapeHtml(q.text)} ${q.required?'<span class="required-mark">*</span>':''}</strong></div><span class="badge badge-closed">${typeLabel(q.type)}</span></div>`).join('')}</div>`).join('')}<div class="modal-actions"><button class="btn btn-secondary" onclick="closeModal()">Cerrar</button></div>`);
    }

    function renderTemplateEditor(){
      const existing=state.templates.find(t=>t.id===currentTemplateId);
      const data=existing?clone(existing):{id:null,name:'',description:'',status:'draft',version:1,sections:[]};
      $('adminContent').innerHTML=`
        <div class="page-head"><div><button class="btn btn-ghost" onclick="navigateAdmin('templates')">← Volver</button><h1>${existing?'Editar plantilla':'Crear plantilla'}</h1><p>Las plantillas publicadas pueden usarse para abrir ciclos de evaluación.</p></div></div>
        <div class="editor-layout">
          <div>
            <section class="panel">
              <div class="panel-head"><div><h2>Información general</h2><p>Identifica el propósito de esta plantilla.</p></div></div>
              <div class="field" style="margin-bottom:14px"><label>Nombre</label><input id="templateName" value="${escAttr(data.name)}" placeholder="Ej. Autoevaluación semestral"></div>
              <div class="field"><label>Descripción e instrucciones</label><textarea id="templateDescription" placeholder="Explica qué debe considerar el empleado.">${escapeHtml(data.description)}</textarea></div>
            </section>
            <section class="panel">
              <div class="panel-head"><div><h2>Secciones y preguntas</h2><p>Usa escalas ancladas y preguntas abiertas para recopilar evidencias.</p></div><button class="btn btn-primary btn-small" onclick="addTemplateSection()">+ Agregar sección</button></div>
              <div id="templateSections"></div>
            </section>
          </div>
          <aside class="sticky-panel">
            <section class="panel">
              <h2>Resumen</h2><div class="summary-list"><div class="summary-row"><span>Secciones</span><strong id="templateSummarySections">0</strong></div><div class="summary-row"><span>Preguntas</span><strong id="templateSummaryQuestions">0</strong></div><div class="summary-row"><span>Peso total</span><strong id="templateSummaryWeight">0%</strong></div><div class="summary-row"><span>Versión actual</span><strong>${data.version}</strong></div></div>
              <div class="stack" style="margin-top:14px"><button class="btn btn-secondary btn-block" onclick="saveTemplate('draft')">Guardar borrador</button><button class="btn btn-primary btn-block" onclick="saveTemplate('published')">${existing&&existing.status==='published'?'Guardar nueva versión':'Publicar plantilla'}</button></div>
              <div id="weightMessage" class="weight-alert weight-bad">Los pesos deben sumar 100% para publicar.</div>
            </section>
          </aside>
        </div>`;
      data.sections.forEach(addTemplateSection);
      updateTemplateSummary();
    }
    function addTemplateSection(sectionData){
      const section=sectionData||{id:uid('sec'),title:'',description:'',weight:0,questions:[]};
      const el=document.createElement('article');el.className='section-builder';el.dataset.sectionId=section.id;
      el.innerHTML=`<div class="section-builder-head"><div><h3>Sección</h3><span class="muted small">Agrupa criterios relacionados.</span></div><button class="btn btn-danger btn-small" onclick="this.closest('.section-builder').remove();updateTemplateSummary()">Eliminar</button></div>
        <div class="section-title-grid"><div class="field"><label>Título</label><input class="section-title" value="${escAttr(section.title)}" placeholder="Ej. Resultados y objetivos" oninput="updateTemplateSummary()"></div><div class="field"><label>Peso (%)</label><input class="section-weight" type="number" min="0" max="100" value="${section.weight}" oninput="updateTemplateSummary()"></div></div>
        <div class="field"><label>Descripción</label><input class="section-description" value="${escAttr(section.description||'')}" placeholder="Qué debe considerar el empleado"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-secondary btn-small" onclick="addTemplateQuestion(this.closest('.section-builder'),'rating')">+ Escala</button><button class="btn btn-secondary btn-small" onclick="addTemplateQuestion(this.closest('.section-builder'),'open')">+ Pregunta abierta</button></div><div class="question-list"></div>`;
      $('templateSections').appendChild(el);section.questions.forEach(q=>addTemplateQuestion(el,q.type,q));updateTemplateSummary();
    }
    function addTemplateQuestion(sectionEl,type,data){
      const q=data||{id:uid('q'),type,text:'',required:true,commentRequired:false,scale:5,naAllowed:false};
      const el=document.createElement('div');el.className='question-builder';el.dataset.questionId=q.id;el.dataset.questionType=type;
      el.innerHTML=`<div class="question-head"><div><strong>${typeLabel(type)}</strong><span>${type==='rating'?'Respuesta cuantitativa con evidencia opcional.':'Respuesta cualitativa del empleado.'}</span></div><button class="btn btn-danger btn-small" onclick="this.closest('.question-builder').remove();updateTemplateSummary()">Eliminar</button></div>
        <div class="field"><label>Enunciado</label><textarea class="question-text" placeholder="Escribe la pregunta o criterio">${escapeHtml(q.text||'')}</textarea></div>
        ${type==='rating'?`<div class="question-options"><div class="field"><label>Escala</label><select class="question-scale"><option value="5" ${Number(q.scale)===5?'selected':''}>1 a 5</option><option value="10" ${Number(q.scale)===10?'selected':''}>1 a 10</option></select></div><div class="field"><label>Etiqueta mínima</label><input class="question-min-label" value="${escAttr(q.minLabel||'Muy por debajo')}" /></div><div class="field"><label>Etiqueta máxima</label><input class="question-max-label" value="${escAttr(q.maxLabel||'Supera ampliamente')}" /></div></div>`:''}
        <div class="question-flags"><label><input class="question-required" type="checkbox" ${q.required?'checked':''}> Obligatoria</label>${type==='rating'?`<label><input class="question-comment-required" type="checkbox" ${q.commentRequired?'checked':''}> Comentario obligatorio</label><label><input class="question-na" type="checkbox" ${q.naAllowed?'checked':''}> Permitir “No aplica”</label>`:''}</div>`;
      sectionEl.querySelector('.question-list').appendChild(el);updateTemplateSummary();
    }
    function updateTemplateSummary(){
      const sections=[...document.querySelectorAll('.section-builder')];const questions=document.querySelectorAll('.question-builder').length;const weight=sections.reduce((sum,s)=>sum+Number(s.querySelector('.section-weight').value||0),0);
      if($('templateSummarySections'))$('templateSummarySections').textContent=sections.length;
      if($('templateSummaryQuestions'))$('templateSummaryQuestions').textContent=questions;
      if($('templateSummaryWeight'))$('templateSummaryWeight').textContent=`${weight}%`;
      if($('weightMessage')){$('weightMessage').className=`weight-alert ${weight===100?'weight-good':'weight-bad'}`;$('weightMessage').textContent=weight===100?'Los pesos suman 100%. La plantilla puede publicarse.':`Los pesos suman ${weight}%. Deben sumar 100% para publicar.`}
    }
    function collectTemplate(){
      return {
        id:currentTemplateId||uid('tpl'),name:$('templateName').value.trim(),description:$('templateDescription').value.trim(),
        sections:[...document.querySelectorAll('.section-builder')].map(s=>({
          id:s.dataset.sectionId,title:s.querySelector('.section-title').value.trim(),description:s.querySelector('.section-description').value.trim(),weight:Number(s.querySelector('.section-weight').value||0),
          questions:[...s.querySelectorAll('.question-builder')].map(q=>({
            id:q.dataset.questionId,type:q.dataset.questionType,text:q.querySelector('.question-text').value.trim(),required:q.querySelector('.question-required').checked,
            ...(q.dataset.questionType==='rating'?{scale:Number(q.querySelector('.question-scale').value),minLabel:q.querySelector('.question-min-label').value.trim(),maxLabel:q.querySelector('.question-max-label').value.trim(),commentRequired:q.querySelector('.question-comment-required').checked,naAllowed:q.querySelector('.question-na').checked}:{})
          }))
        }))
      };
    }
    function validateTemplate(t,publishing){
      if(!t.name)return 'La plantilla necesita un nombre.';
      if(!publishing)return null;
      if(!t.sections.length)return 'Agrega al menos una sección.';
      if(t.sections.some(s=>!s.title))return 'Todas las secciones necesitan un título.';
      if(t.sections.some(s=>!s.questions.length))return 'Cada sección necesita al menos una pregunta.';
      if(t.sections.some(s=>s.questions.some(q=>!q.text)))return 'Todas las preguntas necesitan un enunciado.';
      if(t.sections.reduce((sum,s)=>sum+s.weight,0)!==100)return 'Los pesos de las secciones deben sumar exactamente 100%.';
      return null;
    }
    function saveTemplate(status){
      const data=collectTemplate();const error=validateTemplate(data,status==='published');if(error){alert(error);return}
      const old=state.templates.find(t=>t.id===data.id);const now=new Date().toISOString();
      const saved={...data,status,version:old?(status==='published'?old.version+1:old.version):1,createdAt:old?.createdAt||now,updatedAt:now};
      const index=state.templates.findIndex(t=>t.id===saved.id);if(index>=0)state.templates[index]=saved;else state.templates.unshift(saved);
      saveState();adminView='templates';currentTemplateId=null;renderAdmin();showToast(status==='published'?'Plantilla publicada':'Borrador guardado');
    }

    function renderCycles(){
      $('adminContent').innerHTML=`<div class="page-head"><div><h1>Ciclos de evaluación</h1><p>Define el periodo, congela una plantilla y asigna empleados.</p></div><button class="btn btn-primary" onclick="newCycle()">+ Crear ciclo</button></div>
        <div class="card-grid">${state.cycles.length?state.cycles.map(cycleCard).join(''):'<div class="empty-state" style="grid-column:1/-1"><strong>No hay ciclos</strong>Crea un ciclo para asignar una plantilla a empleados.</div>'}</div>`;
    }
    function cycleCard(c){
      const assignments=state.assignments.filter(a=>a.cycleId===c.id);const submitted=assignments.filter(a=>a.status==='submitted').length;
      return `<article class="item-card"><div class="item-top"><div><h3>${escapeHtml(c.name)}</h3><p>${formatDate(c.periodStart)} – ${formatDate(c.periodEnd)}</p></div>${statusBadge(c.status,'cycle')}</div>
        <div class="meta-grid"><div class="meta-item"><strong>Plantilla</strong>${escapeHtml(c.templateSnapshot?.name||state.templates.find(t=>t.id===c.templateId)?.name||'—')}</div><div class="meta-item"><strong>Fecha límite</strong>${formatDate(c.dueDate)}</div><div class="meta-item"><strong>Asignaciones</strong>${assignments.length}</div><div class="meta-item"><strong>Enviadas</strong>${submitted}</div></div>
        <div class="card-actions">${c.status==='draft'?`<button class="btn btn-secondary btn-small" onclick="editCycle('${c.id}')">Editar</button><button class="btn btn-success btn-small" onclick="activateCycle('${c.id}')">Activar</button><button class="btn btn-danger btn-small" onclick="deleteCycle('${c.id}')">Eliminar</button>`:`<button class="btn btn-secondary btn-small" onclick="viewCycle('${c.id}')">Ver detalle</button>${c.status==='active'?`<button class="btn btn-warning btn-small" onclick="closeCycle('${c.id}')">Cerrar ciclo</button>`:''}`}</div></article>`;
    }
    function newCycle(){currentCycleId=null;adminView='cycle-editor';renderAdmin()}
    function editCycle(id){currentCycleId=id;adminView='cycle-editor';renderAdmin()}
    function deleteCycle(id){if(!confirm('¿Eliminar este ciclo en borrador?'))return;state.cycles=state.cycles.filter(c=>c.id!==id);saveState();renderCycles()}
    function renderCycleEditor(){
      const existing=state.cycles.find(c=>c.id===currentCycleId);if(existing&&existing.status!=='draft'){viewCycle(existing.id);return}
      const data=existing||{name:'',templateId:'',periodStart:'',periodEnd:'',opensAt:'',dueDate:'',employeeIds:[]};
      const published=state.templates.filter(t=>t.status==='published');
      $('adminContent').innerHTML=`<div class="page-head"><div><button class="btn btn-ghost" onclick="navigateAdmin('cycles')">← Volver</button><h1>${existing?'Editar ciclo':'Crear ciclo'}</h1><p>El ciclo se puede editar mientras permanezca en borrador.</p></div></div>
        <section class="panel"><div class="panel-head"><div><h2>Configuración del ciclo</h2><p>Al activarlo se guardará una copia inmutable de la plantilla.</p></div></div>
          ${published.length?'':`<div class="weight-alert weight-bad" style="margin-bottom:14px">Necesitas publicar una plantilla antes de crear un ciclo.</div>`}
          <div class="field" style="margin-bottom:14px"><label>Nombre del ciclo</label><input id="cycleName" value="${escAttr(data.name)}" placeholder="Ej. Evaluación primer semestre 2026"></div>
          <div class="field" style="margin-bottom:14px"><label>Plantilla publicada</label><select id="cycleTemplate"><option value="">Selecciona una plantilla</option>${published.map(t=>`<option value="${t.id}" ${data.templateId===t.id?'selected':''}>${escapeHtml(t.name)} · v${t.version}</option>`).join('')}</select></div>
          <div class="form-grid-2"><div class="field"><label>Inicio del periodo evaluado</label><input id="cyclePeriodStart" type="date" value="${data.periodStart}"></div><div class="field"><label>Fin del periodo evaluado</label><input id="cyclePeriodEnd" type="date" value="${data.periodEnd}"></div><div class="field"><label>Disponible desde</label><input id="cycleOpensAt" type="date" value="${data.opensAt}"></div><div class="field"><label>Fecha límite</label><input id="cycleDueDate" type="date" value="${data.dueDate}"></div></div>
        </section>
        <section class="panel"><div class="panel-head"><div><h2>Empleados asignados</h2><p>Cada selección generará una autoevaluación independiente al activar el ciclo.</p></div></div><div class="employee-check-grid">${state.employees.filter(e=>e.active).map(e=>`<label class="employee-check"><input class="cycle-employee" type="checkbox" value="${e.id}" ${data.employeeIds.includes(e.id)?'checked':''}><span class="avatar">${initials(e.name)}</span><span><strong>${escapeHtml(e.name)}</strong><span>${escapeHtml(e.jobTitle)} · ${escapeHtml(e.department)}</span></span></label>`).join('')}</div></section>
        <div class="page-actions" style="justify-content:flex-end"><button class="btn btn-secondary" onclick="navigateAdmin('cycles')">Cancelar</button><button class="btn btn-primary" onclick="saveCycleDraft()" ${published.length?'':'disabled'}>Guardar borrador</button></div>`;
    }
    function collectCycle(){return {id:currentCycleId||uid('cycle'),name:$('cycleName').value.trim(),templateId:$('cycleTemplate').value,periodStart:$('cyclePeriodStart').value,periodEnd:$('cyclePeriodEnd').value,opensAt:$('cycleOpensAt').value,dueDate:$('cycleDueDate').value,employeeIds:[...document.querySelectorAll('.cycle-employee:checked')].map(x=>x.value)}}
    function validateCycle(c){
      if(!c.name)return 'El ciclo necesita un nombre.';if(!c.templateId)return 'Selecciona una plantilla publicada.';if(!c.periodStart||!c.periodEnd||!c.opensAt||!c.dueDate)return 'Completa todas las fechas.';if(c.periodStart>c.periodEnd)return 'El inicio del periodo no puede ser posterior al final.';if(c.opensAt>c.dueDate)return 'La fecha de apertura no puede ser posterior a la fecha límite.';if(!c.employeeIds.length)return 'Selecciona al menos un empleado.';return null;
    }
    function saveCycleDraft(){
      const data=collectCycle();const error=validateCycle(data);if(error){alert(error);return}const old=state.cycles.find(c=>c.id===data.id);const saved={...old,...data,status:'draft',createdAt:old?.createdAt||new Date().toISOString()};const index=state.cycles.findIndex(c=>c.id===saved.id);if(index>=0)state.cycles[index]=saved;else state.cycles.unshift(saved);saveState();navigateAdmin('cycles');showToast('Ciclo guardado como borrador');
    }
    function activateCycle(id){
      const cycle=state.cycles.find(c=>c.id===id);if(!cycle)return;const template=state.templates.find(t=>t.id===cycle.templateId);if(!template||template.status!=='published'){alert('La plantilla seleccionada ya no está publicada.');return}
      if(!confirm(`Al activar el ciclo se crearán ${cycle.employeeIds.length} autoevaluaciones y la plantilla quedará congelada. ¿Continuar?`))return;
      cycle.status='active';cycle.templateVersion=template.version;cycle.templateSnapshot=clone(template);cycle.activatedAt=new Date().toISOString();
      cycle.employeeIds.forEach(employeeId=>{if(!state.assignments.some(a=>a.cycleId===id&&a.employeeId===employeeId))state.assignments.push({id:uid('asg'),cycleId:id,employeeId,status:'not_started',startedAt:null,lastSavedAt:null,submittedAt:null,answers:{}})});
      saveState();renderCycles();showToast('Ciclo activado y asignaciones creadas');
    }
    function closeCycle(id){
      const c=state.cycles.find(x=>x.id===id);if(!c)return;if(!confirm('Cerrar el ciclo impedirá nuevas respuestas hasta que se reabra manualmente.'))return;c.status='closed';saveState();renderCycles();showToast('Ciclo cerrado');
    }
    function viewCycle(id){
      const c=state.cycles.find(x=>x.id===id);if(!c)return;const asgs=state.assignments.filter(a=>a.cycleId===id);
      openModal(`<div class="modal-head"><div><h2>${escapeHtml(c.name)}</h2><p class="muted">${formatDate(c.periodStart)} – ${formatDate(c.periodEnd)}</p></div><button class="btn btn-ghost btn-small" onclick="closeModal()">✕</button></div><div class="summary-list"><div class="summary-row"><span>Estado</span><strong>${cycleStatusLabel(c.status)}</strong></div><div class="summary-row"><span>Plantilla congelada</span><strong>${escapeHtml(c.templateSnapshot?.name||'—')} · v${c.templateVersion||'—'}</strong></div><div class="summary-row"><span>Fecha límite</span><strong>${formatDate(c.dueDate)}</strong></div><div class="summary-row"><span>Asignaciones</span><strong>${asgs.length}</strong></div></div><div class="modal-actions"><button class="btn btn-secondary" onclick="closeModal();navigateAdmin('tracking')">Ver seguimiento</button><button class="btn btn-primary" onclick="closeModal()">Cerrar</button></div>`);
    }

    function renderEmployees(){
      $('adminContent').innerHTML=`<div class="page-head"><div><h1>Empleados</h1><p>Personas que pueden recibir una autoevaluación.</p></div><button class="btn btn-primary" onclick="openEmployeeForm()">+ Agregar empleado</button></div>
        <div class="table-wrap"><table><thead><tr><th>Empleado</th><th>Cargo</th><th>Departamento</th><th>Estado</th><th>Asignaciones</th><th>Acciones</th></tr></thead><tbody>${state.employees.map(e=>`<tr><td><div class="person-cell"><span class="avatar">${initials(e.name)}</span><span><strong>${escapeHtml(e.name)}</strong><span>${escapeHtml(e.email)}</span></span></div></td><td>${escapeHtml(e.jobTitle)}</td><td>${escapeHtml(e.department)}</td><td>${e.active?'<span class="badge badge-active">Activo</span>':'<span class="badge badge-closed">Inactivo</span>'}</td><td>${state.assignments.filter(a=>a.employeeId===e.id).length}</td><td><button class="btn btn-secondary btn-small" onclick="openEmployeeForm('${e.id}')">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
    }
    function openEmployeeForm(id){
      const e=state.employees.find(x=>x.id===id)||{id:null,name:'',email:'',jobTitle:'',department:'',active:true};
      openModal(`<div class="modal-head"><div><h2>${id?'Editar empleado':'Agregar empleado'}</h2><p class="muted">Los empleados activos pueden ser asignados a nuevos ciclos.</p></div><button class="btn btn-ghost btn-small" onclick="closeModal()">✕</button></div><div class="stack"><div class="field"><label>Nombre</label><input id="employeeName" value="${escAttr(e.name)}"></div><div class="field"><label>Correo</label><input id="employeeEmail" type="email" value="${escAttr(e.email)}"></div><div class="form-grid-2"><div class="field"><label>Cargo</label><input id="employeeJob" value="${escAttr(e.jobTitle)}"></div><div class="field"><label>Departamento</label><input id="employeeDepartment" value="${escAttr(e.department)}"></div></div><label class="checkbox-line"><input id="employeeActive" type="checkbox" ${e.active?'checked':''}><span><strong>Empleado activo</strong><br><span class="muted small">Puede recibir nuevas asignaciones.</span></span></label></div><div class="modal-actions"><button class="btn btn-secondary" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="saveEmployee('${e.id||''}')">Guardar</button></div>`);
    }
    function saveEmployee(id){
      const data={id:id||uid('emp'),name:$('employeeName').value.trim(),email:$('employeeEmail').value.trim(),jobTitle:$('employeeJob').value.trim(),department:$('employeeDepartment').value.trim(),active:$('employeeActive').checked};if(!data.name||!data.email){alert('Nombre y correo son obligatorios.');return}if(state.employees.some(e=>e.email.toLowerCase()===data.email.toLowerCase()&&e.id!==data.id)){alert('Ya existe un empleado con ese correo.');return}const i=state.employees.findIndex(e=>e.id===data.id);if(i>=0)state.employees[i]=data;else state.employees.push(data);saveState();closeModal();renderEmployees();showToast('Empleado guardado');
    }

    function assignmentProgress(a){
      const cycle=state.cycles.find(c=>c.id===a.cycleId);const questions=cycle?.templateSnapshot?.sections.flatMap(s=>s.questions)||[];const required=questions.filter(q=>q.required);if(!required.length)return 0;
      const complete=required.filter(q=>isQuestionAnswered(q,a.answers[q.id])).length;return Math.round(complete/required.length*100);
    }
    function isQuestionAnswered(q,answer){
      if(!answer)return false;if(q.type==='open')return Boolean((answer.text||'').trim());if(q.type==='rating'){if(answer.na)return true;if(!answer.rating)return false;if(q.commentRequired&&!String(answer.comment||'').trim())return false;return true}return false;
    }
    function effectiveAssignmentStatus(a){
      const cycle=state.cycles.find(c=>c.id===a.cycleId);if(a.status==='submitted')return 'submitted';if(cycle&&cycle.status==='active'&&cycle.dueDate<new Date().toISOString().slice(0,10)&&a.status==='not_started')return 'overdue';return a.status;
    }
    function trackingTable(assignments){
      return `<div class="table-wrap"><table><thead><tr><th>Empleado</th><th>Ciclo</th><th>Estado</th><th>Progreso</th><th>Último guardado</th><th>Fecha límite</th><th>Acciones</th></tr></thead><tbody>${assignments.map(a=>{
        const e=state.employees.find(x=>x.id===a.employeeId);const c=state.cycles.find(x=>x.id===a.cycleId);const status=effectiveAssignmentStatus(a);return `<tr><td><div class="person-cell"><span class="avatar">${initials(e?.name)}</span><span><strong>${escapeHtml(e?.name||'Empleado')}</strong><span>${escapeHtml(e?.email||'')}</span></span></div></td><td>${escapeHtml(c?.name||'—')}</td><td>${statusBadge(status)}</td><td>${assignmentProgress(a)}%</td><td>${formatDateTime(a.lastSavedAt)}</td><td>${formatDate(c?.dueDate)}</td><td><div class="card-actions"><button class="btn btn-secondary btn-small" onclick="adminViewAssignment('${a.id}')">Ver</button>${a.status==='submitted'?`<button class="btn btn-warning btn-small" onclick="reopenAssignment('${a.id}')">Reabrir</button>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`;
    }
    function renderTracking(){
      $('adminContent').innerHTML=`<div class="page-head"><div><h1>Seguimiento</h1><p>Monitorea el avance de cada autoevaluación asignada.</p></div></div>
        <div class="toolbar"><input id="trackingSearch" class="input" placeholder="Buscar empleado o ciclo..." oninput="filterTrackingRows()"><select id="trackingFilter" class="input" onchange="filterTrackingRows()"><option value="all">Todos los estados</option><option value="not_started">No iniciadas</option><option value="in_progress">En progreso</option><option value="submitted">Enviadas</option></select></div>
        <div id="trackingTable">${state.assignments.length?trackingTable(state.assignments):'<div class="empty-state"><strong>No hay asignaciones</strong>Activa un ciclo para comenzar.</div>'}</div>`;
      [...document.querySelectorAll('#trackingTable tbody tr')].forEach((row,i)=>{const a=state.assignments[i];const e=state.employees.find(x=>x.id===a.employeeId);const c=state.cycles.find(x=>x.id===a.cycleId);row.dataset.search=`${e?.name||''} ${e?.email||''} ${c?.name||''}`.toLowerCase();row.dataset.status=a.status});
    }
    function filterTrackingRows(){const search=$('trackingSearch').value.toLowerCase();const filter=$('trackingFilter').value;document.querySelectorAll('#trackingTable tbody tr').forEach(r=>r.classList.toggle('hidden',!r.dataset.search.includes(search)||(filter!=='all'&&r.dataset.status!==filter)))}
    function adminViewAssignment(id){
      const a=state.assignments.find(x=>x.id===id);if(!a)return;const e=state.employees.find(x=>x.id===a.employeeId);const c=state.cycles.find(x=>x.id===a.cycleId);const sections=c.templateSnapshot.sections;
      openModal(`<div class="modal-head"><div><h2>${escapeHtml(e.name)}</h2><p class="muted">${escapeHtml(c.name)} · ${assignmentStatusLabel(a.status)}</p></div><button class="btn btn-ghost btn-small" onclick="closeModal()">✕</button></div>${sections.map(s=>`<div class="review-section"><h2>${escapeHtml(s.title)}</h2>${s.questions.map(q=>{const ans=a.answers[q.id]||{};return `<div class="response-question"><strong>${escapeHtml(q.text)}</strong><div class="muted small" style="margin-top:7px">${q.type==='rating'?(ans.na?'No aplica':ans.rating?`Calificación: ${ans.rating}/${q.scale}`:'Sin respuesta'):(ans.text?escapeHtml(ans.text):'Sin respuesta')}</div>${q.type==='rating'&&ans.comment?`<div class="small" style="margin-top:5px">${escapeHtml(ans.comment)}</div>`:''}</div>`}).join('')}</div>`).join('')}<div class="modal-actions"><button class="btn btn-secondary" onclick="closeModal()">Cerrar</button>${a.status==='submitted'?`<button class="btn btn-warning" onclick="closeModal();reopenAssignment('${a.id}')">Reabrir</button>`:''}</div>`);
    }
    function reopenAssignment(id){const a=state.assignments.find(x=>x.id===id);if(!a)return;if(!confirm('La persona podrá volver a editar y enviar su autoevaluación.'))return;a.status='reopened';a.submittedAt=null;a.lastSavedAt=new Date().toISOString();saveState();renderTracking();showToast('Autoevaluación reabierta')}

    function renderEmployeeHome(){
      currentAssignmentId=null;const employee=state.employees.find(e=>e.id===session.userId);const assignments=state.assignments.filter(a=>a.employeeId===session.userId).sort((a,b)=>new Date(state.cycles.find(c=>c.id===b.cycleId)?.dueDate||0)-new Date(state.cycles.find(c=>c.id===a.cycleId)?.dueDate||0));
      const pending=assignments.filter(a=>a.status!=='submitted');const completed=assignments.filter(a=>a.status==='submitted');
      $('employeeContent').innerHTML=`<section class="welcome-card"><h1>Hola, ${escapeHtml(employee.name.split(' ')[0])}</h1><p>Completa tus autoevaluaciones con ejemplos concretos. Tu calificación personal no representa automáticamente la puntuación final de desempeño.</p></section>
        <div class="page-head"><div><h1>Mis autoevaluaciones</h1><p>Revisa tus asignaciones, guarda avances y envía antes de la fecha límite.</p></div></div>
        <section class="panel"><div class="panel-head"><div><h2>Pendientes</h2><p>${pending.length} autoevaluación${pending.length===1?'':'es'} por completar.</p></div></div><div class="assignment-list">${pending.length?pending.map(employeeAssignmentCard).join(''):'<div class="empty-state"><strong>Todo al día</strong>No tienes autoevaluaciones pendientes.</div>'}</div></section>
        <section class="panel"><div class="panel-head"><div><h2>Completadas</h2><p>Historial de respuestas enviadas.</p></div></div><div class="assignment-list">${completed.length?completed.map(employeeAssignmentCard).join(''):'<div class="empty-state"><strong>Sin historial</strong>Todavía no has enviado una autoevaluación.</div>'}</div></section>`;
    }
    function employeeAssignmentCard(a){
      const c=state.cycles.find(x=>x.id===a.cycleId);const progress=assignmentProgress(a);const status=effectiveAssignmentStatus(a);const locked=a.status==='submitted';
      return `<article class="assignment-card"><div><div style="display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-bottom:7px"><h3>${escapeHtml(c.name)}</h3>${statusBadge(status)}</div><p>Periodo evaluado: ${formatDate(c.periodStart)} – ${formatDate(c.periodEnd)}</p><div class="assignment-meta"><span>Fecha límite: <strong>${formatDate(c.dueDate)}</strong></span><span>Plantilla: ${escapeHtml(c.templateSnapshot.name)}</span></div><div class="progress-track"><div class="progress-bar" style="width:${progress}%"></div></div><div class="muted small" style="margin-top:6px">${progress}% completado</div></div><button class="btn ${locked?'btn-secondary':'btn-primary'}" onclick="openEmployeeAssignment('${a.id}')">${locked?'Ver respuestas':a.status==='not_started'?'Comenzar':'Continuar'}</button></article>`;
    }
    function openEmployeeAssignment(id){currentAssignmentId=id;renderEmployeeAssignment()}
    function renderEmployeeAssignment(){
      const a=state.assignments.find(x=>x.id===currentAssignmentId);if(!a||a.employeeId!==session.userId){renderEmployeeHome();return}const c=state.cycles.find(x=>x.id===a.cycleId);const locked=a.status==='submitted'||c.status==='closed';const progress=assignmentProgress(a);
      $('employeeContent').innerHTML=`<button class="btn btn-ghost" onclick="renderEmployeeHome()">← Volver a mis autoevaluaciones</button>
        <section class="review-header"><div class="review-header-top"><div><h1>${escapeHtml(c.name)}</h1><p>${escapeHtml(c.templateSnapshot.description||'')}<br>Periodo: ${formatDate(c.periodStart)} – ${formatDate(c.periodEnd)} · Fecha límite: ${formatDate(c.dueDate)}</p></div>${statusBadge(a.status)}</div><div class="progress-track"><div class="progress-bar" style="width:${progress}%"></div></div><div class="muted small" style="margin-top:6px">${progress}% de preguntas obligatorias completadas</div><div id="autosaveStatus" class="autosave-status">${a.lastSavedAt?`Último guardado: ${formatDateTime(a.lastSavedAt)}`:'Tus respuestas se guardarán automáticamente.'}</div></section>
        ${locked?`<div class="locked-banner">Esta autoevaluación está bloqueada. ${a.status==='submitted'?`Fue enviada el ${formatDateTime(a.submittedAt)}.`:'El ciclo está cerrado.'}</div>`:''}
        <div id="responseSections">${c.templateSnapshot.sections.map((s,i)=>responseSectionHtml(s,i,a,locked)).join('')}</div>
        <div class="response-actions"><span class="muted small">${locked?'Modo de solo lectura':'Puedes guardar y continuar más tarde.'}</span><div class="response-actions-right"><button class="btn btn-secondary" onclick="renderEmployeeHome()">Guardar y salir</button><button class="btn btn-primary" onclick="submitSelfEvaluation()" ${locked?'disabled':''}>Revisar y enviar</button></div></div>`;
      if(!locked){document.querySelectorAll('[data-answer]').forEach(el=>{el.addEventListener('input',scheduleAutosave);el.addEventListener('change',scheduleAutosave)})}
    }
    function responseSectionHtml(section,index,a,locked){
      return `<section class="review-section"><h2>${index+1}. ${escapeHtml(section.title)}</h2><p class="muted">${escapeHtml(section.description||'')} · Peso ${section.weight}%</p>${section.questions.map((q,i)=>responseQuestionHtml(q,i,a.answers[q.id]||{},locked)).join('')}</section>`;
    }
    function responseQuestionHtml(q,index,answer,locked){
      if(q.type==='open')return `<div class="response-question" data-question-id="${q.id}" data-type="open"><div class="response-question-title"><span class="question-number">${index+1}</span><strong>${escapeHtml(q.text)} ${q.required?'<span class="required-mark">*</span>':''}</strong></div><textarea class="input answer-text" data-answer ${locked?'disabled':''} placeholder="Escribe una respuesta concreta y basada en evidencias.">${escapeHtml(answer.text||'')}</textarea></div>`;
      const disabled=locked?'disabled':'';return `<div class="response-question" data-question-id="${q.id}" data-type="rating"><div class="response-question-title"><span class="question-number">${index+1}</span><strong>${escapeHtml(q.text)} ${q.required?'<span class="required-mark">*</span>':''}</strong></div><div class="rating-labels"><span>${escapeHtml(q.minLabel||'Muy por debajo')}</span><span>${escapeHtml(q.maxLabel||'Supera ampliamente')}</span></div><div class="rating-row">${Array.from({length:q.scale},(_,i)=>i+1).map(n=>`<label class="rating-option"><input data-answer type="radio" name="rating-${q.id}" value="${n}" ${Number(answer.rating)===n?'checked':''} ${disabled}><span>${n}</span></label>`).join('')}</div>${q.naAllowed?`<label class="na-option"><input data-answer class="answer-na" type="checkbox" ${answer.na?'checked':''} ${disabled}> No aplica</label>`:''}<div class="field"><label>${q.commentRequired?'Justificación obligatoria':'Comentario o evidencia'}</label><textarea class="answer-comment" data-answer ${disabled} placeholder="Incluye un ejemplo que justifique tu valoración.">${escapeHtml(answer.comment||'')}</textarea></div></div>`;
    }
    function collectAnswersFromForm(){
      const answers={};document.querySelectorAll('.response-question').forEach(el=>{const id=el.dataset.questionId;if(el.dataset.type==='open')answers[id]={text:el.querySelector('.answer-text').value.trim()};else{const selected=el.querySelector(`input[name="rating-${id}"]:checked`);answers[id]={rating:selected?Number(selected.value):null,comment:el.querySelector('.answer-comment').value.trim(),na:el.querySelector('.answer-na')?.checked||false}}});return answers;
    }
    function scheduleAutosave(){
      clearTimeout(autosaveTimer);if($('autosaveStatus'))$('autosaveStatus').textContent='Guardando cambios…';autosaveTimer=setTimeout(saveEmployeeAnswers,550);
    }
    function saveEmployeeAnswers(){
      const a=state.assignments.find(x=>x.id===currentAssignmentId);if(!a||a.status==='submitted')return;a.answers=collectAnswersFromForm();if(a.status==='not_started'){a.status='in_progress';a.startedAt=new Date().toISOString()}if(a.status==='reopened')a.status='reopened';a.lastSavedAt=new Date().toISOString();saveState();if($('autosaveStatus'))$('autosaveStatus').textContent=`Guardado automáticamente: ${formatDateTime(a.lastSavedAt)}`;const bar=document.querySelector('.review-header .progress-bar');if(bar)bar.style.width=`${assignmentProgress(a)}%`;
    }
    function submitSelfEvaluation(){
      saveEmployeeAnswers();const a=state.assignments.find(x=>x.id===currentAssignmentId);const c=state.cycles.find(x=>x.id===a.cycleId);const questions=c.templateSnapshot.sections.flatMap(s=>s.questions);const missing=questions.filter(q=>q.required&&!isQuestionAnswered(q,a.answers[q.id]));
      if(missing.length){alert(`Faltan ${missing.length} pregunta${missing.length===1?'':'s'} obligatoria${missing.length===1?'':'s'} por completar.`);return}
      openModal(`<div class="modal-head"><div><h2>Enviar autoevaluación</h2><p class="muted">Revisa esta decisión antes de continuar.</p></div><button class="btn btn-ghost btn-small" onclick="closeModal()">✕</button></div><div class="weight-alert weight-bad">Después del envío no podrás modificar tus respuestas, salvo que un administrador reabra la autoevaluación.</div><div class="summary-list" style="margin-top:14px"><div class="summary-row"><span>Evaluación</span><strong>${escapeHtml(c.name)}</strong></div><div class="summary-row"><span>Preguntas obligatorias</span><strong>Completadas</strong></div><div class="summary-row"><span>Progreso</span><strong>${assignmentProgress(a)}%</strong></div></div><div class="modal-actions"><button class="btn btn-secondary" onclick="closeModal()">Volver a revisar</button><button class="btn btn-primary" onclick="confirmSubmitSelfEvaluation()">Enviar definitivamente</button></div>`);
    }
    function confirmSubmitSelfEvaluation(){
      const a=state.assignments.find(x=>x.id===currentAssignmentId);a.status='submitted';a.submittedAt=new Date().toISOString();a.lastSavedAt=a.submittedAt;saveState();closeModal();renderEmployeeAssignment();showToast('Autoevaluación enviada');
    }

    $('loginForm').addEventListener('submit',e=>{e.preventDefault();performLogin()});
    window.loginAs=loginAs;window.logout=logout;window.navigateAdmin=navigateAdmin;window.resetDemo=resetDemo;window.newTemplate=newTemplate;window.editTemplate=editTemplate;window.duplicateTemplate=duplicateTemplate;window.deleteTemplate=deleteTemplate;window.previewTemplate=previewTemplate;window.addTemplateSection=addTemplateSection;window.addTemplateQuestion=addTemplateQuestion;window.updateTemplateSummary=updateTemplateSummary;window.saveTemplate=saveTemplate;window.newCycle=newCycle;window.editCycle=editCycle;window.saveCycleDraft=saveCycleDraft;window.activateCycle=activateCycle;window.deleteCycle=deleteCycle;window.closeCycle=closeCycle;window.viewCycle=viewCycle;window.openEmployeeForm=openEmployeeForm;window.saveEmployee=saveEmployee;window.filterTemplateCards=filterTemplateCards;window.filterTrackingRows=filterTrackingRows;window.adminViewAssignment=adminViewAssignment;window.reopenAssignment=reopenAssignment;window.openEmployeeAssignment=openEmployeeAssignment;window.renderEmployeeHome=renderEmployeeHome;window.submitSelfEvaluation=submitSelfEvaluation;window.confirmSubmitSelfEvaluation=confirmSubmitSelfEvaluation;window.openModal=openModal;window.closeModal=closeModal;window.backdropClose=backdropClose;

    loadState();
