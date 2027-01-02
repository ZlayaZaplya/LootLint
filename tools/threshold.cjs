'use strict';
module.exports=function threshold(raw){
 const s=String(raw??'').trim();
 if(!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||
   Number(s)>Number.MAX_SAFE_INTEGER||(!Number(s)&&/[1-9]/.test(s.split(/e/i)[0])))
  throw Error('Expected a non-negative decimal threshold (%)');
 return Number(s);
};
