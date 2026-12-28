// La fenêtre du launcher, une fois prête : une personne ne la voit pas avant, un test ne doit pas y toucher avant non plus
module.exports = async (app) => {
  const page = await app.firstWindow();
  await page.waitForFunction(() => document.readyState === 'complete' && typeof current !== 'undefined' && current.config, null, { timeout: 20000 });
  return page;
};
