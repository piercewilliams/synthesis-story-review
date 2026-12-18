import {pointValue} from "../article-edits.mjs";
export {pointScorecard} from "../article-edits.mjs";

export function pointCounts() {
  return {compared:0,leftHigher:0,rightHigher:0,ties:0,unavailable:0,missing:0};
}

// Keep word-band agreement usable for historic readings alongside the observed point differences.
export function recordPointPair(counts,left,right) {
  if(!left||!right) {counts.missing++;return null;}
  const first=pointValue(left.rating,left.points),second=pointValue(right.rating,right.points);
  if(first==null||second==null) {counts.unavailable++;return null;}
  const difference=second-first;
  counts.compared++;
  if(difference>0)counts.rightHigher++;
  else if(difference<0)counts.leftHigher++;
  else counts.ties++;
  return difference;
}
