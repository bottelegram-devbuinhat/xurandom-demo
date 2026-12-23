'use strict';
const a={u:null,m:'login',p:[],t:[],s:{},q:'',o:0};
const c=i=>document.getElementById(i);
const e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const f=n=>Number(n||0).toLocaleString('vi-VN');
async function b(u,o={}){
  const v=(document.cookie.match(/(?:^|;\s*)csrf=([^;]+)/)||[])[1]||'';
  const r=await fetch(u,{...o,headers:{'Content-Type':'application/json','x-csrf-token':v,...(o.headers||{})}});
  const j=await r.json().catch(()=>({ok:false,message:'Server demo không trả JSON.'}));
  if(!r.ok||j.ok===false)throw Object.assign(new Error(j.message||'Có lỗi xảy ra trong bản demo.'),{code:j.code,status:r.status});
  return j;
}
function d(m,k=''){
  const t=document.createElement('div');
  t.className='toast '+k;t.textContent=m;c('toast-region').appendChild(t);
  let h=setTimeout(()=>t.remove(),4000);
  t.addEventListener('mouseenter',()=>clearTimeout(h));
  t.addEventListener('mouseleave',()=>{h=setTimeout(()=>t.remove(),4000);});
}
function g(){
  const u=a.u;
  c('wallet-chip').hidden=!u;c('btn-logout').hidden=!u;c('btn-open-auth').hidden=!!u;
  c('account-summary').hidden=!!u;c('account-actions').hidden=!u;
  c('history-empty').hidden=!!u;c('history-grid').hidden=!u;
  c('admin').hidden=!(u&&['moderator','admin','superadmin'].includes(u.role));
  c('tai-khoan').hidden=!u;
  if(u){
    c('wallet-amount').textContent=f(u.xuBalance);
    c('account-name').textContent='Xin chào, '+u.username+(u.role==='admin'?' (admin demo)':'');
    c('account-balance').textContent=f(u.xuBalance);
    c('referral-code').textContent=u.referralCode||'—';
  }
}
function h(){
  const z=a.p.filter(p=>!a.q||p.name.toLowerCase().includes(a.q));
  const x2=a.p.length?Math.max(...a.p.map(p=>p.priceXu)):0;
  c('pack-grid').innerHTML=z.map((p,i)=>`
    <article class="card col-4 reveal is-visible d${Math.min(i,5)}${p.priceXu===x2&&x2>0?' pack-premium':''}">
      ${p.priceXu===x2&&x2>0?'<span class="badge tier">Gói cao nhất · demo</span> ':''}<span class="badge ${p.stockAvailable>0?'ok':'out'}">${p.stockAvailable>0?'Còn kho demo':'Hết kho demo'}</span>
      <h3>${e(p.name)}</h3><p>${e(p.description)}</p>
      <p class="pack-price">${f(p.priceXu)} Xu</p>
      <div class="pack-meta">
        <span class="badge">Tồn kho: ${f(p.stockAvailable)}/${f(p.stockTotal)}</span>
        <span class="badge warn">Mã demo</span>
        ${p.active?'':'<span class="badge out">Đang tắt</span>'}
      </div>
      <button class="btn btn-primary" type="button" data-open-pack="${p.id}" ${(!p.active||p.stockAvailable<1)?'disabled':''}>
        ${p.stockAvailable<1?'Hết kho demo':'Mở gói random demo'}
      </button>
    </article>`).join('')||'<article class="card col-12"><p>Không tìm thấy gói demo phù hợp. Hãy xoá từ khoá tìm kiếm.</p></article>';
}
function i(){
  c('task-grid').innerHTML=a.t.map((t,x)=>`
    <article class="card col-4 reveal is-visible d${Math.min(x,5)}">
      <span class="badge warn">${e(t.kind)} · mock</span>
      <h3>${e(t.name)}</h3><p>${e(t.description)}</p>
      <p class="pack-price">+${f(t.rewardXu)} Xu</p>
      <button class="btn btn-secondary" type="button" data-start-task="${t.id}" ${t.active?'':'disabled'}>
        ${t.active?'Tạo phiên nhiệm vụ mock':'Nhiệm vụ đang tắt'}
      </button>
      <div id="task-session-${t.id}"></div>
    </article>`).join('');
}
function s2(t,v){
  const x=c(t);if(!x)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){x.textContent=f(v);return;}
  const y=performance.now(),z=900;
  const w=n=>{const k2=Math.min(1,(n-y)/z);x.textContent=f(Math.round(v*(1-Math.pow(1-k2,3))));if(k2<1)requestAnimationFrame(w);};
  requestAnimationFrame(w);
}
async function j(){
  const r=await b('/api/transparency');
  c('transparency-note').textContent=r.note;
  s2('stat-stock',r.totals.stockAvailable);s2('stat-orders',r.totals.totalOrders);s2('stat-ledger',r.totals.ledgerEntries);
  c('transparency-stats').innerHTML=`
    <div><dt>Mã demo còn trong kho</dt><dd>${f(r.totals.stockAvailable)}</dd></div>
    <div><dt>Lượt mở gói demo</dt><dd>${f(r.totals.totalOrders)}</dd></div>
    <div><dt>Dòng ledger Xu demo</dt><dd>${f(r.totals.ledgerEntries)}</dd></div>
    ${r.packs.map(p=>`<div><dt>${e(p.name)}</dt><dd>${f(p.priceXu)} Xu · còn ${f(p.stockAvailable)}</dd></div>`).join('')}`;
  c('transparency-orders').innerHTML=r.recentOrders.length?r.recentOrders.map(o=>`
    <tr><td>${e(o.username)}</td><td>${e(o.packName)}</td><td class="num">${f(o.priceXu)}</td><td>${e(o.deliveryStatus)}</td></tr>`).join('')
    :'<tr><td colspan="4">Chưa có lượt mở gói demo nào.</td></tr>';
}
async function k(y=false){
  if(!a.u)return;
  if(!y)a.o=0;
  const r=await b('/api/history?limit=20&offset='+a.o);
  c('btn-history-more').hidden=!(r.ledger.length===20||r.orders.length===20);
  if(y){c('ledger-body').insertAdjacentHTML('beforeend',r.ledger.map(x=>`<tr><td>${e(x.reason)}</td><td class="num">${x.deltaXu>0?'+':''}${f(x.deltaXu)}</td><td class="num">${f(x.balanceAfter)}</td></tr>`).join(''));
    c('orders-body').insertAdjacentHTML('beforeend',r.orders.map(o=>`<tr><td>${e(o.packName)}</td><td class="mono-num">${e(o.code)}</td><td class="num">${f(o.priceXu)}</td><td>${e(o.deliveryStatus)}</td></tr>`).join(''));
    a.o+=20;return;}
  a.o=20;
  c('ledger-body').innerHTML=r.ledger.length?r.ledger.map(x=>`
    <tr><td>${e(x.reason)}</td><td class="num">${x.deltaXu>0?'+':''}${f(x.deltaXu)}</td><td class="num">${f(x.balanceAfter)}</td></tr>`).join('')
    :'<tr><td colspan="3">Chưa có giao dịch Xu demo.</td></tr>';
  c('orders-body').innerHTML=r.orders.length?r.orders.map(o=>`
    <tr><td>${e(o.packName)}</td><td class="mono-num">${e(o.code)}</td><td class="num">${f(o.priceXu)}</td><td>${e(o.deliveryStatus)}</td></tr>`).join('')
    :'<tr><td colspan="4">Bạn chưa mở gói demo nào.</td></tr>';
}
async function l(x=''){
  if(!a.u||!['moderator','admin','superadmin'].includes(a.u.role))return;
  const r=await b('/api/admin/overview?limit=50'+(x?'&search='+encodeURIComponent(x):''));
  const s=r.settings||{};
  c('admin-content').innerHTML=`
    <article class="card admin-block"><h3>KPI từ dữ liệu demo thật của prototype</h3>
      <dl class="stat-list">
        <div><dt>Người dùng demo</dt><dd>${f(r.kpi.users)}</dd></div>
        <div><dt>Xu demo đã phát / đã tiêu</dt><dd>${f(r.kpi.xuIssued)} / ${f(r.kpi.xuSpent)}</dd></div>
        <div><dt>Lượt mở gói · kho còn</dt><dd>${f(r.kpi.orders)} · ${f(r.kpi.stockAvailable)}</dd></div>
        <div><dt>Nhiệm vụ mock hoàn thành</dt><dd>${f(r.kpi.tasksCompleted)}</dd></div>
        <div><dt>Bất thường chưa duyệt · phiếu mở</dt><dd>${f(r.kpi.anomaliesOpen)} · ${f(r.kpi.ticketsOpen)}</dd></div>
        <div><dt>Đối soát Xu/kho (reconciliation)</dt><dd>${r.reconciliation.ok?'Khớp':'CÓ LỆCH — kiểm tra ngay'}</dd></div>
      </dl>
      ${r.alerts.length?`<p class="hint">Cảnh báo demo: ${r.alerts.map(e).join(' ')}</p>`:'<p class="hint">Không có cảnh báo demo.</p>'}
      <div class="admin-row">
        <a class="btn btn-secondary" href="/api/admin/export/ledger.csv">Xuất ledger CSV (không chứa secret)</a>
      </div>
    </article>
    <article class="card admin-block"><h3>Kill switch / feature flags demo</h3>
      <div class="admin-row">
        ${[['flag_tasks_enabled','Nhiệm vụ'],['flag_packs_enabled','Mở gói'],['flag_provider_enabled','Provider mock'],['flag_checkin_enabled','Điểm danh']]
          .map(([k2,v])=>`<button class="btn ${s[k2]==='1'?'btn-primary':'btn-secondary'}" type="button" data-admin-flag="${k2}" data-value="${s[k2]==='1'?'0':'1'}">${v}: ${s[k2]==='1'?'ĐANG BẬT':'ĐANG TẮT'}</button>`).join('')}
      </div>
      <div class="admin-row">
        <div class="field"><label>Xu điểm danh</label><input class="input mono-num" type="number" min="0" id="set-checkin" value="${e(s.checkin_reward_xu||20)}"></div>
        <div class="field"><label>Xu chào mừng</label><input class="input mono-num" type="number" min="0" id="set-welcome" value="${e(s.welcome_xu||100)}"></div>
        <div class="field"><label>Trần Xu nhiệm vụ/ngày</label><input class="input mono-num" type="number" min="0" id="set-cap" value="${e(s.daily_task_xu_cap||200)}"></div>
        <div class="field"><label>Thưởng giới thiệu</label><input class="input mono-num" type="number" min="0" id="set-referral" value="${e(s.referral_bonus_xu||20)}"></div>
        <button class="btn btn-secondary" type="button" data-admin-settings="1">Lưu cấu hình Xu</button>
      </div>
      <p class="hint">Moderator chỉ xem/duyệt; sửa cấu hình, kho, kill switch cần admin; đổi vai trò cần superadmin. Admin không xem/đặt mật khẩu user.</p>
    </article>
    <article class="card admin-block"><h3>Người dùng demo</h3>
      <div class="search-row"><label for="admin-user-search">Tìm người dùng</label>
      <input class="input" id="admin-user-search" type="search" autocomplete="off" placeholder="Nhập tên đăng nhập" value="${e(x)}"></div>
      <div class="table-wrap"><table><thead><tr><th>Người dùng</th><th>Vai trò</th><th>Trạng thái</th><th class="num">Xu demo</th><th>Thao tác</th></tr></thead>
      <tbody>${r.users.map(u=>`<tr><td>${e(u.username)}</td><td>${e(u.role)}</td><td>${e(u.status)}</td><td class="num">${f(u.xuBalance)}</td>
        <td><button class="btn btn-secondary" type="button" data-admin-user-status="${u.id}" data-status="${u.status==='active'?'held':'active'}">${u.status==='active'?'Tạm giữ':'Mở lại'}</button>
        <button class="btn btn-secondary" type="button" data-admin-send-reset="${u.id}">Gửi link reset</button></td></tr>`).join('')}</tbody></table></div>
    </article>
    <article class="card admin-block"><h3>Cấu hình gói demo</h3>
      ${r.packs.map(p=>`<div class="admin-row">
        <div class="field"><label>${e(p.name)} — giá Xu (còn ${f(p.stockAvailable)})</label>
        <input class="input mono-num" type="number" min="1" value="${p.priceXu}" id="admin-pack-price-${p.id}"></div>
        <button class="btn btn-secondary" type="button" data-admin-pack="${p.id}">Lưu giá</button>
        <button class="btn btn-secondary" type="button" data-admin-pack-toggle="${p.id}" data-active="${p.active?0:1}">${p.active?'Tắt gói':'Bật gói'}</button>
        <div class="field"><label>Nạp mã demo</label>
        <input class="input mono-num" type="number" min="1" max="100" value="5" id="admin-inv-qty-${p.id}"></div>
        <button class="btn btn-primary" type="button" data-admin-inventory="${p.id}">Nạp kho demo</button>
      </div>`).join('')}
    </article>
    <article class="card admin-block"><h3>Cấu hình nhiệm vụ mock</h3>
      ${r.tasks.map(t=>`<div class="admin-row">
        <div class="field"><label>${e(t.name)} — thưởng Xu (tối thiểu ${f(t.minSeconds)}s, ${f(t.dailyLimit)} lần/ngày)</label>
        <input class="input mono-num" type="number" min="1" value="${t.rewardXu}" id="admin-task-reward-${t.id}"></div>
        <button class="btn btn-secondary" type="button" data-admin-task="${t.id}">Lưu thưởng</button>
        <button class="btn btn-secondary" type="button" data-admin-task-toggle="${t.id}" data-active="${t.active?0:1}">${t.active?'Tắt nhiệm vụ':'Bật nhiệm vụ'}</button>
      </div>`).join('')}
    </article>
    <article class="card admin-block"><h3>Bất thường cần duyệt (demo)</h3>
      ${r.anomalies.length?r.anomalies.map(x2=>`<div class="notice"><strong>${e(x2.username)} · ${e(x2.kind)} · ${e(x2.status)}</strong><span>${e(x2.detail)}</span>
        ${x2.status==='open'?`<button class="btn btn-secondary" type="button" data-admin-anomaly="${x2.id}">Duyệt và mở giữ</button>`:''}</div>`).join(''):'<p>Không có sự kiện bất thường demo.</p>'}
    </article>
    <article class="card admin-block"><h3>Phiếu hỗ trợ/khiếu nại (demo)</h3>
      ${r.tickets.length?r.tickets.map(t=>`<div class="notice"><strong>${e(t.username)} · ${e(t.kind)} · ${e(t.subject)} · ${e(t.status)}</strong><span>${e(t.message)}</span>
        ${t.status==='open'?`<button class="btn btn-secondary" type="button" data-admin-ticket="${t.id}">Đánh dấu đã xử lý</button>`:''}</div>`).join(''):'<p>Không có phiếu demo.</p>'}
    </article>
    <article class="card admin-block"><h3>Giao dịch gần đây (demo)</h3>
      <div class="table-wrap"><table><thead><tr><th>Người dùng</th><th>Lý do</th><th class="num">Thay đổi</th><th class="num">Số dư sau</th></tr></thead>
      <tbody>${r.recentLedger.map(x2=>`<tr><td>${e(x2.username)}</td><td>${e(x2.reason)}</td><td class="num">${x2.deltaXu>0?'+':''}${f(x2.deltaXu)}</td><td class="num">${f(x2.balanceAfter)}</td></tr>`).join('')||'<tr><td colspan="4">Chưa có giao dịch.</td></tr>'}</tbody></table></div>
    </article>
    <article class="card admin-block"><h3>Điều phối chat demo</h3>
      ${r.chatMessages&&r.chatMessages.length?r.chatMessages.map(m2=>`<div class="notice"><strong>${e(m2.username)} · ${e(m2.status)} · báo cáo mở: ${f(m2.openReports)}</strong><span>${e(m2.body)}</span>
        ${m2.status==='visible'?`<button class="btn btn-secondary" type="button" data-admin-chat-hide="${m2.id}">Ẩn tin nhắn</button>`:''}</div>`).join(''):'<p>Chưa có tin nhắn chat demo.</p>'}
    </article>
    <article class="card admin-block"><h3>Hoa hồng giới thiệu mô phỏng 10% (hold)</h3>
      ${r.referralEarnings&&r.referralEarnings.length?r.referralEarnings.map(e2=>`<div class="notice"><strong>${e(e2.referrer)} ← ${e(e2.referee)} · ${f(e2.amountXu)} Xu demo · ${e(e2.status)}</strong>
        ${e2.status==='held'?`<button class="btn btn-secondary" type="button" data-admin-referral-release="${e2.id}">Mở hold</button>`:''}</div>`).join(''):'<p>Chưa có hoa hồng giới thiệu demo.</p>'}
    </article>
    <article class="card admin-block"><h3>Audit log demo</h3>
      <div class="table-wrap"><table><thead><tr><th>Người thực hiện</th><th>Hành động</th><th>Chi tiết</th><th>Thời gian</th></tr></thead>
      <tbody>${r.auditLog.map(x2=>`<tr><td>${e(x2.actor||'hệ thống')}</td><td class="mono-num">${e(x2.action)}</td><td>${e(x2.detail)}</td><td>${e(x2.createdAt)}</td></tr>`).join('')||'<tr><td colspan="4">Chưa có audit.</td></tr>'}</tbody></table></div>
    </article>`;
  const y=c('admin-user-search');
  if(y){let z;y.addEventListener('input',()=>{clearTimeout(z);z=setTimeout(()=>l(y.value.trim()).catch(err=>d(err.message,'error')),300);});}
}
async function m(){
  const [x,q2,z]=await Promise.all([b('/api/me'),b('/api/packs'),b('/api/tasks')]);
  a.u=x.user;a.p=q2.packs;a.t=z.tasks;
  c('checkin-hint').textContent=x.user
    ?(x.checkinToday?'Hôm nay bạn đã điểm danh demo rồi.':`Điểm danh nhận +${f(x.checkinRewardXu)} Xu demo, 1 lần mỗi ngày.`)
    :'';
  c('btn-checkin').disabled=!!x.checkinToday;
  c('level-hint').textContent=x.user&&x.level?`Cấp thành viên demo: ${x.level.name} · Tổng Xu demo đã kiếm: ${f(x.level.totalEarnedXu)}`:'';
  c('streak-hint').textContent=x.user?`Chuỗi điểm danh demo: ${f(x.streak)} ngày · Thông báo chưa đọc: ${f(x.unreadNotifications)}`:'';
  if(x.user){c('profile-name').value=x.user.displayName||'';c('profile-email').value=x.user.email||'';c('email-status').textContent=x.user.email?(x.user.emailVerified?'Email demo đã xác minh.':'Email demo chưa xác minh.'):'Chưa gắn email demo.';}
  g();h();i();await j();await k();await l();await w();await y();
}
function n(v){
  a.m=v;
  c('tab-login').classList.toggle('is-active',v==='login');
  c('tab-register').classList.toggle('is-active',v==='register');
  c('auth-title').textContent=v==='login'?'Đăng nhập demo':'Đăng ký tài khoản demo';
  c('btn-auth-submit').textContent=v==='login'?'Đăng nhập':'Đăng ký và nhận Xu demo';
  c('auth-error').textContent='';
  c('referral-field').hidden=v!=='register';
}
function o(){c('auth-modal').hidden=false;c('auth-username').focus();}
function p(){c('auth-modal').hidden=true;}
async function q(t,fn){
  const x=t.textContent;t.disabled=true;t.textContent='Đang xử lý…';
  try{await fn();}catch(err){d(err.message,'error');}
  finally{t.disabled=false;t.textContent=x;}
}
['btn-open-auth','btn-open-auth-2','btn-open-auth-3'].forEach(id=>c(id).addEventListener('click',o));
c('btn-close-auth').addEventListener('click',p);
c('auth-modal').addEventListener('click',ev=>{if(ev.target===c('auth-modal'))p();});
c('tab-login').addEventListener('click',()=>n('login'));
c('tab-register').addEventListener('click',()=>n('register'));
c('auth-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const t=c('btn-auth-submit');
  await q(t,async()=>{
    try{
      await b('/api/auth/'+a.m,{method:'POST',body:JSON.stringify({
        username:c('auth-username').value.trim(),password:c('auth-password').value,referralCode:c('auth-referral').value.trim()||undefined})});
      p();d(a.m==='login'?'Đăng nhập demo thành công.':'Đăng ký demo thành công, Xu chào mừng đã vào ví.','success');
      await m();
    }catch(err){c('auth-error').textContent=err.message;throw err;}
  });
});
c('btn-logout').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{
  await b('/api/auth/logout',{method:'POST',body:'{}'});d('Đã đăng xuất khỏi bản demo.','success');await m();
}));
c('btn-checkin').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{
  const r=await b('/api/checkin',{method:'POST',body:'{}'});
  d(`Điểm danh demo thành công: +${f(r.rewardXu)} Xu.`,'success');await m();
}));
document.addEventListener('click',async ev=>{
  const t=ev.target.closest('button');if(!t||t.disabled)return;
  if(t.dataset.openPack){
    if(!a.u){o();d('Đăng nhập demo trước khi mở gói.','error');return;}
    await q(t,async()=>{
      const r=await b(`/api/packs/${t.dataset.openPack}/open`,{method:'POST',body:'{}',headers:{'Idempotency-Key':crypto.randomUUID()}});
      c('result-body').innerHTML=`
        <p>Bạn đã mở <strong>${e(r.order.packName)}</strong> với giá <span class="mono-num">${f(r.order.priceXu)} Xu demo</span>.</p>
        <div class="result-code">${e(r.order.code)}</div>
        <p>${e(r.note)}</p>
        <p class="hint">Trạng thái bàn giao mô phỏng: ${e(r.order.deliveryStatus)} · Số dư còn ${f(r.order.balanceAfter)} Xu demo.</p>`;
      c('result-modal').hidden=false;await m();
    });
  }
  if(t.dataset.startTask){
    if(!a.u){o();d('Đăng nhập demo trước khi làm nhiệm vụ mock.','error');return;}
    await q(t,async()=>{
      const r=await b(`/api/tasks/${t.dataset.startTask}/sessions`,{method:'POST',body:'{}'});
      a.s[t.dataset.startTask]=r.sessionId;
      const w2=c('task-session-'+t.dataset.startTask);
      w2.innerHTML=`
        <div class="task-session">
          <p><strong>Phiên mock:</strong> <span class="mono-num">${e(r.sessionId)}</span></p>
          ${r.mockUrl?`<p>Link mock: <span class="mono-num">${e(r.mockUrl)}</span></p>`:''}
          <p>${e(r.note||'')}</p><p>${e(r.instructions)}</p>
          <p class="hint">${e(r.adblockGuidance||'')}</p>
          <button class="btn btn-primary" type="button" data-complete-task="${t.dataset.startTask}" ${r.minSeconds>0?'disabled':''}>Hoàn thành demo (mock) +${f(r.rewardXu)} Xu</button>
          <button class="btn btn-secondary" type="button" data-adblock-task="${t.dataset.startTask}">Quảng cáo/nhiệm vụ không tải (adblock?)</button>
        </div>`;
      if(r.minSeconds>0){let v=r.minSeconds;const z=w2.querySelector('[data-complete-task]');
        const x2=z.textContent;z.textContent=`Chờ ${v}s (thời gian tối thiểu chống gian lận)…`;
        const y2=setInterval(()=>{v-=1;if(v<=0){clearInterval(y2);z.disabled=false;z.textContent=x2;}else z.textContent=`Chờ ${v}s (thời gian tối thiểu chống gian lận)…`;},1000);}
    });
  }
  if(t.dataset.adblockTask){
    await q(t,async()=>{
      const r=await b(`/api/tasks/sessions/${a.s[t.dataset.adblockTask]}/no-callback-report`,{method:'POST',body:'{}'});
      d(r.message+' '+r.guidance,'error');await m();
    });
  }
  if(t.dataset.completeTask){
    await q(t,async()=>{
      const r=await b(`/api/tasks/sessions/${a.s[t.dataset.completeTask]}/mock-complete`,{method:'POST',body:'{}'});
      d(r.duplicate?'Phiên này đã được cộng Xu rồi, không cộng trùng.':`Nhiệm vụ mock hoàn thành: +${f(r.rewardXu)} Xu demo.`,'success');
      await m();
    });
  }
  if(t.dataset.adminPack)await q(t,async()=>{
    await b(`/api/admin/packs/${t.dataset.adminPack}`,{method:'PATCH',body:JSON.stringify({priceXu:Number(c('admin-pack-price-'+t.dataset.adminPack).value)})});
    d('Đã lưu giá gói demo.','success');await m();
  });
  if(t.dataset.adminPackToggle)await q(t,async()=>{
    await b(`/api/admin/packs/${t.dataset.adminPackToggle}`,{method:'PATCH',body:JSON.stringify({active:t.dataset.active==='1'})});
    d('Đã cập nhật trạng thái gói demo.','success');await m();
  });
  if(t.dataset.adminTask)await q(t,async()=>{
    await b(`/api/admin/tasks/${t.dataset.adminTask}`,{method:'PATCH',body:JSON.stringify({rewardXu:Number(c('admin-task-reward-'+t.dataset.adminTask).value)})});
    d('Đã lưu thưởng nhiệm vụ mock.','success');await m();
  });
  if(t.dataset.adminTaskToggle)await q(t,async()=>{
    await b(`/api/admin/tasks/${t.dataset.adminTaskToggle}`,{method:'PATCH',body:JSON.stringify({active:t.dataset.active==='1'})});
    d('Đã cập nhật trạng thái nhiệm vụ mock.','success');await m();
  });
  if(t.dataset.adminInventory)await q(t,async()=>{
    const r=await b('/api/admin/inventory',{method:'POST',body:JSON.stringify({
      packId:Number(t.dataset.adminInventory),quantity:Number(c('admin-inv-qty-'+t.dataset.adminInventory).value)})});
    d(`Đã nạp ${f(r.created)} mã demo vào kho.`,'success');await m();
  });
});
c('btn-close-result').addEventListener('click',()=>{c('result-modal').hidden=true;});
c('btn-result-ok').addEventListener('click',()=>{c('result-modal').hidden=true;});
document.addEventListener('mousemove',ev=>{
  const t=ev.target.closest('.card');if(!t)return;
  const r=t.getBoundingClientRect();
  t.style.setProperty('--mx',(ev.clientX-r.left)+'px');
  t.style.setProperty('--my',(ev.clientY-r.top)+'px');
});
const r=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting)x.target.classList.add('is-visible');}),{threshold:.12});
document.querySelectorAll('.reveal').forEach(x=>r.observe(x));
async function w(){
  if(!a.u){c('notifications-list').innerHTML='<p>Đăng nhập để xem thông báo demo.</p>';return;}
  const [x,y]=await Promise.all([b('/api/notifications?limit=10'),b('/api/support/tickets')]);
  c('notifications-list').innerHTML=x.notifications.length?x.notifications.map(n=>
    `<div class="notice ${n.isRead?'':'unread'}"><strong>${e(n.title)}</strong><span>${e(n.body)}</span></div>`).join('')
    :'<p>Chưa có thông báo demo.</p>';
  c('tickets-list').innerHTML=y.tickets.length?y.tickets.map(t=>
    `<div class="notice"><strong>${e(t.subject)} · ${e(t.status)}</strong><span>${e(t.message)}</span></div>`).join('')
    :'Chưa có phiếu hỗ trợ demo.';
}
let v;
c('pack-search').addEventListener('input',ev=>{
  clearTimeout(v);
  v=setTimeout(()=>{a.q=ev.target.value.trim().toLowerCase();h();},250);
});
c('btn-history-more').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{await k(true);}));
c('btn-forgot').addEventListener('click',()=>{
  c('forgot-form').hidden=!c('forgot-form').hidden;
  c('reset-form').hidden=c('forgot-form').hidden;
});
c('forgot-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const t=ev.target.querySelector('button[type=submit]');
  await q(t,async()=>{
    const r=await b('/api/auth/forgot',{method:'POST',body:JSON.stringify({identifier:c('forgot-identifier').value.trim()})});
    d(r.message,'success');c('reset-form').hidden=false;
  });
});
c('reset-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const t=ev.target.querySelector('button[type=submit]');
  await q(t,async()=>{
    const r=await b('/api/auth/reset',{method:'POST',body:JSON.stringify({
      token:c('reset-token').value.trim(),newPassword:c('reset-password').value})});
    d(r.message,'success');c('reset-form').hidden=true;c('forgot-form').hidden=true;
  });
});
c('profile-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  await q(ev.target.querySelector('button'),async()=>{
    await b('/api/profile',{method:'PATCH',body:JSON.stringify({displayName:c('profile-name').value.trim()})});
    d('Đã lưu hồ sơ demo.','success');await m();
  });
});
c('email-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  await q(ev.target.querySelector('button'),async()=>{
    const r=await b('/api/profile/email',{method:'POST',body:JSON.stringify({email:c('profile-email').value.trim()})});
    d(r.message,'success');
  });
});
c('email-verify-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  await q(ev.target.querySelector('button'),async()=>{
    await b('/api/profile/email/verify',{method:'POST',body:JSON.stringify({code:c('email-code').value.trim()})});
    d('Email demo đã xác minh.','success');await m();
  });
});
c('change-password-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  await q(ev.target.querySelector('button'),async()=>{
    const r=await b('/api/profile/change-password',{method:'POST',body:JSON.stringify({
      currentPassword:c('current-password').value,newPassword:c('new-password').value,
      revokeOthers:c('revoke-others').checked})});
    d(`Đã đổi mật khẩu demo.${r.revokedOtherSessions?` Đã đăng xuất ${f(r.revokedOtherSessions)} thiết bị khác.`:''}`,'success');
    ev.target.reset();
  });
});
c('btn-sessions').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{
  const r=await b('/api/profile/sessions');
  c('sessions-list').innerHTML=r.sessions.map(s=>
    `<div class="notice"><strong>${s.current?'Phiên hiện tại':'Phiên khác'} · ${e(s.ip||'')}</strong><span>${e(s.userAgent||'')} · tạo ${e(s.createdAt)}</span></div>`).join('')
    ||'Không có phiên demo nào.';
}));
c('btn-notifications-read').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{
  await b('/api/notifications/read-all',{method:'POST',body:'{}'});await m();
}));
c('support-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  await q(ev.target.querySelector('button'),async()=>{
    await b('/api/support/tickets',{method:'POST',body:JSON.stringify({
      kind:c('support-kind').value,subject:c('support-subject').value.trim(),message:c('support-message').value.trim()})});
    d('Đã gửi phiếu hỗ trợ/khiếu nại demo.','success');ev.target.reset();await m();
  });
});
c('btn-outbox').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{
  const r=await b('/api/dev/outbox');
  c('outbox-list').innerHTML=r.items.length?r.items.map(x=>
    `<div class="notice"><strong>${e(x.subject)} → ${e(x.toLabel)}</strong><span>${e(x.body)}</span></div>`).join('')
    :'Hộp thư mock demo đang trống.';
}));
document.addEventListener('click',async ev=>{
  const t=ev.target.closest('button');if(!t||t.disabled)return;
  if(t.dataset.adminFlag)await q(t,async()=>{
    await b('/api/admin/settings',{method:'PATCH',body:JSON.stringify({[t.dataset.adminFlag]:t.dataset.value==='1'})});
    d('Đã cập nhật kill switch demo.','success');await m();
  });
  if(t.dataset.adminSettings)await q(t,async()=>{
    await b('/api/admin/settings',{method:'PATCH',body:JSON.stringify({
      checkin_reward_xu:Number(c('set-checkin').value),welcome_xu:Number(c('set-welcome').value),
      daily_task_xu_cap:Number(c('set-cap').value),referral_bonus_xu:Number(c('set-referral').value)})});
    d('Đã lưu cấu hình Xu demo.','success');await m();
  });
  if(t.dataset.adminUserStatus)await q(t,async()=>{
    await b(`/api/admin/users/${t.dataset.adminUserStatus}`,{method:'PATCH',body:JSON.stringify({status:t.dataset.status})});
    d('Đã cập nhật trạng thái người dùng demo.','success');await m();
  });
  if(t.dataset.adminSendReset)await q(t,async()=>{
    const r=await b(`/api/admin/users/${t.dataset.adminSendReset}/send-reset`,{method:'POST',body:'{}'});
    d(r.message,'success');
  });
  if(t.dataset.adminAnomaly)await q(t,async()=>{
    await b(`/api/admin/anomalies/${t.dataset.adminAnomaly}/review`,{method:'POST',body:JSON.stringify({releaseHold:true})});
    d('Đã duyệt bất thường và mở giữ tài khoản demo.','success');await m();
  });
  if(t.dataset.adminTicket)await q(t,async()=>{
    await b(`/api/admin/tickets/${t.dataset.adminTicket}/resolve`,{method:'POST',body:'{}'});
    d('Đã xử lý phiếu demo.','success');await m();
  });
});

