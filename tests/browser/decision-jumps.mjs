import assert from "node:assert/strict";

// Start on the first result heading, where a returned reading puts focus.
// These are the same navigation controls in the page and the plugin's shadow root.
export async function checkDecisionJumps(page,plan) {
  const jumps=plan.getByRole("navigation",{name:"Editing choices"});
  assert.equal(await jumps.count(),1);
  const heading=plan.locator("h3").first();
  const webkit=page.context().browser().browserType().name()==="webkit";
  const tab=webkit?"Alt+Tab":"Tab";
  const back=webkit?"Alt+Shift+Tab":"Shift+Tab";
  const active=target=>target.evaluate(node=>node.matches(":focus"));
  const visible=target=>target.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    return rect.width>0 && rect.height>0 && rect.top>=-1 && rect.bottom<=innerHeight+1 &&
      rect.left>=-1 && rect.right<=innerWidth+1;
  });
  const height=()=>jumps.evaluate(node=>node.getBoundingClientRect().height);
  assert.ok(await height()<=1);
  for(const [index,label,section] of [
    [0,"Jump to what to change","change"],
    [1,"Jump to what to keep","keep"],
    [2,"Jump to what still needs checking","check"]
  ]){
    await heading.focus();
    for(let n=3;n>index;n--) await page.keyboard.press(back);
    const choice=jumps.getByRole("button",{name:label,exact:true});
    assert.ok(await active(choice),label);
    assert.ok(await visible(choice),label+" in view");
    assert.ok(await height()>1);
    await page.keyboard.press("Enter");
    const destination=plan.locator(".review-"+section+" h4").first();
    assert.ok(await active(destination),section+" has focus");
    assert.ok(await visible(destination),section+" in view");
    assert.ok(await height()<=1);
    const first=plan.locator(".review-"+section+" button:visible:enabled").first();
    if(await first.count()){
      await page.keyboard.press(tab);
      assert.ok(await active(first),section+" receives next Tab");
    }
  }
}
