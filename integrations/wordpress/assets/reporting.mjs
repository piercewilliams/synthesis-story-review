import {checkedReporting,maxReportingRecords,reportingUrl,reportingRecords} from "../engine/reporting-sources.mjs";

// Keep the controls in the editor tab. The only way reporting leaves this
// component is a fresh read of the visible rows when the writer asks to send.
export function reportingPanel({node,button,field,translate},onChange) {
  const sources=node("fieldset",null,"reporting-fields");
  const rows=node("div",null,"record-list");
  const limit=node("p",null,"reporting-limit subtle");
  const summary=node("section",null,"reporting-summary");
  const count=node("strong"), names=node("ol");
  const fields=[];
  let removed=null, nextId=0, currentDraft="";
  const undo=button("Undo removal",()=>{
    if (!removed || fields.length>=maxReportingRecords) return;
    const {row,at}=removed;
    rows.insertBefore(row.group,fields[at]?.group??null);
    fields.splice(at,0,row);
    clearRemoval();
    change();
    row.name.focus();
  });
  const removal=node("div",null,"record-removal"), note=node("span");
  note.id="last-removal";
  undo.setAttribute("aria-describedby",note.id);
  removal.append(note,undo);
  function clearRemoval() {
    removed=null;
    removal.hidden=true;
    note.textContent="";
  }
  clearRemoval();
  const add=button("Add another record",()=>addRow(true));
  count.setAttribute("role","status");
  summary.setAttribute("aria-label",translate("Reporting for this review"));
  summary.append(count,names);
  sources.append(node("legend","Reporting to check (optional)"),
    node("p","Give each record a different name and paste the words you want checked. A link identifies the source. Story Review won’t open it.","subtle"),
    rows,removal,add,limit);

  function change() {
    update();
    onChange();
  }
  function removeRow(row) {
    const at=fields.indexOf(row);
    if (at<0) return;
    fields.splice(at,1);
    row.group.remove();
    if (recordFor(row)) {
      removed={row,at};
      // The remaining rows are renumbered, so the old number can identify the wrong source.
      const name=row.name.value.trim();
      note.textContent=name ? translate("Removed")+" “"+name+"”" : translate("Removed an unnamed record.");
      removal.hidden=false;
    } else if (removed && at<removed.at) removed.at--;
    change();
    (removed ? undo : fields[at]?.name ?? add).focus();
  }
  function addRow(focus) {
    if (fields.length>=maxReportingRecords) return;
    const group=node("div",null,"source-input");
    const heading=node("div",null,"record-heading"), title=node("strong");
    title.id="record-title-"+(++nextId);
    group.setAttribute("role","group");
    group.setAttribute("aria-labelledby",title.id);
    group.append(heading);
    const name=field(group,"Name of the record","input"), text=field(group,"Passage from the record");
    const url=field(group,"Link to this record (optional)","input");
    const hint=node("p",null,"record-error");
    hint.id="record-error-"+nextId;
    group.append(hint);
    url.type="url";
    url.autocomplete="off";
    name.autocomplete="off";
    text.rows=3;
    const remove=button("Remove",()=>removeRow(row));
    const row={group,title,name,text,url,remove,hint};
    heading.append(title,remove);
    fields.push(row);
    rows.append(group);
    update();
    if (focus) name.focus();
  }
  function recordFor({name,text,url}) {
    const record={name:name.value.trim(),text:text.value};
    if (url.value.trim()) record.url=url.value.trim();
    return record.name || record.text.trim() || record.url ? record : null;
  }
  function problem(row,record,seen,draft) {
    const key=record.name.replace(/\s+/gu," ").toLowerCase();
    if (!key) return [row.name,"Give this record a name, or remove it."];
    if (record.name.length>180) return [row.name,"Shorten this name to 180 characters or fewer."];
    if (seen.has(key)) return [row.name,"Give this record a different name so you can tell the sources apart."];
    seen.add(key);
    if (!record.text.trim()) return [row.text,"Paste a passage from this record, or remove it."];
    if (record.url && (!reportingUrl(record.url) || /[\\\u0000-\u001f\u007f]/u.test(record.url))) {
      return [row.url,"Use a full http or https link without sign-in details, or leave the link blank."];
    }
    // Reuse the same rules for link-only text and a copy of the draft.
    try { checkedReporting({draft,source:record}); }
    catch (error) { return [row.text,error.message]; }
    return null;
  }
  function update(draft=currentDraft,submitting=false) {
    currentDraft=draft;
    const records=[], seen=new Set();
    let firstIssue=null, incomplete=0;
    names.replaceChildren();
    fields.forEach((row,index)=>{
      const number=index+1, record=recordFor(row);
      const title=translate("Record")+" "+number;
      row.title.textContent=title;
      row.remove.setAttribute("aria-label",translate("Remove record")+" "+number);
      const issue=record && problem(row,record,seen,draft);
      const showError=issue && (submitting || !row.hint.hidden || record.name.length>180 || record.url?.length>4096);
      for (const input of [row.name,row.text,row.url]) {
        if (showError && input===issue[0]) {
          input.setAttribute("aria-invalid","true");
          input.setAttribute("aria-describedby",row.hint.id);
        } else {
          input.removeAttribute("aria-invalid");
          input.removeAttribute("aria-describedby");
        }
      }
      if (showError && issue[0].parentElement.nextElementSibling!==row.hint) {
        issue[0].parentElement.after(row.hint);
      }
      row.hint.hidden=!showError;
      row.hint.textContent=showError?translate(issue[1]):"";
      if (!record) return;
      if (issue) {
        firstIssue??=issue[0];
        incomplete++;
      } else records.push(record);
      const item=node("li"), jump=button("",()=>{(issue?.[0] ?? row.name).focus();});
      jump.textContent=title+" · "+(record.name||translate("Untitled"))+(issue?" · "+translate("Check record"):"");
      item.append(jump);
      names.append(item);
    });
    names.hidden=!names.childElementCount;
    const total=records.length;
    const line=incomplete ? translate("Records to check before sending")+" · "+incomplete :
      total ? total+" "+translate(total===1?"record to send":"records to send") : translate("No reporting attached");
    if (count.textContent!==line) count.textContent=line;
    add.disabled=fields.length>=maxReportingRecords;
    add.textContent=translate(fields.length?"Add another record":"Add a record");
    limit.hidden=!add.disabled;
    limit.textContent=add.disabled?translate("Record limit reached")+" ("+maxReportingRecords+"). "+translate("Remove one to add another."):"";
    undo.disabled=add.disabled;
    if (firstIssue && submitting) {
      firstIssue.focus();
      firstIssue.scrollIntoView({block:"center"});
      return null;
    }
    return records;
  }
  sources.addEventListener("input",change);
  addRow(false);
  function matches(input) {
    const previous=reportingRecords(input);
    const current=fields.map(recordFor).filter(Boolean);
    return current.length===previous.length && current.every((row,index)=>{
      const record=previous[index];
      return row.name===record.name && row.text===record.text &&
        (row.url ? reportingUrl(row.url)===record.url : !record.url);
    });
  }
  // Include partially entered records in the preview. Submission still requires
  // every nonempty record to pass collect(), including its name and link.
  function measure() {
    const records=[];
    let longest=null;
    fields.forEach((row,index)=>{
      const record=recordFor(row);
      if (!record) return;
      if (record.url) record.url=reportingUrl(record.url) ?? record.url;
      records.push(record);
      if (record.text.length>(longest?.length ?? 0)) {
        longest={number:index+1,length:record.text.length,field:row.text};
      }
    });
    return {records,longest};
  }
  return {sources,summary,collect:draft=>update(draft,true),clearRemoval,matches,measure,
    setDraft(draft) {if (draft!==currentDraft) update(draft);}
  };
}
