import test from 'node:test';
import assert from 'node:assert/strict';
import { freshArcade, validArcade, wordHint, wordMatches } from '../src/arcade-state.ts';

test('chapter progress contains only numeric indices and non-sensitive flags',()=>{
  const state=freshArcade();assert.ok(validArcade(state));
  assert.ok(!JSON.stringify(state).includes('phrase'));
  for(const changed of [{screen:9},{done:['true',false,false,false,false]},{wordSlots:[1,1]},{pack:[0,0,0]},{archiveSlots:[0,0,-1]},{sortChoices:[3]},{archiveSeen:[true]}])assert.equal(validArcade({...state,...changed}),false);
});
test('word hint repairs only the wrong suffix and reveals one chip, including duplicates',()=>{
  const chips=['green','blue','red','blue'];const answer=['blue','blue','green'];
  assert.deepEqual(wordHint(chips,answer,[1,2]),[1,3]);
  assert.deepEqual(wordHint(chips,answer,[1,3]),[1,3,0]);
  assert.equal(wordMatches(chips,answer,[1,3,0]),true);
  assert.equal(wordMatches(chips,answer,[1,1,0]),false);
  assert.equal(wordMatches(chips,answer,[1,3]),false);
});
