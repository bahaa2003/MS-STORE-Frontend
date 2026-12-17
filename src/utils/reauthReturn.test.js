import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeReauthReturn, REAUTH_RETURN_KEY } from './reauthReturn.js';
for (const value of ['/admin/payments?page=2','https://evil.example','//evil.example','/\\evil.example','javascript:alert(1)']) {
  test(`reauthentication return path validates ${value}`, () => {
    const previous=globalThis.window; let stored=value;
    globalThis.window={location:{origin:'https://store.example'},sessionStorage:{getItem:key=>key===REAUTH_RETURN_KEY?stored:null,removeItem:()=>{stored=null;}}};
    try{assert.equal(consumeReauthReturn('/account'),value==='/admin/payments?page=2'?value:'/account');assert.equal(stored,null);}
    finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
  });
}
