import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('UI smoke: demo initializes, changes type, and suppresses estimates with insufficient comparables',async()=>{
  const markup=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  class Element {
    constructor(tag='div'){this.tag=tag;this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.classList={toggle(){},remove(){}};this.events={};}
    replaceChildren(...children){this.children=children;if(this.tag==='select')this.value=children[0]?.value??'';}
    append(...children){this.children.push(...children);}
    setAttribute(){}
    addEventListener(name,fn){this.events[name]=fn;}
    checkValidity(){return true;}
  }
  const elements=new Map();
  for(const m of markup.matchAll(/<([a-z]+)[^>]*?\bid="([^"]+)"[^>]*>/g)){
    const e=new Element(m[1]);e.value=m[0].match(/\bvalue="([^"]+)"/)?.[1]??'';elements.set(m[2],e);
  }
  elements.get('years').value='3';
  const tabs=['house','condo','land'].map(type=>{const e=new Element('button');e.dataset.type=type;return e;});
  const oldDoc=globalThis.document,oldFetch=globalThis.fetch;
  globalThis.document={getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),querySelectorAll:()=>tabs};
  globalThis.fetch=async()=>new Response('',{status:404});
  try {
    await import('../public/property-app.js');
    assert.match(elements.get('data-notice').textContent,/架空/);
    assert.match(elements.get('median-price').textContent,/万円/);
    assert.ok(elements.get('transactions').children.length>0);
    assert.equal(elements.get('report-content').hidden,false);
    tabs[1].onclick();
    assert.equal(elements.get('area-label').textContent,'専有面積');
    assert.equal(elements.get('building-field').hidden,true);
    assert.match(elements.get('ref-label').textContent,/面積補正/);
    elements.get('area').value='5000';elements.get('area').events.change();
    assert.equal(elements.get('report-content').hidden,true);
    assert.match(elements.get('empty').textContent,/5件以上/);
  } finally {globalThis.document=oldDoc;globalThis.fetch=oldFetch;}
});
