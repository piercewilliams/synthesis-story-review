// Included with editor-readings.mjs in a single offline module.
const study=JSON.parse(document.getElementById("study-data").textContent);
const {compareEditors,comparisonPage,discussion}=editorReadings(scale,c=>c.sources);
const fields=[document.getElementById("one"),document.getElementById("two")];
const output=document.getElementById("result");
const statusText=document.getElementById("state");
const initial=statusText.textContent;
const save=document.getElementById("save");
const clear=document.getElementById("clear");
let generation=0;

async function update() {
  // Discard the previous report before reading either replacement. An older
  // read can finish after a new selection or after the coordinator clears it.
  const current=++generation;
  if(save.hasAttribute("href"))URL.revokeObjectURL(save.href);
  save.removeAttribute("href");
  save.hidden=true;
  output.replaceChildren();
  statusText.classList.remove("error");
  const files=fields.map(f=>f.files[0]);
  clear.hidden=!files.some(Boolean);
  if(clear.hidden){statusText.textContent=initial;return;}
  if(files.some(f=>!f)){
    statusText.textContent="Choose the file for Reader "+(files[0]?2:1)+" to compare the readings.";
    return;
  }
  statusText.textContent="Checking both readings…";
  try {
    const returns=await Promise.all(files.map(async(file,i)=>{
      try {return JSON.parse(await file.text());}
      catch {throw new Error("Reader "+(i+1)+"’s file could not be read. Choose the JSON download from the independent ballot.");}
    }));
    if(current!==generation)return;
    const result=compareEditors(study,returns);
    const report=new Blob([comparisonPage(result)],{type:"text/html;charset=utf-8"});
    output.innerHTML=discussion(result);
    save.href=URL.createObjectURL(report);
    save.hidden=false;
    const n=result.differences.length;
    statusText.textContent=(n===0?"Comparison ready.":n===1?"One difference to discuss.":n+" differences to discuss.")+
      " The download includes cited passages and omits editor labels and notes.";
  } catch(error) {
    if(current!==generation)return;
    statusText.classList.add("error");
    statusText.textContent=error instanceof TypeError?"Choose two JSON files downloaded from independent ballots for this study.":error.message;
  }
}

for(const field of fields)field.addEventListener("change",update);
clear.addEventListener("click",()=>{
  for(const field of fields)field.value="";
  update();
  fields[0].focus();
});
