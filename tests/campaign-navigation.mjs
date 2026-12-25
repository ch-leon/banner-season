// Navigation adapter for the new bounded campaign shell. All helpers operate
// visible UI controls; existing mechanics assertions remain in their own suites.
export async function seedRegressionPreferences(context){
  await context.addInitScript(()=>{if(!localStorage.getItem('banner-season-ui-v1'))localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'2d',moments:'off',reducedMotion:true}))});
}
async function open(page,id){return await page.locator(id).count()&&await page.locator(id).evaluate(e=>e.open)}
export async function resumeCampaign(page){
  await page.waitForFunction(()=>window.__bannerCampaign);
  if(await open(page,'#main-menu')&&await page.locator('#menu-continue').isEnabled()){if(await page.locator('#menu-settings-panel').isVisible())await page.locator('#settings-back').click();await page.locator('#menu-continue').click();}
}
export async function closeCampaignDialogs(page){
  if(await open(page,'#town-screen'))await page.locator('[data-town="close"]').click();
  for(const id of ['#game-dialog','#management-dialog','#main-menu'])if(await open(page,id)){
    if(id==='#game-dialog')await page.locator('[data-close]').click();
    else if(id==='#management-dialog')await page.keyboard.press('Escape');
    else if(await page.locator('#menu-continue').isEnabled()){if(await page.locator('#menu-settings-panel').isVisible())await page.locator('#settings-back').click();await page.locator('#menu-continue').click();}
  }
}
export async function mainMenu(page){
  if(await open(page,'#main-menu')){if(await page.locator('#menu-settings-panel').isVisible())await page.locator('#settings-back').click();return;}
  await closeCampaignDialogs(page);
  // Closing recovery without a loaded campaign returns to the main menu.
  if(await open(page,'#main-menu')){if(await page.locator('#menu-settings-panel').isVisible())await page.locator('#settings-back').click();return;}
  await page.locator('#open-main-menu').click();
}
// Mechanics suites use the authored map and rules without the opening aids. The
// one-tap game has its own suite in opening-browser.mjs.
export async function newCampaign(page){
  await mainMenu(page);await page.locator('#menu-custom').click();await page.locator('#setup-map').selectOption('classic');
  await page.locator('#game-dialog details').evaluate(e=>{e.open=true});await page.locator('#setup-auto-heir').uncheck();await page.locator('#setup-grace').uncheck();
  await page.locator('#game-dialog details').evaluate(e=>{e.open=false});
}
export async function collection(page){await mainMenu(page);await page.locator('#legacy-cards').click()}
export async function help(page){await mainMenu(page);await page.locator('#help').click()}
export async function openPanel(page,name){
  await resumeCampaign(page);
  if(name==='chronicle'&&await open(page,'#main-menu')&&await page.locator('#menu-continue').isDisabled()){await page.locator('#menu-recovery').click();return;}
  if(await open(page,'#game-dialog'))await page.locator('[data-close]').click();
  if(await open(page,'#management-dialog'))await page.locator(`[data-tab="${name}"]`).click();
  else{
    const entry=page.locator(`[data-shell-panel="${name}"]`);
    if(!await entry.isVisible())await page.locator('#nav-more').click();
    await entry.click();
  }
}
const panelActions={
  household:['personDialog','chooseHeir','honor','succeed','birth','treeDialog','recruitDialog','recoverDialog','appointmentDialog','governorDialog','explorationDialog','militaryCampaignDialog','reportsDialog'],
  realm:['cityDialog','openTown','enactEdict'],
  diplomacy:['diplomacyDialog'],
  chronicle:['exportSave','legacyImport','exportBackup','downloadChronicle','yearDialog','summaryDialog'],
  journal:['visit','planExpedition','resolveStory']
};
const armyActions=['armyDialog','scout','restArmy','reinforce','waitSchedule'];
export async function armyOrders(page){
  await closeCampaignDialogs(page);
  if(await page.locator('#campaign-dock').getAttribute('data-sheet')==='tile')await page.locator('#close-sheet').click();
  if(await page.locator('#campaign-dock').getAttribute('data-sheet')!=='army')await page.locator('#open-army').click();
}
// Folded sections open the way a player opens them.
export async function unfold(page,selector){
  const folded=page.locator('details.fold:not([open])').filter({has:page.locator(selector)}).locator('> summary').filter({visible:true});
  if(await folded.count())await folded.first().click();
}
export async function revealAction(page,name,selector){
  await resumeCampaign(page);
  // An open panel covers the map sheet, so its own folded copy comes first.
  if(await open(page,'#management-dialog')&&!await open(page,'#game-dialog')&&!await page.locator('#management-dialog').locator(selector).filter({visible:true}).count())await unfold(page,selector);
  if(await page.locator(selector).filter({visible:true}).count())return;
  if(armyActions.includes(name)){await armyOrders(page);return;}
  if(name==='cardsDialog'){await collection(page);return;}
  const panel=Object.entries(panelActions).find(([,actions])=>actions.includes(name))?.[0];
  if(panel)await openPanel(page,panel);
  await unfold(page,selector);
}
// Build through the town screen: pick from the tray, take the best tile, confirm.
export async function buildInTown(page,cityId,kind){
  await revealAction(page,'openTown',`[data-action="openTown"][data-id="${cityId}"]`);
  await page.locator(`[data-action="openTown"][data-id="${cityId}"]`).filter({visible:true}).first().click();
  const pick=page.locator(`#town-screen [data-kind="${kind}"]`);if(await pick.getAttribute('aria-pressed')!=='true')await pick.click();
  await page.locator('#town-screen .is-free:has(b)').first().focus();await page.keyboard.press('Enter');
  await page.locator('[data-town="build"]:not(:disabled)').click();
  await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy);
  await page.locator('[data-town="close"]').click();
}
export async function afterReload(page){await resumeCampaign(page)}
