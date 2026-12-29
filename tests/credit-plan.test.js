const test=require('node:test'),assert=require('node:assert/strict'),F=require('../tools/lib/credit-plan.js');
test('basketball credits: football first in January, still running',()=>{
  assert.equal(F('2027-01-01','Fri'),350);assert.equal(F('2027-01-02','Sat'),100);assert.equal(F('2027-01-06','Wed'),null);assert.equal(F('2027-01-17','Sun'),200);assert.equal(F('2027-01-30','Sat'),50);
  assert.equal(F('2027-02-05','Fri'),150);assert.equal(F('2027-02-10','Wed'),null);assert.equal(F('2027-02-15','Mon'),150);assert.equal(F('2027-03-18','Thu'),150);assert.equal(F('2026-12-30','Wed'),null)});
