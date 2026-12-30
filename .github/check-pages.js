// Every script must at least parse before screens go to the TV: node .github/check-pages.js
const fs=require('fs'),vm=require('vm'),D='app/src/main/assets/';let bad=0;
const t=(n,s)=>{try{new vm.Script(s,{filename:n})}catch(e){bad++;console.log(`::error::${n}: ${e.message}`)}};
for(const f of fs.readdirSync(D)){if(f.endsWith('.js'))t(f,fs.readFileSync(D+f,'utf8'));
  if(f.endsWith('.html')){const h=fs.readFileSync(D+f,'utf8');for(const m of h.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g))if(!/type=/.test(m[1]))t(f,m[2]);
    for(const m of h.matchAll(/<script[^>]*\bsrc="([^":?]+)/g))if(!fs.existsSync(D+m[1])){bad++;console.log(`::error::${f}: missing ${m[1]}`)}}}
console.log(bad?bad+' problems':'pages fine');process.exit(bad?1:0);
