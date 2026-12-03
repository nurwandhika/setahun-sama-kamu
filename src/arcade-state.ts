import { PACKING_BOARD, isPackingState, type PackingState } from './packing-game.ts';

export interface ArcadeState {
  version: 1;
  screen: number;
  done: boolean[];
  reward: number | null;
  wordRound: number;
  wordSlots: number[];
  wordRevealed: boolean;
  sortRound: number;
  sortChoices: number[];
  storyRound: number;
  storyRevealed: boolean;
  pack: PackingState;
  packUndo: PackingState | null;
  archiveSlots: number[];
  archiveSeen: boolean[];
}
export const ARCADE_STORAGE = 'gift-arcade-v1';
export function freshArcade(): ArcadeState {
  return { version:1,screen:0,done:[false,false,false,false,false],reward:null,
    wordRound:0,wordSlots:[],wordRevealed:false,sortRound:0,sortChoices:[],
    storyRound:0,storyRevealed:false,pack:[...PACKING_BOARD.initial],packUndo:null,
    archiveSlots:[-1,-1,-1],archiveSeen:[false,false,false] };
}
export function validArcade(value: unknown): value is ArcadeState {
  if (!value || typeof value!=='object') return false;
  const v=value as ArcadeState;
  const integer=(n:unknown,min:number,max:number)=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
  const booleans=(x:unknown,length:number)=>Array.isArray(x)&&x.length===length&&Array.from(x).every(n=>typeof n==='boolean');
  return v.version===1&&integer(v.screen,0,6)&&booleans(v.done,5)&&(v.reward===null||integer(v.reward,0,3))
    &&integer(v.wordRound,0,1)&&Array.isArray(v.wordSlots)&&v.wordSlots.length<=8&&v.wordSlots.every(n=>integer(n,0,11))&&new Set(v.wordSlots).size===v.wordSlots.length&&typeof v.wordRevealed==='boolean'
    &&integer(v.sortRound,0,2)&&Array.isArray(v.sortChoices)&&v.sortChoices.length<=3&&v.sortChoices.every(n=>integer(n,0,2))
    &&integer(v.storyRound,0,2)&&typeof v.storyRevealed==='boolean'
    &&isPackingState(PACKING_BOARD,v.pack)&&(v.packUndo===null||isPackingState(PACKING_BOARD,v.packUndo))
    &&Array.isArray(v.archiveSlots)&&v.archiveSlots.length===3&&v.archiveSlots.every(n=>integer(n,-1,2))&&new Set(v.archiveSlots.filter(n=>n>=0)).size===v.archiveSlots.filter(n=>n>=0).length&&booleans(v.archiveSeen,3);
}
export function wordHint(chips:string[],answer:string[],selected:number[]):number[] {
  let prefix=0;
  while(prefix<selected.length&&prefix<answer.length&&chips[selected[prefix]]===answer[prefix])prefix++;
  const next=selected.slice(0,prefix);
  if(prefix<answer.length){const index=chips.findIndex((chip,i)=>chip===answer[prefix]&&!next.includes(i));if(index>=0)next.push(index);}
  return next;
}
export function wordMatches(chips:string[],answer:string[],selected:number[]):boolean {
  return selected.length===answer.length&&new Set(selected).size===selected.length&&selected.every((id,i)=>Number.isInteger(id)&&chips[id]===answer[i]);
}
