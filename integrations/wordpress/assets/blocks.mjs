// Read Gutenberg's current block store, including edits that have not been saved.
const textAttributes = new Map([
  ["core/paragraph","content"], ["core/heading","content"], ["core/list-item","content"],
  ["core/verse","content"], ["core/preformatted","content"], ["core/quote","value"]
]);
const media = new Map([["core/image","image"],["core/video","video"],["core/audio","audio"],["core/embed","post"],["core/table","table"]]);
function mediaKind(name,attr) {
  if (name==="core/cover") return attr.backgroundType==="video" ? "video" : attr.url || attr.id || attr.useFeaturedImage ? "image" : "";
  if (name==="core/media-text") return attr.mediaType==="video" ? "video" : "image";
  return media.get(name);
}
const layout = new Set(["core/group","core/columns","core/column","core/list","core/quote","core/pullquote","core/gallery","core/media-text","core/cover","core/details","core/separator","core/spacer","core/more"]);
const htmlValue = value => value == null ? "" : String(value);
const controlledText = "The block or its formatting has changed. Copy the finding and edit the passage in WordPress, or review the current draft again.";

export function blockSnapshot(wp, selection = null) {
  const store = wp.data.select("core/block-editor");
  const blocks = selection ? [store.getBlock(selection)].filter(Boolean) : store.getBlocks();
  const rows = [], descriptions = [];
  let cellSeparators = 0;
  const plain = value => wp.richText.create({html:htmlValue(value)}).text;
  const add = (block, attribute, text, readOnly = false) => {
    if (!text || !text.trim()) return;
    rows.push({id:block.clientId, attribute, text, readOnly, html:htmlValue(block.attributes[attribute])});
  };
  function visit(block, inherited = false) {
    const attr = block.attributes || {}, inner = block.innerBlocks || [];
    const readonly = inherited || block.name === "core/block";
    const attribute = textAttributes.get(block.name);
    if (attribute && !(block.name === "core/quote" && inner.length)) add(block,attribute,plain(attr[attribute]),readonly);
    if (block.name === "core/details") add(block,"summary",plain(attr.summary),readonly);
    if (block.name === "core/pullquote" && !inner.length) add(block,"value",plain(attr.value),readonly);
    const kind = mediaKind(block.name,attr);
    const rowStart = rows.length;
    if (kind === "table") {
      for (const section of ["head","body","foot"]) {
        for (const row of attr[section] || []) {
          const cells=(row.cells || []).map(cell => plain(cell.content));
          if (cells.some(text=>text.trim())) {
            add(block,section,cells.join(" | "),true);
            cellSeparators += cells.length - 1;
          }
        }
      }
    }
    if (kind) {
      const caption = media.has(block.name) ? plain(attr.caption) : "";
      add(block,"caption",caption,readonly);
      const table = kind === "table" ? rows.slice(rowStart).map(row=>row.text).join("\n") : "";
      const content = table || caption;
      descriptions.push({kind,label:(attr.providerNameSlug || block.name.slice(5)).slice(0,160),
        near:(rows.at(-1)?.text || "").slice(0,140),text:content.slice(0,800),clipped:content.length>800});
    } else if (!attribute && !layout.has(block.name)) {
      descriptions.push({kind:"interactive",label:block.name.slice(0,160),near:(rows.at(-1)?.text || "").slice(0,140),text:"",clipped:false});
    }
    if (block.name !== "core/block") for (const child of inner) visit(child,readonly);
    if (["core/quote","core/pullquote"].includes(block.name)) add(block,"citation",plain(attr.citation),readonly);
  }
  for (const block of blocks) visit(block);
  let cursor = 0;
  for (const row of rows) {
    row.start = cursor;
    row.end = cursor + row.text.length;
    cursor = row.end + 2;
  }
  // Summarize the entire selection locally. Only the bounded coverage list goes on the wire.
  const counts={};
  for (const {kind} of descriptions) counts[kind]=(counts[kind]||0)+1;
  return {draft:rows.map(row=>row.text).join("\n\n"),rows,counts,cellSeparators,
    ...(descriptions.length ? {coverage:{components:descriptions.slice(0,32),additional:Math.min(45000,Math.max(0,descriptions.length-32))}} : {})};
}

function editable(wp, id, moving) {
  const store = wp.data.select("core/block-editor");
  const block = store.getBlock(id);
  if (!block || !store.canEditBlock(id) || store.getBlockEditingMode(id) === "disabled") return false;
  if (moving && !store.canMoveBlocks([id])) return false;
  return [id,...store.getBlockParents(id)].every(key => {
    const ancestor = store.getBlock(key), locks = ancestor?.attributes?.lock;
    return ancestor && ancestor.name !== "core/block" && store.canEditBlock(key) && !ancestor.attributes?.templateLock &&
      !(locks?.move || locks?.remove || locks?.edit);
  });
}

