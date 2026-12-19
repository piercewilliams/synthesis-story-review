import {articleRequest,genres,readArticle} from "../engine/article-review.mjs";
import {reviewEngineVersion,reviewInput,rubricVersion} from "../engine/review-contract.mjs";
import {copyControl,showArticle} from "../engine/article-view.mjs";
import {reporterFeedback} from "../engine/writer-view.mjs";
import {changedReviewConditions} from "../engine/article-edits.mjs";
import {blockSnapshot,editorBridge} from "./blocks.mjs";
import {serviceReading} from "./service-reading.mjs";
import {reportingPanel} from "./reporting.mjs";
import {reviewSize} from "./review-size.mjs";

const config=window.synthesisStoryReview, wp=window.wp;
function asset(path) {
  const url=new URL(path,config.base);
  url.searchParams.set("ver",config.version);
  return url.href;
}
const translate=text=>wp.i18n.__(text,"synthesis-story-review");
function node(tag,text,cls) {
  const element=document.createElement(tag);
  if (text) element.textContent=translate(text);
  if (cls) element.className=cls;
  return element;
}
function button(label,fn,primary=false) {
  const control=node("button",label,primary?"primary":"secondary");
  control.type="button";
  control.addEventListener("click",fn);
  return control;
}
function focusReading(host) {
  const title=host.querySelector(".reporting-decision h3, .draft-score-summary h3");
  title.focus({preventScroll:true});
  title.scrollIntoView({block:"start"});
}
function field(parent,label,type="textarea") {
  const container=node("label"), input=node(type);
  container.append(node("span",label),input);
  parent.append(container);
  return input;
}
function details(title) {
  const group=node("details");
  group.append(node("summary",title));
  return group;
}
function link(text,path) {
  const a=node("a",text);
  a.href=path;
  if (a.origin!==location.origin) {
    a.target="_blank";
    a.rel="noopener noreferrer";
  }
  return a;
}
function frame(host) {
  const root=host.attachShadow({mode:"open"});
  for (const href of ["engine/review.css","assets/panel.css"]) {
    const css=node("link"); css.rel="stylesheet"; css.href=asset(href); root.append(css);
  }
  root.addEventListener("click",event=>{
    const anchor=event.target.closest?.("a[href]");
    const href=anchor?.getAttribute("href") || "";
    if (href.startsWith("#") && href.length>1) {
      const target=root.getElementById(href.slice(1));
      if (target) {
        event.preventDefault();
        if (target.tagName==="DETAILS") target.open=true;
        const start=target.querySelector(":scope > summary") || target;
        if (start===target && !start.hasAttribute("tabindex")) start.tabIndex=-1;
        start.focus({preventScroll:true});
        start.scrollIntoView({block:"start"});
      }
    } else if (/^(quality-profile|faq|article-example)\.html(?:#|$)/u.test(href)) {
      anchor.href=new URL(href,"https://storyreview.synthesiswork.org/").href;
      anchor.target="_blank"; anchor.rel="noopener";
    }
  });
  const main=node("section",null,"workspace");
  root.append(main);
  return main;
}
function standaloneEditor() {
  const note=node("p",null,"standalone-editor");
  note.append(link("Try Story Review without WordPress","https://storyreview.synthesiswork.org/"),
    " ",node("span","Opens the public editor in a new tab. Your work stays here."));
  return note;
}
function pluginIdentity(example,connection=config) {
  const mode=example ? "Saved example" : !config.enabled || connection.mode==="demo"
    ? "Practice only" : connection.mode==="private" ? "Publisher service" : "WordPress AI";
  const line=node("p",null,"story-version");
  line.textContent=translate("WordPress plugin")+" v"+config.version+" · "+translate(mode);
  return line;
}
function readingIdentity(current) {
  // A remote review can come from a different release. Label only the version it reported.
  const engine=current.engineVersion;
  const label=current.bridge
    ? [current.reviewer?.provider,current.reviewer?.model].filter(Boolean).join(" · ")
    : translate("Saved reading");
  const line=node("p",null,"reading-identity");
  const version=typeof engine==="string" && /^\d+(?:\.\d+)+$/u.test(engine)
    ? translate("Review engine")+" v"+engine : translate("Review engine version unavailable");
  line.textContent=[label,version,translate("Plugin")+" v"+config.version].filter(Boolean).join(" · ");
  return line;
}
function about(parent) {
  const box=details("About the review");
  const note=node("p");
  note.append("The editorial rubric comes from ",link("Synthesis Writing","https://synthesiswork.org/writing/"),
    ", part of the ",link("Synthesis Work System","https://synthesiswork.org/"),". ",
    link("Synthesis Engineering","https://synthesiswork.org/engineering/")," maintains the ",
    link("open-source reviewer","https://github.com/synthesisengineering/synthesis-story-review"),".");
  if (!config.practice) box.append(standaloneEditor());
  box.append(note); parent.append(box);
}
// Retain only the reading being compared and its exact WordPress snapshot in this tab.
// A changed request can still show the wording pair, but cannot attribute a score change to it.
function showReading(host,current,{prior,restore,reread,onEdit,kept=[],storyCopy}={}) {
  const {input,reading,bridge}=current;
  host.replaceChildren();
  const copy=details(bridge?"Reviewed text":"Read and edit the practice copy");
  const textarea=field(copy,bridge?"Text submitted for this review":"Practice story"); textarea.rows=9;
  textarea.value=input.draft;
  if (bridge) textarea.readOnly=true;
  const body=node("div"); body.className="results";
  host.append(body,copy);
  const draftBridge={...bridge,find(range) {
    if (bridge?.find(range)) return true;
    copy.open=true;textarea.focus();textarea.setSelectionRange(range.start,range.end);
    return true;
  }};
  const feedback=reporterFeedback(current.rubric || rubricVersion);
  const conditions=prior ? changedReviewConditions(prior,current) : null;
  if (prior && prior.fingerprint!==current.fingerprint) conditions.push("review configuration");
  const change=prior?.decision;
  const notice=node("p",null,"status");
  notice.setAttribute("role","status");
  current.textarea=textarea;
  current.kept=kept;
  current.decision=null;
  showArticle(body,structuredClone(reading),textarea,decision=>{
    current.kept=decision.keptPassages;
    if (!decision.decisionOnly) current.decision=decision.fromPlan ? decision : null;
    notice.textContent="";
    onEdit?.(current);
  },{
    editorBridge:draftBridge, giveFeedback:feedback.open, keptPassages:kept, storyCopy,
    // The evidence can be several screens away from the five scores.
    ratingReturn:id=>{
      const back=button("Back to scores",()=>{
        const scores=body.querySelectorAll(".component-scores button");
        const selected=Array.from(scores).find(item=>item.dataset.axis===id);
        selected.focus({preventScroll:true});
        selected.scrollIntoView({block:"center"});
      });
      back.className="link-button";
      return back;
    },
    previous:conditions?.length===0 ? prior.reading : null,
    revision:change ? {changes:change.changes,conditions,restore:()=>{
      if (textarea.value!==input.draft) return false;
      return restore(prior);
    }} : null,
    reviewAgain:reread ? ()=>reread(current,notice) : null
  });
  const title=body.querySelector(".draft-score-summary h3");
  if (title) title.after(readingIdentity(current));
  host.append(notice,feedback.panel,feedback.dialog);
  return current;
}

// A kept quote can move when a preceding paragraph changes length. Restore it
// only at an unambiguous location, never at the old offset in a different draft.
function earlierKeeps(prior) {
  const draft=prior.input.draft;
  return prior.kept.flatMap(({quote})=>{
    const start=draft.indexOf(quote);
    return start<0 || start!==draft.lastIndexOf(quote) ? [] : [{quote,start,end:start+quote.length}];
  });
}
async function practice(host) {
  host.replaceChildren();
  let original,revised;
  try {
    const reply=await fetch(asset("assets/practice.json"),{credentials:"same-origin"});
    if (!reply.ok) throw new Error();
    const saved=await reply.json();
    const example=async({input,review})=>({input,reading:await serviceReading(input,review),reviewer:review.reviewer,
      fingerprint:review.fingerprint,rubric:review.rubricVersion,engineVersion:review.engineVersion});
    original=await example(saved);
    revised=await example(saved.revision);
  } catch {
    const message=node("p","The installed library example could not be opened. Reload the page or ask the administrator to check the plugin files.");
    message.setAttribute("role","alert");host.append(message);return;
  }
  const heading=node("h1","Thursday after six");
  host.append(node("p","Synthesis Story Review · Practice","eyebrow"),pluginIdentity(true),heading,
    node("p","Story Review uses AI to suggest edits and check claims against your reporting. You choose what to change. In this saved example, does the gate log prove twice as many people came?","intro"));
  if (config.practice) host.append(standaloneEditor());
  const records=details("Read the gate log and board notice");
  records.append(node("p",original.input.source.text,"source-text"));
  host.append(records);
  const hint=node("p",null,"practice-hint");
  const compare=button("Compare the saved readings",()=>{
    if (!matches()) {update();return;}
    showReading(result,revised,{prior:original,kept:original.kept,restore:prior=>{
      start(earlierKeeps(prior));
      hint.focus();
      return true;
    }});
    hint.textContent="This second example scores the revised lead in the full story. Check what the board notice still leaves open.";
    compare.hidden=true;
    result.querySelector(".revision-comparison").scrollIntoView({block:"start"});
    hint.focus({preventScroll:true});
  },true);
  hint.tabIndex=-1;
  const result=node("div"); host.append(hint,compare,result);
  const matches=()=>original.decision?.revised===revised.input.draft && original.textarea.value===revised.input.draft;
  function update() {
    compare.hidden=!matches();
    hint.textContent=!compare.hidden ? "The lead now matches the second example. Compare the passages and their ratings." :
      original.textarea.value===original.input.draft ? "Select Use under What to change. Then compare two saved readings without a model account." :
      "Your own revision stays here. The second saved reading covers only the suggested lead with the rest of the story unchanged.";
    // The shared renderer creates the edit receipt just after the decision.
    // Keep the next step within reach even when the reporter is on a phone.
    queueMicrotask(()=>{
      const receipt=result.querySelector(".passage-receipt");
      if (!compare.hidden && receipt) receipt.append(compare);
      else hint.after(compare);
    });
  }
  function start(kept=[]) {
    showReading(result,original,{onEdit:update,kept});
    original.textarea.addEventListener("input",update);
    update();
  }
  start();
  host.append(node("p","These are worked examples. Your choices last while this page is open.","subtle"));
  about(host);
}
function readingScope(form) {
  const count=node("p",null,"subtle");
  count.id="review-scope-count";
  const gaps=node("section",null,"scope-gaps");
  const heading=node("strong","What to check yourself");
  heading.id="scope-gaps-label";
  gaps.setAttribute("aria-labelledby",heading.id);
  gaps.id="review-scope-gaps";
  const inspect=node("p"),included=node("p"),limit=node("p");
  gaps.append(heading,inspect,included,limit);
  const preview=details("Preview the story text");
  preview.className="story-text-preview";
  const words=node("div",null,"story-words");
  words.tabIndex=0;
  words.setAttribute("role","region");
  words.setAttribute("aria-label",translate("Story text for this review"));
  preview.append(words);
  form.append(count,gaps,preview);
  function amount(n,one,many) {
    return n ? n+" "+translate(n===1?one:many) : "";
  }
  function show(element,text) {
    if (element.textContent!==text) element.textContent=text;
    element.hidden=!text;
  }
  return (snapshot,name,excerpt)=>{
    const {draft,rows,counts,coverage}=snapshot;
    const total=draft.trim().split(/\s+/u).filter(Boolean).length - snapshot.cellSeparators;
    const describe=total ? total+" "+translate(total===1?"word":"words")+" "+
      translate(excerpt?"in the selected excerpt":"in the current post") :
      translate(excerpt?"Select a block with text or choose Whole story.":"Add text to the post to run a review.");
    show(count,name+" · "+describe);
    preview.hidden=!total;
    if (words.textContent!==draft) {
      words.textContent=draft;
      words.scrollTop=0;
    }
    gaps.hidden=!coverage;
    if (!coverage) {
      for (const part of [inspect,included,limit]) show(part,"");
      return;
    }
    const types=[amount(counts.image,"image","images"),amount(counts.video,"video","videos"),
      amount(counts.audio,"audio clip","audio clips"),amount(counts.post,"embedded post","embedded posts"),
      amount(counts.table,"table","tables"),amount(counts.interactive,"other block","other blocks")].filter(Boolean);
    const readable=[amount(rows.filter(row=>row.attribute==="caption").length,"caption","captions"),
      amount(rows.filter(row=>["head","body","foot"].includes(row.attribute)).length,"table row","table rows")].filter(Boolean);
    const manual=types.length===1 && counts.image===1 ? "Check the photo in WordPress. The reviewer can’t see the image." :
      "Check the originals in WordPress. The reviewer gets text and block descriptions only.";
    show(inspect,types.join(" · ")+". "+translate(manual));
    show(included,readable.length ? translate("The story text includes")+" "+readable.join(" "+translate("and")+" ")+"." : "");
    show(limit,coverage.additional ? translate("Only the first 32 blocks with media or other special content get individual descriptions.") : "");
  };
}
function mountEditor(host,postId,wp) {
  const main=frame(host);
  const post=()=>wp.data.select("core/editor"), blocks=()=>wp.data.select("core/block-editor");
  const title=node("h2","A second read");
  const intro=node("p","Get AI feedback on this post or one passage. Check claims against your reporting, try an edit or keep your wording. You decide what gets published.","intro");
  const tryIt=button("Try the library example",async()=>{
    if (!sample.hidden) {sample.hidden=true; tryIt.setAttribute("aria-expanded","false"); return;}
    sample.hidden=false; tryIt.setAttribute("aria-expanded","true");
    if (!sample.hasChildNodes()) await practice(sample);
    sample.scrollIntoView({block:"start"});
  });
  const sample=node("section",null,"practice-inline"); sample.hidden=true; tryIt.setAttribute("aria-expanded","false");
  const identity=pluginIdentity(false);
  main.append(title,identity,intro,tryIt,sample);
  if (config.mode==="demo" || !config.enabled) {
    const guidance=node("p");
    guidance.textContent=config.availability || translate("Live reviews are off for this account. The library example is ready to use.");
    main.append(guidance);
    if (config.adminUrl) {
      const settings=link("Review connection settings (opens in a new tab)",config.adminUrl);
      settings.target="_blank";
      settings.rel="noopener noreferrer";
      main.append(settings);
    }
    about(main);
    return;
  }
  const form=node("div",null,"story-form"), scope=field(form,"Reading scope","select");
  for (const [name,value] of [["Whole story","whole"],["Selected block and its contents","excerpt"]]) { const o=node("option",name);o.value=value;scope.append(o); }
  const showScope=readingScope(form);
  scope.setAttribute("aria-describedby","review-scope-count");
  let chosen=null,preview=null;
  const selectionNow=()=>scope.value==="excerpt" ? (blocks().getSelectedBlockClientId() || chosen || "no-selection") : null;
  const updateCount=()=>{
    const selected=blocks().getSelectedBlockClientId();
    if (selected) chosen=selected;
    const snapshot=blockSnapshot(wp,scope.value==="excerpt" ? (chosen || "no-selection") : null);
    reporting.setDraft(snapshot.draft);
    showScope(snapshot,post().getEditedPostAttribute("title") || translate("Untitled post"),scope.value==="excerpt");
    scope.setAttribute("aria-describedby",snapshot.coverage ? "review-scope-count review-scope-gaps" : "review-scope-count");
    preview=snapshot;
    updateSize(snapshot);
    updateReading(snapshot);
    if (previous && !busy && (!inScope(previous) || !previous.bridge.matches())) invalidateReplay();
  };
  const genre=field(form,"Article type","select");
  for (const g of genres) {const o=node("option",g==="Auto"?"Identify from my story":g);o.value=g;genre.append(o);}
  const reporting=reportingPanel({node,button,field,translate},invalidateReplay);
  form.append(reporting.sources);
  const audience=field(form,"Audience or assignment (optional)");
  const question=field(form,"What would you like a second opinion on? (optional)");
  const size=reviewSize({node,button,translate},{scope,audience,question,reporting});
  let route=config, pendingConnection=null;
  function updateSize(snapshot) {
    if (status.textContent===recordPrompt && !reporting.sources.querySelector("[aria-invalid=true]")) status.textContent="";
    const fits=size.update(snapshot);
    run.disabled=busy || !!pendingConnection || !fits || !snapshot.draft.trim();
    retry.disabled=busy || !fits;
    return fits;
  }
  const notice=node("p",null,"privacy");
  function disclosure(route) {
    const destination=route.mode==="private" ? translate("Your publisher’s service at")+" "+route.destination :
      translate("Your site’s")+" "+route.destination+" "+translate("connection");
    return destination+" "+translate("receives the selected text, reporting, assignment and question when you run a review. Your site covers model usage.")+" "+
      (route.mode==="private" ? route.retention : translate("The plugin keeps a receipt for 24 hours. The provider and host set their own retention policies."));
  }
  function showConnection() {
    identity.textContent=pluginIdentity(false,route).textContent;
    notice.textContent=disclosure(route)+" "+translate("WordPress can autosave edits you choose. Feedback stays in this tab until you copy it.");
  }
  showConnection();
  const change=node("section",null,"connection-change"), nextNotice=node("p");
  change.hidden=true;
  const accept=button("Use this connection",()=>{
    if (!pendingConnection || busy) return;
    route=pendingConnection;
    pendingConnection=null;
    change.hidden=true;
    showConnection();
    updateCount();
    status.textContent=translate("Connection updated. Choose Run review when you want to send the current text and reporting.");
    status.focus();
  });
  nextNotice.id="review-next-connection";
  accept.setAttribute("aria-describedby",nextNotice.id);
  change.append(node("h3","Your site changed the review connection"),nextNotice,
    node("p","Choosing this connection sends nothing. Request a review separately when you’re ready."),accept);
  const status=node("p",null,"status"); status.setAttribute("role","status");
  const recordPrompt=translate("Check the highlighted reporting record before sending.");
  status.tabIndex=-1;
  const result=node("div"), endpoint="/synthesis-story-review/v1/posts/"+postId+"/reviews";
  const changed=node("p",null,"review-changed");
  changed.setAttribute("role","status");
  changed.hidden=true;
  let previous=null, busy=false, active=null, receipt=null;
  let storyCopy=null, lastText=null;
  function inScope(current) {
    return post().getCurrentPostId()===postId && current.selection===selectionNow();
  }
  function updateReading(snapshot) {
    if (!active) return;
    const messages=[];
    const same=inScope(active);
    if (!same) messages.push(translate("The reading scope changed. Return to the reviewed post or block to copy its text."));
    else if (!snapshot.draft) messages.push(translate("The reviewed text is no longer in the post."));
    else if (!active.bridge.matches()) messages.push(translate("Your post changed. These scores and notes refer to an earlier version."));
    if (!reporting.matches(active.input)) messages.push(translate("Your reporting changed. The fact check uses the earlier records."));
    const text=messages.length ? messages.join(" ")+" "+translate("Run a new review when you want to check the changes.") : "";
    if (changed.textContent!==text) changed.textContent=text;
    changed.hidden=!text;
    const next=same ? snapshot.draft : "";
    if (lastText!==next) storyCopy.clear();
    storyCopy.copy.disabled=!next;
    lastText=next;
  }
  function invalidateReplay() {
    if (preview) {
      updateSize(preview);
      updateReading(preview);
    }
    if (!previous || busy) return;
    previous=null;
    showRetry(false);
    status.textContent="Your review details changed. Start a new review to use the current version.";
  }
  for (const control of [audience,question,scope,genre]) control.addEventListener("input",invalidateReplay);
  function display(current,prior=null,kept=[]) {
    // Older DOM nodes hold callbacks, including feedback fields. Drop the
    // detached host before storing a comparison so readings cannot chain.
    if (prior) delete prior.textarea;
    // The review textarea holds the earlier reading. Read the live block store at
    // the click, even if no subscription callback has arrived since the last edit.
    storyCopy=copyControl(translate(current.selection ? "Copy current excerpt text" : "Copy current post text"),()=>{
      if (!inScope(current)) return "";
      return blockSnapshot(wp,current.selection).draft;
    },translate("Check the current post and reading scope before copying."));
    storyCopy.group.prepend(node("p",current.selection ?
      "Plain text from the reviewed block and its contents. Other blocks and reporting stay out." :
      "Plain text from the post, including your latest edits. Reporting and review notes stay out.","subtle"));
    active=showReading(result,current,{prior,kept,storyCopy,onEdit:updateCount,
      reread:(draft,message)=>{
        const selection=selectionNow();
        if (draft!==active || !draft.bridge.matches() || !draft.decision || selection!==draft.selection) {
          message.textContent="Your post or reading scope changed. Choose Run review to read the current text.";
          message.scrollIntoView({block:"center"});
          return;
        }
        submit(false,draft);
      },
      restore:earlier=>{
        if (busy || !earlier.bridge.restore()) return false;
        earlier.bridge=editorBridge(wp,earlier.snapshot,earlier.selection);
        display(earlier,null,earlierKeeps(earlier));
        status.textContent="Earlier wording restored in the post. These ratings apply to the earlier draft.";
        updateCount();
        focusReading(result);
        return true;
      }
    });
    result.prepend(changed);
    updateCount();
  }
  const retryHelp=node("p","Retry sends the same story and reporting again under the same request ID. Your publisher’s service can return a saved review. If it has no record, the retry may use a review.","subtle");
  retryHelp.id="review-retry-help";
  const retry=button("Retry this request",()=>submit(true));
  retry.setAttribute("aria-describedby",retryHelp.id);
  function showRetry(available) {
    const offer=available && route.mode==="private" && previous && inScope(previous) && previous.bridge.matches();
    retry.hidden=retryHelp.hidden=!offer;
  }
  showRetry(false);
  const receiptGuidance=new Map([
    ["not-started","This review did not start. The site did not count it. Start a new review when you’re ready."],
    ["pending","The site is still working on this review. Check again before starting another."],
    ["used","The site counted this review. Starting a new one may use another review from the site’s allowance."],
    ["unknown","The site could not confirm the result. It counts this attempt toward its allowance. Check with your site administrator before starting another."],
    ["missing","There is no current receipt. The site can’t tell whether this review ran. Starting another review may use the site’s allowance."]
  ]);
  let lookup=null;
  const check=button("Check this attempt",async()=>{
    if (busy || !receipt || lookup) return;
    // A retry can reuse a receipt. Compare this specific lookup, not just its URL.
    const request={path:endpoint+"/"+receipt,method:"GET"};
    lookup=request;
    status.textContent=translate("Checking the receipt without sending the story…");
    showRetry(false);
    if (check.matches(":focus")) status.focus({preventScroll:true});
    check.disabled=true;
    let state;
    try {
      state=(await wp.apiFetch(request)).state;
    } catch (error) {
      if (error?.code==="story_review_missing") state="missing";
    }
    if (lookup!==request) return;
    lookup=null;
    check.disabled=false;
    const guidance=receiptGuidance.get(state) ?? "The site could not check this attempt. Try checking again before you start a new review.";
    status.textContent=translate(guidance);
    showRetry(state==="used" || state==="unknown");
  });
  check.hidden=true;
  async function submit(replay=false,revision=null) {
    if (busy || (replay && (!previous || retry.hidden))) return;
    if (pendingConnection) { accept.focus(); return; }
    lookup=null;
    check.disabled=false;
    if (!replay) showRetry(false);
    const selection=selectionNow();
    let snapshot;
    try {snapshot=blockSnapshot(wp,selection);}
    catch (error) {
      status.textContent=error.message || "Open the current post to check the selected text.";
      return;
    }
    const records=reporting.collect(snapshot.draft);
    if (!updateSize(snapshot)) {
      previous=null;
      showRetry(false);
      size.focus();
      return;
    }
    if (!records) {
      status.textContent=recordPrompt;
      return;
    }
    const controls=[run,check,retry,scope,genre,reporting.sources,audience,question];
    busy=true;
    // Disabling the focused button loses its place. Give the request a stable
    // focus target and let the writer move elsewhere while the reply arrives.
    status.textContent=translate("Reading your story and the reporting you supplied…");
    status.focus({preventScroll:true});
    status.scrollIntoView({block:"nearest"});
    for (const control of controls) control.disabled=true;
    try {
      const current=reviewInput({draftId:"post-"+postId,draft:snapshot.draft,genre:genre.value,...(selection?{excerpt:true}:{}),
        ...(records.length?{sources:records}:{}),...size.brief(),...(snapshot.coverage?{coverage:snapshot.coverage}:{})});
      // Compare the entire request again. A browser can fill a control without emitting an input event.
      if (replay && (previous.selection!==selection || JSON.stringify(current)!==JSON.stringify(previous.input))) {
        previous=null;
        showRetry(false);
        throw new Error("Your review details changed. Start a new review to use the current version.");
      }
      if (!replay) {
        const input=current;
        const same=active?.selection===selection && active.bridge.matches() && active.textarea.value===input.draft;
        const prior=same && active.decision?.revised===input.draft ? active : null;
        if (revision && revision!==prior) throw new Error("The post has changed. Choose Run review to read the current text.");
        previous={operation:crypto.randomUUID(),input,snapshot,selection,prior,kept:same?active.kept:[],
          bridge:editorBridge(wp,snapshot,selection)};
      }
      if (!previous.bridge.matches()) throw new Error("The post changed after this request. Choose Run review for the current text.");
      const {input,operation}=previous;
      reporting.clearRemoval();
      receipt=operation;
      const games=JSON.parse(articleRequest(input).userPrompt).gameListings;
      const data=await wp.apiFetch({path:endpoint,method:"POST",data:{operation,input,connection:route.connection,...(games?{games}:{})}});
      const reading=data.mode==="native" ? await readArticle(input,async()=>data.raw) : await serviceReading(input,data.review);
      if (!previous.bridge.matches()) throw new Error("The post changed during the review. Your latest edits are still in place. Run a new review for the current post.");
      const reviewer=data.mode==="native" ? {provider:data.provider,model:data.model} : data.review?.reviewer;
      display({input,snapshot,selection,reading,reviewer,bridge:previous.bridge,
        engineVersion:data.mode==="native" ? reviewEngineVersion : data.review?.engineVersion,
        fingerprint:data.review?.fingerprint,rubric:data.review?.rubricVersion},previous.prior,previous.kept);
      status.textContent=(reviewer?.model ? "Reviewed with "+reviewer.model+". " : "Review ready. ")+"Select a passage to try an edit in the open post.";
      run.textContent=translate("Run review");
      previous=null;
      receipt=null;
      check.hidden=true; showRetry(false);
      if (status.matches(":focus")) focusReading(result);
    } catch (error) {
      if (error?.code==="story_review_connection_changed") {
        // No reservation was made. A retry may still have an older receipt.
        previous=null;
        showRetry(false);
        if (!replay) receipt=null;
        check.hidden=!receipt;
        run.textContent=translate("Run review");
        const next=error.data?.connection;
        if (["private","native"].includes(next?.mode) && typeof next.destination==="string" && next.destination.trim() &&
            typeof next.connection==="string" && /^[0-9a-f]{64}$/.test(next.connection) &&
            (next.mode!=="private" || (typeof next.retention==="string" && next.retention.trim()))) {
          pendingConnection=next;
          notice.textContent=translate("Previous connection")+" · "+route.destination;
          nextNotice.textContent=disclosure(next);
          change.hidden=false;
          status.textContent=translate("This request stopped before reaching a reviewer. Check the new connection below. Your text and reporting are still here.");
        } else {
          status.textContent=translate("WordPress stopped the request. Save your work and reopen the editor to see the current connection.");
        }
        if (status.matches(":focus")) status.scrollIntoView({block:"nearest"});
        return;
      }
      status.textContent=error.message || "The connection ended before the site returned a review. Your draft is still open.";
      if (previous) {
        check.hidden=!receipt;
        showRetry(!["pending","not-started"].includes(error?.data?.attempt));
        run.textContent=translate("Start a new review");
      }
    } finally {
      busy=false;
      for (const control of controls) control.disabled=false;
      updateCount();
    }
  }
  const run=button("Run review",()=>submit(false),true);
  run.setAttribute("aria-describedby","review-size-count review-size-advice");
  form.append(reporting.summary,notice,size.panel,status,change,run,check,retryHelp,retry);
  main.append(form,result); about(main);
  scope.addEventListener("change",updateCount); updateCount();
  // Calculate the count when the blocks or selection change, while this panel is visible.
  let lastBlocks, lastSelection,lastTitle;
  const unsubscribe=wp.data.subscribe(()=>{
    if (!host.isConnected) return;
    const tree=blocks().getBlocks(), selected=blocks().getSelectedBlockClientId(), headline=post().getEditedPostAttribute("title");
    if(tree!==lastBlocks || selected!==lastSelection || headline!==lastTitle) {
      lastBlocks=tree;lastSelection=selected;lastTitle=headline;updateCount();
    }
  });
  return {unsubscribe,refresh:updateCount};
}

async function initialize() {
  const standalone=document.getElementById("synthesis-story-review-practice");
  if (standalone) {await practice(frame(standalone));return;}
  const {PluginSidebar,PluginSidebarMoreMenuItem}=wp.editor;
  const {createElement:h,Fragment,useEffect,useRef}=wp.element;
  const sessions=new Map();
  function Panel() {
    const mount=useRef(null);
    const registry=wp.data.useRegistry();
    useEffect(()=>{
      const postId=registry.select("core/editor").getCurrentPostId();
      if (!postId) return;
      let session=sessions.get(postId);
      if (!session) {
        for (const old of sessions.values()) old.unsubscribe?.();
        sessions.clear();
        const host=document.createElement("div"); host.className="story-review-panel";
        function focusBlock(id) {
          const blocks=registry.dispatch("core/block-editor");
          // WordPress places its initial caret as the block gains focus.
          // Complete that render before asking it to select the quoted words.
          if (registry.select("core/block-editor").getSelectedBlockClientId()===id) {
            wp.element.flushSync(()=>blocks.clearSelectedBlock());
          }
          wp.element.flushSync(()=>{
            if (window.matchMedia("(max-width: 782px)").matches &&
                registry.select("core/edit-post")?.getActiveGeneralSidebarName?.()==="synthesis-story-review/review") {
              registry.dispatch("core/edit-post").closeGeneralSidebar();
            }
            blocks.selectBlock(id);
          });
          // An iframe keeps its own selection while the sidebar has focus.
          // A second jump to that paragraph must also return the keyboard.
          const frames=host.ownerDocument.querySelectorAll('iframe[name="editor-canvas"]');
          for (const frame of frames) {
            const doc=frame.contentDocument;
            if (doc && !doc.hasFocus() && doc.querySelector('[data-block="'+CSS.escape(id)+'"]')) {
              frame.contentWindow.focus();
              break;
            }
          }
        }
        session={host,...mountEditor(host,postId,{data:registry,richText:wp.richText,apiFetch:wp.apiFetch,focusBlock})}; sessions.set(postId,session);
      }
      mount.current.append(session.host);
      session.refresh?.();
      return ()=>session.host.remove();
    },[registry]);
    return h("div",{ref:mount});
  }
  const icon=h("svg",{xmlns:"http://www.w3.org/2000/svg",viewBox:"0 0 24 24",width:24,height:24,"aria-hidden":true},
    h("path",{fill:"currentColor",d:"M3 3h13v2H5v14h14v-8h2v10H3zm5 5h6v2H8zm0 4h4v2H8zm6 3 6-9 2 1-6 9-3 1z"}));
  wp.plugins.registerPlugin("synthesis-story-review",{icon,render:()=>h(Fragment,null,
    h(PluginSidebarMoreMenuItem,{target:"review",icon},translate("Story Review")),
    h(PluginSidebar,{name:"review",title:translate("Story Review"),icon},h(Panel)))});
}
if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",initialize,{once:true});
else initialize();
