import test from "node:test";
import assert from "node:assert/strict";
import { QuizFocusMode } from "../src/quiz-focus.js";

function setup() {
  const document = new EventTarget();
  const window = new EventTarget();
  const classes = new Set();
  const states = [];
  let requests = 0;
  let exits = 0;
  document.body = { classList: { add: name => classes.add(name), remove: name => classes.delete(name) } };
  document.fullscreenElement = null;
  document.documentElement = {
    async requestFullscreen() {
      requests++;
      document.fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
    }
  };
  document.exitFullscreen = async () => {
    exits++;
    document.fullscreenElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  };
  window.location = { href: "https://example.test/quiz" };
  window.history = {
    state: { viewId: "quiz-setup-view" },
    pushState(state, _, url) { this.state = state; window.location.href = url; }
  };
  window.confirm = () => false;
  const focus = new QuizFocusMode({ document, window, onChange: state => states.push(state) });
  const unload = () => {
    const event = new Event("beforeunload", { cancelable: true });
    Object.defineProperty(event, "returnValue", { writable: true, value: undefined });
    window.dispatchEvent(event);
    return event;
  };
  return { focus, document, window, classes, states, unload, requests: () => requests, exits: () => exits };
}

test("focus mode enters fullscreen and removes exit warnings when the quiz ends", async () => {
  const ctx = setup();
  await ctx.focus.start();
  await ctx.focus.start();
  assert.equal(ctx.requests(), 1);
  assert.equal(ctx.classes.has("quiz-focus-active"), true);
  assert.equal(ctx.states.at(-1).fullscreen, true);
  assert.equal(ctx.unload().defaultPrevented, true);
  await ctx.focus.stop();
  assert.equal(ctx.focus.active, false);
  assert.equal(ctx.classes.size, 0);
  assert.equal(ctx.exits(), 1);
  assert.equal(ctx.unload().defaultPrevented, false);
});

test("denied fullscreen keeps the quiz usable and allows a manual retry", async () => {
  const ctx = setup();
  const request = ctx.document.documentElement.requestFullscreen;
  ctx.document.documentElement.requestFullscreen = () => Promise.reject(new Error("Denied"));
  await ctx.focus.start();
  assert.equal(ctx.focus.active, true);
  assert.equal(ctx.states.at(-1).canRequestFullscreen, true);
  assert.match(ctx.states.at(-1).message, /Chưa bật được/);
  ctx.document.documentElement.requestFullscreen = request;
  await ctx.focus.requestFullscreen();
  assert.equal(ctx.states.at(-1).fullscreen, true);
  await ctx.focus.stop();
});

test("unsupported fullscreen still enables the expanded focus layout", async () => {
  const ctx = setup();
  delete ctx.document.documentElement.requestFullscreen;
  await ctx.focus.start();
  assert.equal(ctx.focus.active, true);
  assert.equal(ctx.states.at(-1).canRequestFullscreen, false);
  assert.match(ctx.states.at(-1).message, /giao diện mở rộng/);
  await ctx.focus.stop();
});

test("Esc keeps the focus session and does not force the user back into fullscreen", async () => {
  const ctx = setup();
  await ctx.focus.start();
  await ctx.document.exitFullscreen();
  assert.equal(ctx.focus.active, true);
  assert.equal(ctx.requests(), 1);
  assert.equal(ctx.states.at(-1).canRequestFullscreen, true);
  assert.equal(ctx.unload().defaultPrevented, true);
  await ctx.focus.requestFullscreen();
  assert.equal(ctx.requests(), 2);
  await ctx.focus.stop();
});

test("a delayed fullscreen request cannot leave a completed quiz in fullscreen", async () => {
  const ctx = setup();
  let resolveRequest;
  ctx.document.documentElement.requestFullscreen = () => new Promise(resolve => { resolveRequest = resolve; });
  const pending = ctx.focus.start();
  await ctx.focus.stop();
  ctx.document.fullscreenElement = ctx.document.documentElement;
  resolveRequest();
  await pending;
  assert.equal(ctx.document.fullscreenElement, null);
  assert.equal(ctx.exits(), 1);
  assert.equal(ctx.focus.active, false);
});

test("ending focus mode preserves fullscreen that was already enabled", async () => {
  const ctx = setup();
  ctx.document.fullscreenElement = ctx.document.documentElement;
  await ctx.focus.start();
  await ctx.focus.stop();
  assert.equal(ctx.requests(), 0);
  assert.equal(ctx.exits(), 0);
  assert.equal(ctx.document.fullscreenElement, ctx.document.documentElement);
});

test("cancelling Back restores the quiz URL; confirming exit remains available", async () => {
  const ctx = setup();
  await ctx.focus.start();
  ctx.window.location.href = "https://example.test/projects";
  assert.equal(ctx.focus.confirmLeave(), false);
  ctx.focus.restoreLocation();
  assert.equal(ctx.window.location.href, "https://example.test/quiz");
  ctx.window.confirm = () => true;
  assert.equal(ctx.focus.confirmLeave(), true);
  await ctx.focus.stop();
  ctx.window.location.href = "https://example.test/projects";
  ctx.focus.restoreLocation();
  assert.equal(ctx.window.location.href, "https://example.test/projects");
});