export function editorBridge(wp, initial, selection) {
  const current = () => blockSnapshot(wp,selection);
  const data = () => wp.data.select("core/block-editor");
  const dispatch = () => wp.data.dispatch("core/block-editor");
  const owner = (snapshot,range) => range && snapshot.rows.find(row=>row.start<=range.start && row.end>=range.end);
  const originals = new Map();
  // Only restore operations made by this reading. The immutable block tree
  // also tracks changes such as a new link that leave the plain text intact.
  let expected=data().getBlocks();
  const history=[];
  function record(step) {
    history.push(step);
    expected=data().getBlocks();
  }
  return {
    matches() {
      return expected===data().getBlocks();
    },
    restore() {
      if (!history.length || expected!==data().getBlocks() ||
          history.some(step=>!editable(wp,step.id,step.move))) return false;
      // Batch store notifications. Never replace whole blocks or undo an
      // unrelated change from the WordPress undo stack.
      wp.data.batch(()=>{
        for (const step of history.slice().reverse()) {
          if (step.move) dispatch().moveBlocksToPosition([step.id],step.parent,step.parent,step.index);
          else dispatch().updateBlockAttributes(step.id,{[step.attribute]:step.value});
        }
      });
      history.length=0;
      return current().draft===initial.draft;
    },
    find(range) {
      // A manual edit can put identical words at the same offset in a
      // different block. In that case show the submitted text in the panel.
      if (expected!==data().getBlocks()) return false;
      const now=current(), row=owner(now,range);
      if (!row || now.draft.slice(range.start,range.end)!==range.text) return false;
      wp.focusBlock(row.id);
      if (!row.readOnly && typeof dispatch().selectionChange === "function") {
        dispatch().selectionChange(row.id,row.attribute,range.start-row.start,range.end-row.start);
      }
      return true;
    },
    commit({action,item,before,after,range}) {
      const now=current(), row=owner(now,range), original=owner(initial,item);
      const moving=item.kind==="move";
      if (expected!==data().getBlocks() || now.draft!==before || !row || !original || original.id!==row.id ||
          original.attribute!==row.attribute || row.readOnly || !editable(wp,row.id,moving)) throw new Error(controlledText);
      if (moving) {
        const rows=now.rows;
        if (rows.some(r=>r.text.includes("\n") || rows.filter(x=>x.id===r.id).length!==1) || new Set(rows.map(r=>r.text)).size!==rows.length) throw new Error(controlledText);
        const wanted=after.split("\n\n"), from=rows.indexOf(row), to=wanted.indexOf(row.text);
        const trial=rows.slice();
        trial.splice(from,1); trial.splice(to,0,row);
        if (to<0 || trial.map(r=>r.text).join("\n\n")!==after) throw new Error(controlledText);
        const store=data(), parent=store.getBlockRootClientId(row.id);
        const span=rows.slice(Math.min(from,to),Math.max(from,to)+1);
        const siblings=store.getBlockOrder(parent);
        if (span.some((r,i)=>store.getBlockRootClientId(r.id)!==parent || siblings.indexOf(r.id)!==siblings.indexOf(span[0].id)+i)) throw new Error(controlledText);
        const index=siblings.indexOf(rows[to].id);
        const oldIndex=siblings.indexOf(row.id);
        dispatch().moveBlocksToPosition([row.id],parent,parent,index);
        record({id:row.id,move:true,parent,index:oldIndex});
        return;
      }
      const start=range.start-row.start, end=range.end-row.start;
      const suffix=before.slice(range.end);
      if (!after.startsWith(before.slice(0,range.start)) || !after.endsWith(suffix)) throw new Error(controlledText);
      const value=after.slice(range.start,after.length-suffix.length);
      if (/[\r\n]/u.test(value)) throw new Error("This change spans blocks. Use WordPress to split or join them and then run a fresh review.");
      const rich=wp.richText.create({html:row.html});
      if (rich.text!==row.text || rich.replacements?.slice(start,end).some(Boolean)) throw new Error(controlledText);
      const formats=rich.formats[start] || [];
      const key=item.start+":"+item.end;
      const originalEdit=originals.get(key);
      // A single character style (including a link) can be carried across a replacement.
      // Formatting boundaries and annotations belong to the author.
      let sameStyle=true;
      for (let i=start;i<end;i++) {
        if (JSON.stringify(rich.formats[i] || [])!==JSON.stringify(formats)) {sameStyle=false;break;}
      }
      if (!sameStyle || (action==="undo" && (!originalEdit || JSON.stringify(formats)!==originalEdit.style && end>start))) throw new Error(controlledText);
      const useFormats=action==="undo" ? originalEdit.formats : formats;
      let insertion=wp.richText.create({text:value});
      for (const format of useFormats) insertion=wp.richText.applyFormat(insertion,format,0,value.length);
      const updated=wp.richText.insert(rich,insertion,start,end);
      const html=wp.richText.toHTMLString({value:updated});
      if (wp.richText.create({html}).text!==before.slice(row.start,range.start)+value+before.slice(range.end,row.end)) throw new Error(controlledText);
      const valueBefore=data().getBlock(row.id).attributes[row.attribute];
      dispatch().updateBlockAttributes(row.id,{[row.attribute]:html});
      record({id:row.id,attribute:row.attribute,value:valueBefore});
      if (action==="undo") originals.delete(key);
      else originals.set(key,{formats,style:JSON.stringify(formats)});
    }
  };
}