async function y(){
  const [x,z]=await Promise.all([b('/api/leaderboard'),b('/api/event')]);
  c('leaderboard-note').textContent=x.note+' Kỳ: '+x.period+'.';
  c('leaderboard-body').innerHTML=x.leaderboard.length?x.leaderboard.map(r=>
    `<tr><td class="mono-num">${f(r.rank)}</td><td>${e(r.displayName||r.username)}</td><td>${e(r.level)}</td><td class="num">${f(r.earnedThisWeek)}</td><td class="num">${f(r.packsOpened)}</td></tr>`).join('')
    :'<tr><td colspan="5">Chưa có dữ liệu BXH demo.</td></tr>';
  c('event-note').textContent=z.note+(z.claimed?' Bạn đã nhận kỳ này rồi.':'');
  c('event-reward').textContent=f(z.rewardXu)+' Xu demo';
  c('btn-event-claim').disabled=!z.enabled||z.claimed;
  await y2();
}
async function y2(){
  if(!a.u){c('chat-list').innerHTML='<p>Đăng nhập để xem và gửi chat demo.</p>';return;}
  const r=await b('/api/chat/messages?limit=50');
  c('chat-list').innerHTML=r.messages.length?r.messages.map(m=>
    `<div class="chat-msg"><strong>${e(m.displayName||m.username)}</strong> <span class="badge">${e(m.level)}</span>
     <p>${e(m.body)}</p>
     ${m.mine?'':`<div class="chat-actions">
       <button class="btn btn-secondary" type="button" data-chat-report="${m.id}">Báo cáo</button>
       <button class="btn btn-secondary" type="button" data-chat-block="${m.userId}">Chặn người này</button>
     </div>`}</div>`).join('')
    :'<p>Chưa có tin nhắn demo nào. Hãy gửi lời chào đầu tiên.</p>';
  c('chat-list').scrollTop=c('chat-list').scrollHeight;
}
c('chat-form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(!a.u){o();d('Đăng nhập demo trước khi chat.','error');return;}
  await q(ev.target.querySelector('button[type=submit]'),async()=>{
    await b('/api/chat/messages',{method:'POST',body:JSON.stringify({body:c('chat-input').value.trim()})});
    c('chat-input').value='';await y2();
  });
});
c('btn-chat-refresh').addEventListener('click',async ev=>q(ev.currentTarget,async()=>{await y2();}));
c('btn-event-claim').addEventListener('click',async ev=>{
  if(!a.u){o();d('Đăng nhập demo trước khi nhận sự kiện.','error');return;}
  await q(ev.currentTarget,async()=>{
    const r=await b('/api/event/claim',{method:'POST',body:'{}'});
    d(`Đã nhận ${f(r.rewardXu)} Xu sự kiện demo cố định.`,'success');await m();
  });
});
document.addEventListener('click',async ev=>{
  const t=ev.target.closest('button');if(!t||t.disabled)return;
  if(t.dataset.chatReport)await q(t,async()=>{
    await b(`/api/chat/messages/${t.dataset.chatReport}/report`,{method:'POST',body:JSON.stringify({reason:'Báo cáo từ giao diện demo'})});
    d('Đã gửi báo cáo tin nhắn demo.','success');
  });
  if(t.dataset.chatBlock)await q(t,async()=>{
    await b('/api/chat/block',{method:'POST',body:JSON.stringify({userId:Number(t.dataset.chatBlock)})});
    d('Đã chặn người dùng này trong chat demo.','success');await y2();
  });
  if(t.dataset.adminChatHide)await q(t,async()=>{
    await b(`/api/admin/chat/messages/${t.dataset.adminChatHide}/hide`,{method:'POST',body:'{}'});
    d('Đã ẩn tin nhắn demo và ghi audit.','success');await m();
  });
  if(t.dataset.adminReferralRelease)await q(t,async()=>{
    await b(`/api/admin/referral-earnings/${t.dataset.adminReferralRelease}/release`,{method:'POST',body:'{}'});
    d('Đã mở hold hoa hồng giới thiệu demo.','success');await m();
  });
});

