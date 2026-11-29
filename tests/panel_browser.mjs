import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const domain = new URL("../custom_components/nikas_access/", import.meta.url);
const readConfig = (name) => JSON.parse(readFileSync(new URL(name, domain), "utf8"));
const manifest = readConfig("manifest.json");
const panelManifest = readConfig("panel_manifest.json");
const bundle = fileURLToPath(new URL("frontend/nikas-access-panel.js", domain));
const entryUrl = `http://nikas-access.test${panelManifest.entry_route}`;
const types = ["device", "entity", "label"].map((type) => `config/${type}_registry/list`);
const browser = await chromium.launch({ executablePath: process.env.NIKAS_TEST_CHROMIUM });

try {
  const page = await browser.newPage({ viewport: { width: 320, height: 700 }, colorScheme: "dark" });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route(entryUrl, (route) => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><style>
      html,body {margin:0;width:100%;height:100%;font:16px system-ui}
      ha-panel {display:block;height:100%;margin-inline-start:var(--sidebar,0px)}
    </style><ha-panel></ha-panel>`,
  }));
  await page.goto(entryUrl);
  await page.clock.install({ time: new Date("2026-11-28T10:00:00Z") });
  await page.clock.pauseAt(new Date("2026-11-28T10:00:01Z"));
  await page.addScriptTag({ path: bundle });
  await page.evaluate(({ tag, installed, path }) => {
    const panel = document.createElement(tag);
    window.testPanel = panel;
    window.requests = [];
    window.pending = new Map();
    window.updateHass = (overrides) => {
      window.hass = { ...window.hass, ...overrides };
      window.testPanel.hass = window.hass;
    };
    window.updateHass({
      connected: true,
      themes: { darkMode: false },
      devices: [],
      entities: [],
      labels: [{ label_id: "test", name: "Тест" }],
      states: {},
      callWS({ type }) {
        window.requests.push(type);
        return new Promise((resolve, reject) => window.pending.set(type, { resolve, reject }));
      },
      callService() { throw new Error("Read-only refresh must not call a service"); },
    });
    panel.panel = { config: { integration_version: installed } };
    document.querySelector("ha-panel").append(panel);
    if (location.pathname !== path) throw new Error("Unexpected test route");
  }, { tag: panelManifest.webcomponent_name, installed: manifest.version, path: panelManifest.entry_route });
  await page.clock.runFor(32);

  const button = page.locator("[data-registry-retry]");
  const glyph = button.locator("ha-icon");
  const version = page.locator("[data-panel-version]");
  const title = page.locator("[data-return-home]");
  const viewport = page.locator("#viewport");
  const clickRefresh = () => button.click();
  const requests = () => page.evaluate(() => [...window.requests]);
  const settle = (fail = false) => page.evaluate((failLabel) => {
    for (const [type, request] of window.pending) {
      if (type.endsWith("/label_registry/list") && failLabel) request.resolve(false);
      else request.resolve([]);
    }
    window.pending.clear();
  }, fail);
  const phase = async (icon, name, color, busy = false) => {
    assert.equal(await glyph.getAttribute("icon"), icon);
    assert.equal(await button.getAttribute("aria-label"), name);
    assert.equal(await button.getAttribute("aria-busy"), String(busy));
    assert.equal(await button.isDisabled(), busy);
    assert.equal(await glyph.evaluate((node) => getComputedStyle(node).color), color);
  };
  const black = "rgb(0, 0, 0)";
  const white = "rgb(255, 255, 255)";
  const green = "rgb(67, 160, 71)";
  const red = "rgb(229, 57, 53)";

  for (const [width, height, sidebar] of [
    [320, 700, 0], [430, 932, 0], [932, 430, 0], [768, 1024, 0],
    [1024, 768, 0], [1440, 900, 0], [1440, 900, 256],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((value) => document.body.style.setProperty("--sidebar", `${value}px`), sidebar);
    await page.clock.runFor(32);
    assert.equal(await version.textContent(), `UI v${panelManifest.ui_version} / ${manifest.version}`);
    const lineWidth = await version.evaluate((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return { text: range.getBoundingClientRect().width, available: line.getBoundingClientRect().width };
    });
    assert.ok(lineWidth.text <= lineWidth.available, `version fits ${width}px with a ${sidebar}px sidebar: ${JSON.stringify(lineWidth)}`);
    const box = await title.boundingBox();
    assert.equal(box.height, 52);
    assert.ok(Math.abs(box.x + box.width / 2 - (width + sidebar) / 2) <= 2);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => document.body.style.removeProperty("--sidebar"));
  await page.clock.runFor(32);
  const fixedTitle = await title.boundingBox();
  const fixedButton = await button.boundingBox();
  await phase("mdi:refresh", "Обновить", black);
  await clickRefresh();
  await phase("mdi:refresh", "Обновление данных", black, true);
  assert.equal(await glyph.evaluate((node) => getComputedStyle(node).animationDuration), "0.9s");
  assert.deepEqual(await requests(), types);
  await page.evaluate(() => window.testPanel.runRegistryRefreshAction());
  assert.deepEqual(await requests(), types);
  await settle();
  await page.clock.runFor(899);
  await phase("mdi:refresh", "Обновление данных", black, true);
  await page.clock.runFor(1);
  await phase("mdi:check", "Запрос обновления выполнен", green);
  await page.locator('[data-view-target="gates"]').click();
  const gate = page.locator('[data-gate="sectional"]');
  const connection = gate.locator("[data-gate-connection]");
  const freshness = gate.locator("[data-gate-freshness]");
  const connectionHandle = await connection.elementHandle();
  assert.equal(await connection.locator("ha-icon").getAttribute("icon"), "mdi:cloud-question-outline");
  const relay = "cover.umnyi_kontroller_dlia_vorot_roximo_door";
  const contact = "binary_sensor.sensor_do_zb_15_16_contact";
  await page.evaluate(({ relay, contact }) => window.updateHass({
    themes: { darkMode: true },
    states: {
      [relay]: { state: "open" },
      [contact]: { state: "off", last_changed: new Date().toISOString() },
    },
  }), { relay, contact });
  await page.clock.runFor(32);
  assert.equal(await connection.locator("ha-icon").getAttribute("icon"), "mdi:cloud");
  assert.equal(await gate.locator('[data-status="sectional-position"] [data-status-text]').textContent(), "Закрыто");
  assert.equal(await freshness.locator("ha-icon").getAttribute("icon"), "mdi:clock-outline");
  assert.equal(await freshness.locator("[aria-hidden=true]").last().textContent(), "?");
  assert.equal(await connectionHandle.evaluate((node) => node.isConnected), true);
  await page.clock.runFor(1367);
  await phase("mdi:check", "Запрос обновления выполнен", green);
  await page.clock.runFor(1);
  await phase("mdi:refresh", "Обновить", white);
  assert.deepEqual(await title.boundingBox(), fixedTitle);
  assert.deepEqual(await button.boundingBox(), fixedButton);

  await viewport.evaluate((node) => { node.scrollTop = 90; });
  const position = await viewport.evaluate((node) => node.scrollTop);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.press("Enter");
  await phase("mdi:refresh", "Обновление данных", white, true);
  assert.equal(await glyph.evaluate((node) => getComputedStyle(node).animationName), "none");
  await page.clock.runFor(1500);
  await phase("mdi:refresh", "Обновление данных", white, true);
  await settle(true);
  await phase("mdi:alert-circle-outline", "Не удалось обновить данные", red);
  assert.match(await page.locator(".command-toast").textContent(), /Не удалось обновить реестры/);
  assert.equal(await viewport.evaluate((node) => node.scrollTop), position);
  assert.equal(await page.locator('[data-view-target="gates"]').getAttribute("aria-current"), "page");
  await clickRefresh();
  await page.clock.runFor(1400);
  await phase("mdi:refresh", "Обновление данных", white, true);
  assert.deepEqual(await requests(), [...types, ...types, ...types]);

  await page.evaluate(({ relay }) => window.updateHass({ states: { [relay]: { state: "unavailable" } } }), { relay });
  await page.clock.runFor(32);
  assert.equal(await connection.locator("ha-icon").getAttribute("icon"), "mdi:cloud-off-outline");
  assert.equal(await freshness.locator("ha-icon").getAttribute("icon"), "mdi:clock-outline");
  await page.evaluate(() => window.testPanel.remove());
  await settle();
  await page.evaluate(() => {
    window.updateHass({ callWS: undefined });
    document.querySelector("ha-panel").append(window.testPanel);
    window.testPanel.panel = { config: {} };
  });
  await page.clock.runFor(32);
  await phase("mdi:refresh", "Обновить", white);
  assert.equal(await version.textContent(), `UI v${panelManifest.ui_version} / —`);
  await clickRefresh();
  await page.clock.runFor(900);
  await phase("mdi:alert-circle-outline", "Не удалось обновить данные", red);
  assert.deepEqual(await requests(), [...types, ...types, ...types]);

  await page.locator('[data-view-target="diagnostics"]').click();
  const swingContact = "binary_sensor.sensor_do_zb_19_contact";
  const swingRelay = "cover.umnyi_kontroller_dlia_vorot_roximo_2_door";
  const diagnosticContact = page.locator('[data-status="diagnostic-swing-position"]');
  const gateContact = page.locator('[data-status="swing-position"]');
  assert.equal(await diagnosticContact.isVisible(), true);
  assert.equal(await diagnosticContact.getAttribute("data-entity"), swingContact);
  for (const [position, relayState, label] of [
    ["off", "open", "Закрыто"], ["on", "closed", "Открыто"],
    ["unknown", "closed", "Нет данных"], ["unavailable", "closed", "Нет данных"],
    [null, "closed", "Нет данных"],
  ]) {
    await page.evaluate(({ swingContact, swingRelay, position, relayState }) => {
      const states = { [swingRelay]: { state: relayState } };
      if (position !== null) states[swingContact] = { state: position };
      window.updateHass({ states });
    }, { swingContact, swingRelay, position, relayState });
    await page.clock.runFor(32);
    assert.equal(await diagnosticContact.locator("[data-status-text]").textContent(), label);
    assert.equal(await gateContact.locator("[data-status-text]").textContent(), label);
  }

  assert.deepEqual(pageErrors, []);
  console.log("Production panel browser checks passed");
} finally {
  await browser.close();
}
