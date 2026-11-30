import { test, expect } from "@playwright/test";

async function startDraft(page, title, mode = "Routine") {
  await page.getByRole("button", { name: "New agreement", exact: true }).click();
  await page.getByRole("button", { name: mode === "Routine" ? /Routine An everyday checklist/ : /V-Agree Draft/ }).click();
  await page.getByLabel("Give this agreement a title").fill(title);
  await page.getByLabel("Your name", { exact: true }).fill("Owner");
  await page.getByLabel("Other person's name").fill("Participant");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

async function saveDraft(page, title) {
  await page.getByLabel("Checklist points").fill("Only our own agreed terms\nAnother genuine point");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
}

test("guest: no seeds, one mode selection, no upload, refresh persistence and deletion", async ({ page }) => {
  const apiRequests = [];
  page.on("request", request => {
    if (request.url().includes(":54321")) apiRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "EN", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Painting job|Founder split/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New agreement", exact: true })).toHaveCount(1);
  await startDraft(page, "Browser record");
  await expect(page.getByRole("button", { name: /Routine An everyday checklist/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start recording", exact: true })).toBeDisabled();
  await saveDraft(page, "Browser record");
  await page.getByLabel("Point 1", { exact: true }).fill("Corrected point");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Changes saved.", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Browser record/ }).click();
  await expect(page.getByLabel("Point 1", { exact: true })).toHaveValue("Corrected point");
  await page.getByRole("button", { name: "Delete agreement", exact: true }).click();
  await page.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await page.reload();
  await expect(page.getByText("No agreements yet.", { exact: false })).toBeVisible();
  expect(apiRequests).toEqual([]);
});

test("mobile: accessible single flow and no horizontal overflow at 375px in both languages", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New agreement", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "हिं", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await startDraft(page, "Mobile draft", "V-Agree");
  expect(await page.locator("dialog").evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(page.getByLabel("Checklist points")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByRole("button", { name: "Discard draft", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New agreement", exact: true })).toBeFocused();
});

test("recording: two-party consent, 15-minute stop, saved audio and stream cleanup", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const state = { requests: 0, stoppedTracks: 0, recorderStops: 0 };
    globalThis.mediaTest = state;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true, value: async () => {
      state.requests++;
      return { getTracks: () => [{ stop: () => { state.stoppedTracks++; } }] };
    } });
    globalThis.MediaRecorder = class {
      state = "inactive";
      mimeType = "audio/webm";
      start() { this.state = "recording"; }
      stop() {
        if (this.state === "inactive") return;
        this.state = "inactive"; state.recorderStops++;
        this.ondataavailable?.({ data: new Blob(["synthetic test audio"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    };
  });
  await page.goto("/");
  await startDraft(page, "Recorded draft");
  await expect(page.getByRole("button", { name: "Start recording", exact: true })).toBeDisabled();
  expect(await page.evaluate(() => mediaTest.requests)).toBe(0);
  await page.getByRole("checkbox").nth(0).check();
  await expect(page.getByRole("button", { name: "Start recording", exact: true })).toBeDisabled();
  await page.getByRole("checkbox").nth(1).check();
  await page.getByRole("button", { name: "Start recording", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.clock.fastForward(15 * 60 * 1000);
  await expect(page.getByRole("button", { name: "Record again", exact: true })).toBeVisible();
  expect(await page.evaluate(() => mediaTest.recorderStops)).toBe(1);
  expect(await page.evaluate(() => mediaTest.stoppedTracks)).toBeGreaterThan(0);
  await saveDraft(page, "Recorded draft");
  await page.reload();
  await page.getByRole("button", { name: /Recorded draft/ }).click();
  await page.getByRole("tab", { name: "Conversation", exact: true }).click();
  await page.getByRole("button", { name: "Load recording", exact: true }).click();
  await expect(page.locator("audio")).toHaveAttribute("src", /^blob:/);
});

test("microphone denial does not fake recording or create a sample checklist", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => { throw new DOMException("Denied", "NotAllowedError"); } });
  });
  await page.goto("/");
  await startDraft(page, "Permission failure");
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  await page.getByRole("button", { name: "Start recording", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Microphone unavailable");
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Add a conversation, a recording, or at least one checklist point.")).toBeVisible();
});

function user(email, id) {
  return { id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: "email" }, user_metadata: {}, created_at: new Date().toISOString() };
}

function session(account) {
  const payload = Buffer.from(JSON.stringify({ sub: account.id, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated", role: "authenticated" })).toString("base64url");
  return { access_token: `e30.${payload}.test-signature`, refresh_token: `refresh-${account.id}`, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: account };
}

test("registration and separate account workspaces; logout restores guest data without migrating anything", async ({ page }) => {
  const first = user("first@example.test", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const second = user("second@example.test", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  const records = new Map();
  let current = null;
  let signup;
  const writes = [];
  await page.route("http://127.0.0.1:54321/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    let data;
    if (url.pathname === "/auth/v1/signup") { signup = request.postDataJSON(); data = { user: first, session: null }; }
    else if (url.pathname === "/auth/v1/token") {
      const credentials = request.postDataJSON();
      current = credentials.email === first.email || credentials.refresh_token === `refresh-${first.id}` ? first : second;
      data = session(current);
    } else if (url.pathname === "/auth/v1/user") data = current;
    else if (url.pathname === "/auth/v1/logout") { current = null; data = {}; }
    else if (url.pathname === "/rest/v1/agreements") {
      if (request.method() === "POST") {
        const row = request.postDataJSON();
        expect(row.user_id).toBe(current.id);
        writes.push(row); records.set(row.id, row); data = row;
      } else {
        expect(url.searchParams.get("user_id")).toBe(`eq.${current.id}`);
        data = [...records.values()].filter(row => row.user_id === current.id);
      }
    } else throw new Error(`Unexpected API request: ${request.method()} ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
  });
  await page.goto("/");
  await startDraft(page, "Guest-only draft"); await saveDraft(page, "Guest-only draft");
  await page.getByRole("button", { name: "Back to workspace", exact: true }).click();
  await page.getByRole("button", { name: "Create an account", exact: true }).click();
  await page.getByLabel("Email address", { exact: true }).fill(first.email);
  await page.getByLabel("Password").fill("test-password-123");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByText(/Check your email to confirm your account/)).toBeVisible();
  expect(signup.email).toBe(first.email);
  await page.getByRole("button", { name: "Already have an account? Sign in", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Private account storage", { exact: true })).toBeVisible();
  await expect(page.getByText("Guest-only draft", { exact: true })).toHaveCount(0);
  expect(writes).toHaveLength(0);
  await startDraft(page, "First account private draft"); await saveDraft(page, "First account private draft");
  await page.getByRole("button", { name: "Back to workspace", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: /Guest-only draft/ })).toBeVisible();
  await expect(page.getByText("First account private draft", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Email address", { exact: true }).fill(second.email);
  await page.getByLabel("Password").fill("test-password-123");
  await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Private account storage", { exact: true })).toBeVisible();
  await expect(page.getByText("First account private draft", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Guest-only draft", { exact: true })).toHaveCount(0);
  await expect(page.getByText("No agreements yet.", { exact: false })).toBeVisible();
  expect(writes.map(row => row.user_id)).toEqual([first.id]);
});
