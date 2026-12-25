(() => {
  const script = document.currentScript;
  const game = script?.dataset.game;
  if (!game) return;
  const base = script.dataset.api || location.protocol + '//' + location.hostname + ':8082';
  const post = async (path, data) => {
    const r = await fetch(base + path, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const j = await r.json(); if (!r.ok) throw Error(j.error || 'Request failed'); return j;
  };
  const player = () => {
    try {
      let id = localStorage.getItem('cg-player');
      if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now(); localStorage.setItem('cg-player',id); }
      return id;
    } catch { return 'guest-' + Math.random().toString(36).slice(2); }
  };
  let ads = {};
  const counted = new Set();
  const media = a => base + a.media;
  function el(tag, cls, text) { const n=document.createElement(tag); if(cls)n.className=cls;if(text)n.textContent=text;return n; }
  function impression(node, ad) {
    let timer, done=false;
    const seen=()=>{if(done||counted.has(ad.delivery))return;done=true;counted.add(ad.delivery);post('/api/ad/view',{delivery:ad.delivery}).catch(()=>{});};
    if (!('IntersectionObserver' in window)) { timer=setTimeout(seen,1000); return; }
    const observer=new IntersectionObserver(entries=>{
      if(entries[0].isIntersecting && entries[0].intersectionRatio>=.5) timer=setTimeout(()=>{seen();observer.disconnect();},1000);
      else clearTimeout(timer);
    },{threshold:.5}); observer.observe(node);
  }
  function mount() {
    const rail=el('aside','cg-rail'); rail.setAttribute('aria-label','Sponsors and leaderboard');
    const style=el('style');
    style.textContent=`
      .cg-rail{box-sizing:border-box;display:flex;gap:9px;align-items:center;padding:9px;color:#e8eef5;font:12px "Segoe UI",system-ui,sans-serif}
      .cg-rail a{color:inherit;text-decoration:none}.cg-sponsor{display:grid;gap:5px;justify-items:center;min-width:0;border:1px solid #526274;background:#192936;border-radius:10px;padding:8px;overflow:hidden}
      .cg-sponsor img{width:100%;max-width:140px;height:70px;object-fit:contain}.cg-sponsor small{font-size:9px;letter-spacing:1px;color:#adbecd}
      .cg-leader{border:1px solid #63798b;background:#203340;color:#eef5fa;border-radius:9px;padding:9px;font:700 12px system-ui;text-align:center}
      @media(min-width:1200px){body.cg-has-ads{padding-right:150px!important}.cg-rail{position:fixed;right:8px;top:110px;width:135px;display:grid;z-index:12;background:transparent;padding:0}}
      @media(max-width:1199px){.cg-rail{justify-content:center;flex-wrap:wrap;background:#172635;position:relative;z-index:12}.cg-sponsor{display:flex;align-items:center;gap:7px}.cg-sponsor img{width:55px;height:35px}.cg-sponsor small{display:none}}
      .cg-background{background-size:cover;background-position:center;min-height:95px}.cg-background>a,.cg-background>div{background:#172635ce;border-radius:8px;padding:6px;color:white}
      .cg-asset-mark{position:absolute;right:8px;bottom:8px;z-index:4;display:flex;align-items:center;gap:5px;max-width:140px;padding:4px 7px;border-radius:7px;background:#14232ddd;color:white;font:700 10px system-ui;pointer-events:none}
      .cg-asset-mark img{width:25px;height:20px;object-fit:contain}.cg-asset-mark a{color:inherit;text-decoration:none;pointer-events:auto}
      .cg-modal{position:fixed;inset:0;z-index:2147483647;background:#080e17db;display:grid;place-items:center;padding:15px;font:15px system-ui;color:#eef3f8}
      .cg-dialog{width:min(540px,100%);background:#192a37;border:1px solid #4a6072;border-radius:17px;padding:18px;display:grid;gap:12px}
      .cg-dialog video{width:100%;max-height:55vh;background:#080e17;border-radius:10px}.cg-dialog button{border:0;border-radius:9px;padding:10px 14px;background:#a3e6bf;color:#11271d;font:700 14px system-ui}
      .cg-dialog .cg-close{background:#344859;color:white}.cg-dialog p{color:#c3d1dd;margin:0}
    `;
    document.head.append(style);
    const link=el('a','cg-leader','Leaderboard');link.href=location.protocol+'//'+location.hostname+':8082/leaderboard?game='+encodeURIComponent(game);link.target='_blank';link.rel='noopener';rail.append(link);
    const device=matchMedia('(max-width: 760px)').matches?'mobile':'desktop';
    fetch(base+'/api/ads?game='+encodeURIComponent(game)+'&device='+device).then(r=>r.json()).then(data=>{
      ads=data;
      for(const kind of ['asset','background']){
        const ad=ads[kind];if(!ad)continue;
        if(kind==='asset'){
          const place=()=>{
            const targets=game==='wrist-cricket'?document.querySelectorAll('.hero,.arena'):
              game==='desk-duel'?document.querySelectorAll('#stage'):document.querySelectorAll('.intro,.table-panel');
            targets.forEach(target=>{
              if(target.querySelector(':scope > .cg-asset-mark'))return;
              if(getComputedStyle(target).position==='static')target.style.position='relative';
              const mark=el('div','cg-asset-mark'),img=el('img');img.src=media(ad);img.alt='';
              const label=ad.link?el('a','',ad.name):el('span','',ad.name);
              if(ad.link){label.href=ad.link;label.target='_blank';label.rel='noopener noreferrer sponsored';}
              mark.append(img,label);target.append(mark);impression(mark,ad);
            });
          };
          place();new MutationObserver(place).observe(document.body,{childList:true,subtree:true});
          continue;
        }
        const box=el('div','cg-sponsor'+(kind==='background'?' cg-background':''));box.append(el('small','',kind==='asset'?'SPONSOR':'ADVERTISEMENT'));
        const img=el('img');img.src=media(ad);img.alt=ad.name;
        const content=ad.link?el('a'):el('div');
        if(ad.link){content.href=ad.link;content.target='_blank';content.rel='noopener noreferrer sponsored';}
        if(kind==='background'){box.style.backgroundImage='url("'+media(ad)+'")';content.append(el('div','',ad.name));}
        else content.append(img,el('div','',ad.name));
        box.append(content);rail.append(box);document.body.classList.add('cg-has-ads');impression(box,ad);
      }
    }).catch(()=>{});
    document.body.append(rail);
  }
  async function reward() {
    let ad;try{ad=await post('/api/reward/start',{game});}catch{return null;}
    return new Promise(resolve=>{
      const modal=el('div','cg-modal'),box=el('div','cg-dialog'),title=el('strong','',ad.name),
        info=el('p','','Watch the video to receive your reward.'),video=el('video'),close=el('button','cg-close','Cancel');
      video.controls=true;video.playsInline=true;
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;video.pause();modal.remove();resolve(value);};
      close.onclick=()=>finish(null);video.onerror=()=>finish(null);
      video.onended=async()=>{
        let watched=0;for(let i=0;i<video.played.length;i++)watched+=video.played.end(i)-video.played.start(i);
        if(watched+1<Math.min(ad.duration,video.duration)){info.textContent='Watch the full video to claim.';return;}
        try{const r=await post('/api/reward/claim',{id:ad.id});finish(r.receipt);}
        catch(e){info.textContent=e.message+' Restart the video if needed.';}
      };
      box.append(title,info,video);
      if(ad.link){const link=el('a','','Sponsor website ↗');link.href=ad.link;link.target='_blank';link.rel='noopener noreferrer sponsored';box.append(link);}
      box.append(close);modal.append(box);document.body.append(modal);
      fetch(media(ad)).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{
        if(settled)return;const url=URL.createObjectURL(b);video.src=url;
        video.addEventListener('emptied',()=>URL.revokeObjectURL(url),{once:true});
      }).catch(()=>finish(null));
    });
  }
  window.ClassroomPlatform={
    start(name){const id=player();return post('/api/play/start',{game,player:id,name:name||'Player-'+id.slice(0,6)}).then(r=>r.id).catch(()=>null);},
    async end(record,score,outcome){const id=await record;if(id)await post('/api/play/end',{id,score,outcome}).catch(()=>{});},
    reward,
    available(){return fetch(base+'/api/reward/available?game='+encodeURIComponent(game)).then(r=>r.json()).then(x=>!!x.available).catch(()=>false);},
    consume(receipt){return post('/api/reward/consume',{game,receipt}).then(()=>true).catch(()=>false);}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
