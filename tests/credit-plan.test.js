const test=require('node:test'),assert=require('node:assert/strict'),F=require('../tools/lib/credit-plan.js');
test('basketball credits: Friday evening, Saturday, Sunday until the Super Bowl',()=>{
  assert.equal(F('2027-01-01','Fri',10),null);assert.equal(F('2027-01-01','Fri',16),100);assert.equal(F('2027-01-02','Sat',10),100);assert.equal(F('2027-01-31','Sun',10),50);assert.equal(F('2027-01-06','Wed',17),null);
  assert.equal(F('2027-02-05','Fri',16),150);assert.equal(F('2027-02-10','Wed',10),null);assert.equal(F('2027-02-15','Mon',10),150);assert.equal(F('2027-03-18','Thu',10),150)});