c('ticker-track').innerHTML+=c('ticker-track').innerHTML;
document.addEventListener('pointerdown',ev=>{
  const ring=document.createElement('span');ring.className='click-ring';ring.style.left=ev.clientX+'px';ring.style.top=ev.clientY+'px';document.body.appendChild(ring);setTimeout(()=>ring.remove(),600);
  const cols=['#F59E0B','#10B981','#F43F5E','#FDE68A','#34D399'];
  for(let i=0;i<26;i++){const d=document.createElement('span');d.className='click-burst';d.style.left=ev.clientX+'px';d.style.top=ev.clientY+'px';d.style.background=cols[i%cols.length];const sz=4+Math.random()*7;d.style.width=sz+'px';d.style.height=sz+'px';document.body.appendChild(d);const a=(i/26)*Math.PI*2+Math.random()*.3,v=60+Math.random()*90;d.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1,offset:0},{transform:`translate(${Math.cos(a)*v*.7-5}px,${Math.sin(a)*v*.7-30}px) scale(1)`,opacity:1,offset:.55},{transform:`translate(${Math.cos(a)*v-5}px,${Math.sin(a)*v+46}px) scale(.15)`,opacity:0,offset:1}],{duration:1500+Math.random()*700,easing:'cubic-bezier(.16,1,.3,1)'}).onfinish=()=>d.remove();}
  const t=ev.target.closest('.btn,.tab');if(!t)return;const r=t.getBoundingClientRect();t.style.setProperty('--rx',((ev.clientX-r.left)/r.width*100)+'%');t.style.setProperty('--ry',((ev.clientY-r.top)/r.height*100)+'%');});
m().catch(err=>d(err.message,'error'));
/* Bảng chú thích biến (QT-48):
   a = trạng thái ứng dụng {u: người dùng, m: chế độ auth, p: gói, t: nhiệm vụ, s: phiên nhiệm vụ}
   b = gọi API JSON; c = lấy phần tử theo id; d = hiện toast; e = escape HTML; f = định dạng số vi-VN
   g = vẽ trạng thái tài khoản; h = vẽ gói random; i = vẽ nhiệm vụ; j = vẽ minh bạch
   k = vẽ lịch sử; l = vẽ admin demo; m = tải lại toàn bộ dữ liệu; n = chuyển tab auth
   o = mở modal auth; p = đóng modal auth; q = khóa nút chống bấm đúp khi xử lý
   r = IntersectionObserver; v = bộ hẹn debounce tìm kiếm; w = tải thông báo/phiếu hỗ trợ
   y = tải BXH/sự kiện/chat; y2 = tải chat; s2 = count-up số liệu demo; t/u/x/z = biến tạm; a.q = tìm gói; a.o = offset lịch sử */
