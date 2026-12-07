const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    for (const width of [390, 768, 1024, 1440]) {
      const page = await browser.newPage({ viewport: {width, height: 900}, reducedMotion:'reduce' });
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://127.0.0.1:8000/');
      await page.locator('#storage[data-state=sample]').waitFor();
      assert.equal(await page.locator('.resource-list li').count(),57);
      assert.equal(await page.locator('.resource-list li:visible').count(),9);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow at '+width);
      await page.getByRole('button',{name:'02 Visual'}).click();
      assert.equal(await page.locator('#atlas-title').textContent(),'Visual Atelier');
      assert.equal(await page.locator('#atlas-link').getAttribute('href'),'https://github.com/nahyunlee879-source/project-for-designer');
      await page.locator('#resource-search').fill('Krea');
      assert.equal(await page.locator('.resource-list li:visible').count(),1);
      await page.locator('#resource-search').fill('nothing-matches-12345');
      assert.ok(await page.locator('#resource-empty').isVisible());
      await page.locator('#resource-search').fill('');
      await page.locator('#resources-more').click();
      assert.equal(await page.locator('.resource-list li:visible').count(),57);
      await page.locator('#task').fill('Browser QA task');
      await page.locator('#category').selectOption('Build');
      await page.locator('#add button').click();
      assert.equal(await page.locator('#storage').getAttribute('data-state'),'saved');
      await page.locator('#brief-context').fill('Accessible design for students');
      assert.match(await page.locator('#prompt').textContent(),/Accessible design for students/);
      assert.match(await page.locator('#prompt').textContent(),/Browser QA task/);
      await page.locator('#task-view').selectOption('open');
      await page.getByLabel('Browser QA task',{exact:true}).check();
      assert.equal(await page.getByLabel('Browser QA task',{exact:true}).count(),0);
      await page.reload();
      assert.ok(await page.getByLabel('Browser QA task',{exact:true}).isChecked());
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#export').click();
      assert.equal((await downloadPromise).suggestedFilename(),'life-atelier-tasks.json');
      await page.screenshot({path:'test-results/studio-'+width+'.png',fullPage:true});
      await page.close();
      console.log('PASS viewport '+width+' / atlas, resource search, task persistence and export');
    }
    const page = await browser.newPage();
    await page.addInitScript(()=>localStorage.setItem('nayu-focus-desk-v1','invalid-json'));
    await page.goto('http://127.0.0.1:8000/');
    await page.locator('#storage[data-state=error]').waitFor();
    assert.equal(await page.locator('#stats').textContent(),'Task count unavailable');
    assert.ok(await page.locator('#task').isDisabled());
    assert.ok(await page.locator('#retry-storage').isVisible());
    assert.equal(await page.evaluate(()=>localStorage.getItem('nayu-focus-desk-v1')),'invalid-json');
    await page.close();
    assert.deepEqual(errors,[]);
    console.log('PASS honest read-error state; no JS page errors');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
