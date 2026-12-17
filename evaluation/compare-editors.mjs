import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import {comparisonInput,compareEditors,comparisonPage} from "./study.mjs";
export {compareEditors,comparisonPage};

// Read only the JSON payload from the offline ballot. Never execute the page,
// open the run directory or use the coordinator's comparison key.
export function readBallot(html) {
  const match=html.match(/<script type="application\/json" id="study-data">([^<]+)<\/script>/);
  if(!match)throw new Error("Choose the independent ballot supplied to the editors.");
  return comparisonInput(JSON.parse(match[1]));
}

async function main() {
  const {values}=parseArgs({options:{ballot:{type:"string"},judgments:{type:"string",multiple:true},out:{type:"string"}}});
  if(!values.ballot||!values.out?.endsWith(".html")||values.judgments?.length!==2)
    throw new Error("Provide --ballot, two --judgments files and a new --out file ending in .html.");
  const ballot=readBallot(await readFile(values.ballot,"utf8"));
  const returns=await Promise.all(values.judgments.map(async name=>JSON.parse(await readFile(name,"utf8"))));
  const report=comparisonPage(compareEditors(ballot,returns));
  await writeFile(values.out,report,{flag:"wx",mode:0o600});
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  main().catch(error=>{
    console.error(error.code==="EEXIST"?"Choose a new output file. The previous file is unchanged.":
      error instanceof SyntaxError?"One of the supplied files contains unreadable data.":error.message);
    process.exitCode=1;
  });
}
